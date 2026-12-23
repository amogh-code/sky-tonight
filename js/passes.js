// Finds everything bright enough to see from one place during one night.
import { observer, look, sunDirection, sunlight, altitude, dot, sub, norm, clamp, DEG } from './frames.js';
import { magnitude, eyeLimit, heightFromMotion } from './brightness.js';
import { K } from './kinds.js';

export const LOW = 10 * DEG;

/** One object from one place at one moment. */
export function sight(orbits, i, o, sun, ms) {
  const s = orbits.at(i, ms); if (!s) return null;
  const r = [s.position.x, s.position.y, s.position.z], l = look(o, r);
  if (l.alt < 0) return { ...l, lit: 0, mag: 99 };
  const lit = sunlight(r, sun), phase = Math.acos(clamp(dot(sun, norm(sub(o.pos, r))), -1, 1));
  const flat = isFlat(orbits.col.kind[i]);
  return { ...l, lit, mag: lit > .02 ? magnitude(orbits.col.mag[i] / 100, l.range, phase, l.alt, flat) - 2.5 * Math.log10(lit) : 99 };
}
export const isFlat = kind => kind === K.starlink || kind === K.net;

export function findPasses(orbits, { lat, lon, from, to, dark }) {
  const c = orbits.col, n = c.num.length, steps = [], out = [];
  for (let t = from; t <= to; t += 60000) {
    const o = observer(lat, lon, t), sun = sunDirection(t), sa = altitude(o, sun) / DEG;
    if (sa < -2) steps.push({ t, o, sun, limit: eyeLimit(sa, dark) });
  }
  if (!steps.length) return out;
  for (let i = 0; i < n; i++) {
    const std = c.mag[i] / 100, h = heightFromMotion(c.motion[i] / 1e8);
    if (std > 5.3 || h > 3000 || std + 5 * Math.log10(Math.max(h, 160) / 1000) - 1.3 > 5.5) continue;
    const reach = Math.acos(6378 / (6378 + h)) / DEG, inc = c.inc[i] / 1e4;
    if (Math.abs(lat) > Math.min(inc, 180 - inc) + reach) continue;
    let run = null;
    const close = () => { if (run) { const p = refine(orbits, i, lat, lon, run, dark); if (p) out.push(p); } run = null; };
    for (let k = 0; k < steps.length; k++) {
      const { t, o, sun, limit } = steps[k];
      if (k && t - steps[k - 1].t > 60000) close();
      const s = sight(orbits, i, o, sun, t);
      if (!s) { close(); break; }
      if (s.alt > LOW && s.mag < limit) { run = run || { a: t }; run.b = t; }
      else { close(); if (s.alt < -30 * DEG) k += 3; }
    }
    close();
  }
  return trains(out, orbits).sort((a, b) => a.start - b.start);
}

function refine(orbits, i, lat, lon, run, dark) {
  const p = { i, mag: 99, peakAlt: 0 }; let last = null;
  for (let t = run.a - 70000; t <= run.b + 70000; t += 5000) {
    const o = observer(lat, lon, t), sun = sunDirection(t), s = sight(orbits, i, o, sun, t); if (!s) return null;
    const ok = s.alt > LOW && s.mag < eyeLimit(altitude(o, sun) / DEG, dark);
    if (ok) {
      if (p.start === undefined) { p.start = t; p.startAz = s.az; p.startAlt = s.alt; }
      p.end = t; p.endAz = s.az; p.endAlt = s.alt;
      if (s.mag < p.mag) p.mag = s.mag;
      if (s.alt > p.peakAlt) { p.peakAlt = s.alt; p.peakAz = s.az; p.peak = t; }
    } else if (last && p.end === t - 5000) p.fades = s.lit < .5 && s.alt > LOW;
    last = s;
  }
  return p.start === undefined || p.end - p.start < 40000 ? null : p;
}

// Freshly launched satellites fly in a line. Show the line once, not sixty times.
function trains(list, orbits) {
  const c = orbits.col, groups = new Map(), rest = [];
  for (const p of list) {
    if (c.kind[p.i] !== K.starlink) { rest.push(p); continue; }
    const key = c.launch[p.i]; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(p);
  }
  for (const g of groups.values()) {
    g.sort((a, b) => a.peak - b.peak); let cur = [];
    const flush = () => {
      if (cur.length >= 4) {
        const best = cur.reduce((a, b) => b.mag < a.mag ? b : a), mid = cur[cur.length >> 1];
        rest.push({ ...mid, mag: best.mag, train: cur.map(p => p.i), start: Math.min(...cur.map(p => p.start)), end: Math.max(...cur.map(p => p.end)), fades: false });
      } else rest.push(...cur);
      cur = [];
    };
    for (const p of g) { if (cur.length && p.peak - cur[cur.length - 1].peak > 150000) flush(); cur.push(p); }
    flush();
  }
  return rest;
}

/**
 * "What was that?" Compares a streak drawn on the sky with everything that crossed it.
 * a and b are directions (start and end of the streak) in altitude and bearing; t is about when.
 */
export function matchStreak(orbits, { lat, lon, t, before = 240, after = 60, a, b, dark }) {
  const n = orbits.col.num.length, step = 6, count = Math.round((before + after) / step) + 1, unit = p => [Math.cos(p.alt) * Math.sin(p.az), Math.cos(p.alt) * Math.cos(p.az), Math.sin(p.alt)];
  const A = unit(a), B = unit(b), want = Math.max(.02, Math.acos(clamp(dot(A, B), -1, 1))), obs = [];
  for (let k = 0; k < count; k++) { const q = t - before * 1000 + k * step * 1000, o = observer(lat, lon, q), sun = sunDirection(q); obs.push({ q, o, sun, limit: eyeLimit(altitude(o, sun) / DEG, dark) }); }
  const found = [];
  for (let i = 0; i < n; i++) {
    const mid = sight(orbits, i, obs[count >> 1].o, obs[count >> 1].sun, obs[count >> 1].q); if (!mid || mid.range > 4500 && mid.alt < 0) continue;
    const path = []; let near = 9;
    for (let k = 0; k < count; k++) { const x = sight(orbits, i, obs[k].o, obs[k].sun, obs[k].q); if (!x) break; const u = x.alt > 0 ? unit(x) : null; path.push({ u, x }); if (u) near = Math.min(near, Math.acos(clamp(dot(u, A), -1, 1))); if (k > 8 && near > 1.2 && mid.range > 3000) break; }
    if (near > .45) continue;
    let best = null;
    for (let k = 0; k < path.length; k++) if (path[k].u) for (let m = k + 1; m < Math.min(path.length, k + 21); m++) if (path[m].u) {
      const ea = Math.acos(clamp(dot(path[k].u, A), -1, 1)), eb = Math.acos(clamp(dot(path[m].u, B), -1, 1)), e = Math.hypot(ea, eb);
      if (!best || e < best.e) best = { e, k, m };
    }
    if (!best) continue;
    const mag = Math.min(path[best.k].x.mag, path[best.m].x.mag), hidden = mag - obs[best.k].limit;
    found.push({ i, off: best.e / DEG, mag, t: obs[best.k].q, score: best.e / DEG / (4 + want / DEG * .25) + Math.max(0, hidden) * .8, seen: hidden < .6 });
  }
  return found.sort((p, q) => p.score - q.score).slice(0, 4);
}
