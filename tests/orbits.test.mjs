// node --test tests/   Orbit maths against published answers, then against independent astronomy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { twoline2satrec, sgp4, gstime } from '../vendor/sgp4.js';
import { Body, Equator, Observer, MakeTime } from '../vendor/astronomy.js';
import { unpack } from '../js/catalog.js';
import { Orbits } from '../js/orbits.js';
import { findPasses } from '../js/passes.js';
import { sidereal, sunDirection, hermite, observer, look, sunlight, fromRaDec, dot, DEG, RE } from '../js/frames.js';

const here = p => new URL(p, import.meta.url);
const gz = gunzipSync(readFileSync(here('../data/sky.bin.gz')));
const cat = unpack(gz.buffer.slice(gz.byteOffset, gz.byteOffset + gz.length)), orbits = new Orbits(cat.col);

test('SGP4 matches the published verification set to a few millimetres', () => {
  const L = readFileSync(here('fixtures/SGP4-VER.TLE'), 'utf8').split(/\r?\n/), recs = {};
  for (let i = 0; i < L.length; i++) if (L[i][0] === '1' && L[i + 1]?.[0] === '2') recs[+L[i].slice(2, 7)] ??= twoline2satrec(L[i].slice(0, 69), L[i + 1].slice(0, 69));
  let rec, checked = 0, worst = 0;
  for (const line of readFileSync(here('fixtures/tcppver.out'), 'utf8').split(/\r?\n/)) {
    const w = line.trim().split(/\s+/);
    if (w[1] === 'xx') { rec = recs[+w[0]]; continue; }
    if (w.length < 7 || !rec) continue;
    const s = sgp4(rec, +w[0]); if (!s?.position) continue;
    worst = Math.max(worst, Math.hypot(s.position.x - w[1], s.position.y - w[2], s.position.z - w[3])); checked++;
  }
  assert.ok(checked > 600, `only ${checked} points`);
  assert.ok(worst < 1e-5, `worst error ${worst} km over ${checked} points`);
  console.log(`   ${checked} points, worst error ${(worst * 1e6).toFixed(2)} mm`);
});

test('the packed file loses nothing that matters', () => {
  assert.ok(cat.n > 10000); assert.equal(cat.names.length, cat.n);
  const iss = cat.col.num.indexOf(25544); assert.match(cat.names[iss], /ISS/);
  const h = Math.hypot(...Object.values(orbits.at(iss, cat.newest).position)) - RE;
  assert.ok(h > 370 && h < 450, `ISS height ${h}`);
});

test('sidereal time and the Sun agree with two other libraries', () => {
  for (const t of [cat.newest, Date.UTC(2024, 5, 20, 3), Date.UTC(2030, 8, 1)]) {
    assert.ok(Math.abs(sidereal(t) - gstime(t / 864e5 + 2440587.5)) < 1e-6);
    const e = Equator(Body.Sun, MakeTime(new Date(t)), new Observer(0, 0, 0), true, true);
    assert.ok(Math.acos(dot(sunDirection(t), fromRaDec(e.ra * 15 * DEG, e.dec * DEG))) / DEG < .02);
  }
});

test('the smooth path between two snapshots stays on the orbit', () => {
  const t = cat.newest; let worst60 = 0, worst240 = 0;
  for (let i = 0; i < cat.n; i += 97) for (const h of [60, 240]) {
    const a = orbits.at(i, t), b = orbits.at(i, t + h * 1000), m = orbits.at(i, t + h * 500); if (!a || !b || !m) continue;
    const v = s => [s.position.x, s.position.y, s.position.z, s.velocity.x, s.velocity.y, s.velocity.z];
    const p = hermite(v(a), v(b), 0, .5, h), e = Math.hypot(p[0] - m.position.x, p[1] - m.position.y, p[2] - m.position.z);
    if (h === 60) worst60 = Math.max(worst60, e); else worst240 = Math.max(worst240, e);
  }
  assert.ok(worst60 < .02, `60 s: ${worst60}`); assert.ok(worst240 < .6, `240 s: ${worst240}`);
});

test('shadow and look angles behave', () => {
  assert.equal(sunlight([7000, 0, 0], [1, 0, 0]), 1); assert.equal(sunlight([-7000, 0, 0], [1, 0, 0]), 0); assert.equal(sunlight([-7000, 6600, 0], [1, 0, 0]), 1);
  const o = observer(12.97, 77.56, cat.newest), up = o.pos.map((v, k) => v + o.up[k] * 500), l = look(o, up);
  assert.ok(Math.abs(l.alt / DEG - 90) < .001 && Math.abs(l.range - 500) < .001);
});

test('a night of passes is found quickly and makes sense', () => {
  const from = Date.UTC(2026, 11, 23, 6, 30), t0 = performance.now(), list = findPasses(orbits, { lat: 12.97, lon: 77.56, from, to: from + 864e5, dark: 1 });
  const ms = performance.now() - t0; assert.ok(list.length > 5, `${list.length} passes`);
  for (const p of list) { assert.ok(p.end > p.start && p.peakAlt > 10 * DEG); assert.ok(p.end - p.start < 30 * 60000); }
  console.log(`   ${list.length} passes in ${Math.round(ms)} ms`);
  for (const p of list.slice(0, 60)) console.log('   ', new Date(p.start + 19800000).toISOString().slice(11, 16), cat.names[p.i], p.train ? `train of ${p.train.length}` : '', 'mag', p.mag.toFixed(1), Math.round(p.peakAlt / DEG) + '°', p.fades ? 'fades' : '');
});
