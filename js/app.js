import { Renderer } from './renderer.js';
import { Camera, heightAt, liftAt } from './camera.js';
import { loadCatalog } from './catalog.js';
import { Engine } from './engine.js';
import { Ribbon } from './ribbon.js';
import { Lift } from './lift.js';
import { drawLand } from './land.js';
import { LESSONS, icon } from './lessons.js';
import { openSky, openPlaces, openPlay } from './sheets.js';
import { openStart } from './start.js';
import { KINDS, K } from './kinds.js';
import { plain, OWNERS } from './names.js';
import { magnitude, eyeLimit } from './brightness.js';
import { Body, Equator, Observer, MakeTime, Illumination } from '../vendor/astronomy.js';
import { observer, look, sunDirection, sidereal, precession, sunlight, altitude, bearing, direction, fromRaDec, hermite, rotate, dot, norm, sub, add, scale, clamp, mix, smooth, DEG, TAU, RE } from './frames.js';

const $ = s => document.querySelector(s), params = new URLSearchParams(location.search), still = params.has('still'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const fmt = n => Math.round(n).toLocaleString('en-IN');
const PLANETS = [['Venus', '#fffbe6'], ['Jupiter', '#ffe9cf'], ['Mars', '#ffb48a'], ['Saturn', '#ffeab8'], ['Mercury', '#e8e2da']];
const curve = (pts, v) => { let i = 1; while (i < pts.length - 1 && v > pts[i][0]) i++; const [a, b] = [pts[i - 1], pts[i]], t = clamp((v - a[0]) / (b[0] - a[0]), 0, 1); return a[1] * Math.pow(b[1] / a[1], t); };

class App {
  constructor() {
    this.canvas = $('#sky'); this.over = $('#over'); this.g = this.over.getContext('2d'); this.R = new Renderer(this.canvas); this.cam = new Camera();
    this.sim = Date.now(); this.live = true; this.speed = 1; this.mask = 255; this.eyeOnly = false; this.lines = true; this.sel = null; this.liftGoal = 0; this.liftV = 0; this.fresh = true;
    this.vel = [0, 0]; this.near = new Float32Array(3000 * 16); this.list = []; this.last = performance.now(); this.count = { seen: 0, all: 0 }; this.pointers = new Map(); this.busyUntil = 0;
    const saved = (() => { try { return JSON.parse(localStorage.getItem('sky-tonight') || '{}'); } catch { return {}; } })();
    this.place = saved.place || null; this.dark = saved.dark ?? null; this.met = !!saved.met;
  }
  save() { try { localStorage.setItem('sky-tonight', JSON.stringify({ place: this.place, dark: this.dark, met: this.met })); } catch { /* private window */ } }

  async start() {
    const [cat, stars, sky, places] = await Promise.all([loadCatalog(params.get('data') || 'data/sky.bin.gz'), fetch('assets/stars.bin').then(r => r.arrayBuffer()), fetch('assets/sky.json').then(r => r.json()), fetch('assets/places.txt').then(r => r.text())]);
    this.cat = cat; this.sky = sky; this.engine = new Engine(cat); this.engine.drop = b => this.R.gl.deleteBuffer(b);
    const L = places.split('\n'), zones = L[0].split(','); this.places = L.slice(1).map(l => { const [name, cc, lat, lon, z, pop] = l.split('|'); return { name, cc, lat: +lat, lon: +lon, tz: zones[z], pop: +pop }; });
    const info = new Float32Array(cat.n * 4); for (let i = 0; i < cat.n; i++) { info[i * 4] = cat.col.mag[i] / 100; info[i * 4 + 1] = cat.col.kind[i]; info[i * 4 + 2] = 0; info[i * 4 + 3] = i; }
    this.info = info; this.R.setInfo(info); this.R.setStars(stars);
    this.ribbon = new Ribbon($('#ribbon'), this); this.lift = new Lift($('#lift'), this, cat.col);
    if (params.has('t')) { this.sim = Date.parse(params.get('t')) || +params.get('t'); this.live = false; this.speed = +params.get('speed') || (still ? 0 : 1); }
    else if (cat.newest < Date.now() - 20 * 864e5) this.old = true;
    if (!this.place) this.place = this.guess();
    if (params.has('at')) { const [lat, lon] = params.get('at').split(',').map(Number); this.place = this.nearest(lat, lon); }
    this.setPlace(this.place, false); this.face(); this.bind();
    this.R.load('assets/milkyway.jpg').then(b => { this.R.milkyT = this.R.image(b); });
    this.earth('');
    document.body.classList.add('ready'); this.say(this.sunAlt > -4 && this.sunAlt < 78 ? 'Pull down the sun.' : 'Catch a light.');
    if (!still) requestAnimationFrame(t => this.loop(t));
    if (params.has('start') || !still && !params.has('t') && !this.met) openStart(this);
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  earth(size) { if (this.earthSize === size || this.earthSize === '-4k') return; this.earthSize = size; for (const [k, f] of [['dayT', 'day'], ['nightT', 'night']]) this.R.load(`assets/earth-${f}${size}.jpg`).then(b => { const old = this.R[k]; this.R[k] = this.R.image(b); this.R.gl.deleteTexture(old); }).catch(() => {}); }

  // Place and time -----------------------------------------------------------
  guess() { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone.replace('Asia/Calcutta', 'Asia/Kolkata'); return (tz === 'Asia/Kolkata' && this.places.find(p => p.name === 'Bengaluru')) || this.places.find(p => p.tz === tz) || this.places.find(p => p.name === 'Bengaluru'); }
  nearest(lat, lon) { let best = this.places[0], d = 1e9; for (const p of this.places) { const e = (p.lat - lat) ** 2 + ((p.lon - lon) * Math.cos(lat * DEG)) ** 2; if (e < d) { d = e; best = p; } } return { ...best, lat, lon }; }
  setPlace(p, user = true) {
    this.place = p; this.cam.home(p.lat, p.lon); if (this.dark === null || user) this.setDark(p.pop > 900 ? 0 : p.pop > 90 ? 1 : 2, false);
    else this.setDark(this.dark, false);
    this.clockF = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit', timeZone: p.tz }); this.hourF = new Intl.DateTimeFormat('en', { hour: 'numeric', timeZone: p.tz });
    this.newNight(true); if (user) { this.save(); this.face(); }
  }
  setDark(d, user = true) { this.dark = d; if (this.landKind !== d) { this.landKind = d; this.R.setLand(drawLand(d)); } if (user) { this.save(); this.newNight(true); } }
  clock(ms, hour) { return (hour ? this.hourF : this.clockF).format(ms).toLowerCase(); }
  noon(ms) { const f = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23', timeZone: this.place.tz }); const p = Object.fromEntries(f.formatToParts(ms).map(x => [x.type, +x.value])); const since = (p.hour * 3600 + p.minute * 60 + p.second) * 1000 + ms % 1000; return ms - since + 432e5 - (since < 432e5 ? 864e5 : 0); }
  newNight(force) {
    const from = this.noon(this.live ? Date.now() : this.sim); if (!force && from === this.night) return; this.night = from; this.ribbon.setDay(from); this.ribbon.passes = [];
    const key = this.passKey = {}; this.engine.passes({ lat: this.place.lat, lon: this.place.lon, from, to: from + 864e5, dark: this.dark }).then(l => { if (this.passKey === key) { this.ribbon.passes = l; } }).catch(e => console.error(e));
  }
  setTime(ms, held) { this.sim = ms; this.live = false; this.held = !!held; this.touched(); if (Math.abs(this.speed) > 1 && held) this.speed = 1; }
  release() { this.held = false; }
  goLive() { this.live = true; this.speed = 1; this.autoFast = false; this.newNight(); }
  get base() { return observer(this.place.lat, this.place.lon, this.sim); }
  get sunAlt() { return altitude(this.base, sunDirection(this.sim)) / DEG; }
  /** Turns the view to the Sun by day, and to the best light by night. */
  face() { const o = this.base, s = sunDirection(this.sim), a = altitude(o, s) / DEG; this.cam.az = bearing(o, s) - (innerWidth > 760 ? 24 * DEG : 0); this.cam.alt = clamp(a > 0 ? a * .62 + 8 : 38, 34, 62) * DEG; }
  liftTo(u) { this.liftGoal = u; this.touched(); if (u > .3) this.earth(innerWidth * devicePixelRatio > 1100 ? '-4k' : ''); if (u > .62 && this.live && !this.lesson) { this.live = false; this.speed = 60; this.autoFast = true; } if (u === 0 && this.autoFast) this.goLive(); }
  label(p) { return p.train ? `${p.train.length} Starlinks in a line` : plain(this.cat.names[p.i]); }
  showPass(p) { if (this.cam.lift > .02) this.liftTo(0); this.live = false; this.autoFast = false; this.speed = 1; this.sim = p.start + 4000; this.touched(); this.select(p.i); const mid = p.peakAlt > 70 * DEG ? p.startAz : p.peakAz ?? p.startAz; this.turn(mid, clamp(p.peakAlt, 34 * DEG, 60 * DEG)); this.speed = 8; }
  turn(az, alt) { const d = ((az - this.cam.az) % TAU + TAU * 1.5) % TAU - Math.PI; this.goal = { az: this.cam.az + d, alt }; }

  // Words --------------------------------------------------------------------
  say(t) { const h = $('#say'); if (t) { h.textContent = t; h.classList.remove('off'); } else h.classList.add('off'); this.placeTag(); }
  touched() { if (!this.fresh) return; this.fresh = false; this.say(''); $('#count').hidden = false; }
  toast(t, ms = 3200) { $('#toast')?.remove(); if (!t) return; const d = document.createElement('p'); d.id = 'toast'; d.textContent = t; document.body.append(d); d.animate?.([{ opacity: 0, transform: 'translate(-50%,-30%)' }, { opacity: 1, transform: 'translate(-50%,-50%)' }], { duration: 420, easing: 'cubic-bezier(.2,1.5,.4,1)' }); clearTimeout(this.toastT); this.toastT = setTimeout(() => d.remove(), ms); }
  placeTag() { let b = $('#where'); if (!b) { b = document.createElement('button'); b.id = 'where'; b.dataset.touch = ''; b.onclick = () => openPlaces(this); $('#top').append(b); } b.firstChild ? b.firstChild.data = this.place.name : b.textContent = this.place.name; }
  /** When there is nothing to see yet, point to the next light. */
  nextLight(show) { let b = $('#next'); if (!b) { b = document.createElement('button'); b.id = 'next'; b.dataset.touch = ''; b.hidden = true; b.onclick = () => { if (this.nextP) this.showPass(this.nextP); }; $('#top').append(b); } const p = show && this.ribbon.passes.filter(q => q.start > this.sim + 5000).sort((a, b) => a.start - b.start)[0]; this.nextP = p; b.hidden = !p; if (p) { const t = `${this.label(p)}, ${this.clock(p.start)}`; if (b.dataset.t !== t) { b.dataset.t = t; b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg><span></span>'; b.lastChild.textContent = t; } } }

  // Choosing a satellite -----------------------------------------------------
  select(i) {
    this.sel = i; this.path = null; this.follow = false; const card = $('#card'); card.hidden = i === null; if (i === null) return;
    const c = this.cat.col, k = KINDS[c.kind[i]], own = OWNERS[this.cat.owners[c.owner[i]]], year = c.day[i] ? new Date((c.day[i] - 8000) * 864e5).getUTCFullYear() : (this.cat.launches[c.launch[i]] || '').slice(0, 4);
    card.innerHTML = `<button class="shut" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button><h2></h2><p class="kind"><i class="dot" style="background:${k.color}"></i><span></span></p><dl><div><dt>Up</dt><dd id="cUp"></dd></div><div><dt>Speed</dt><dd id="cSp"></dd></div><div><dt>One lap</dt><dd>${lap(1440 / (c.motion[i] / 1e8))}</dd></div></dl><div class="next"></div>`;
    card.querySelector('h2').textContent = plain(this.cat.names[i]); card.querySelector('.kind span').textContent = [k.one, own, year].filter(Boolean).join(', ');
    card.querySelector('.shut').onclick = () => this.select(null);
    const next = card.querySelector('.next'), p = this.ribbon.passes.find(q => (q.i === i || q.train?.includes(i)) && q.end > this.sim);
    if (p && !(p.start < this.sim)) { const b = document.createElement('button'); b.className = 'pill'; b.textContent = `See it at ${this.clock(p.start)}`; b.onclick = () => this.showPass(p); next.append(b); }
    const f = document.createElement('button'); f.className = 'pill'; f.textContent = 'Follow'; f.setAttribute('aria-pressed', 'false'); f.onclick = () => { this.follow = !this.follow; f.setAttribute('aria-pressed', this.follow); }; next.append(f);
  }
  posOf(i) { const p = this.pair; if (!p) return null; const j = i * 6; if (!p.a.arr[j] && !p.a.arr[j + 1]) return null; return hermite(p.a.arr.subarray(j, j + 6), p.b.arr.subarray(j, j + 6), 0, p.s, p.span); }
  pick(x, y) {
    let best = null, d = matchMedia('(pointer:coarse)').matches ? 34 : 24; const space = this.cam.lift > .5, P = this.cam.lift > .02 ? null : this.list;
    const test = (i, dir, bonus) => { const s = this.R.toScreen(dir); if (!s) return; const e = Math.hypot(s[0] - x, s[1] - y) - bonus; if (e < d) { d = e; best = i; } };
    if (P) for (const n of P) test(n.i, n.dir, n.seen ? 14 : 0); else { const C = this.view.cam.pos; for (let i = 0; i < this.cat.n; i++) { if (!(this.mask >> this.cat.col.kind[i] & 1)) continue; const p = this.posOf(i); if (!p) continue; const r = sub(p, C), L = Math.hypot(...r); const b = dot(C, r) / L, D = b * b - dot(C, C) + 6371 ** 2; if (D > 0 && b < 0 && -b - Math.sqrt(D) < L) continue; test(i, scale(r, 1 / L), space && this.cat.col.kind[i] === K.station ? 8 : 0); } }
    return best;
  }

  // Input --------------------------------------------------------------------
  bind() {
    const c = this.canvas, P = this.pointers, pos = e => [e.clientX, e.clientY]; let down = null, pinch = 0;
    c.addEventListener('pointerdown', e => {
      c.setPointerCapture(e.pointerId); P.set(e.pointerId, pos(e)); this.goal = null; this.vel = [0, 0]; this.stopFilm();
      if (this.lesson?.down?.(pos(e))) { down = { lesson: true }; return; }
      if (P.size === 2) { const [a, b] = [...P.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); down = { pinch: true }; return; }
      const s = this.sunAt; down = { at: pos(e), last: pos(e), moved: 0, sun: !this.lesson && s && Math.hypot(s[0] - e.clientX, s[1] - e.clientY) < 74 };
      if (down.sun) { down.morning = this.sun2 > this.sunAlt; down.off = this.sunAlt - altitude(this.base, this.R.fromScreen(...pos(e))) / DEG; this.autoFast = false; } c.classList.add('held');
    });
    c.addEventListener('pointermove', e => {
      if (!P.has(e.pointerId)) { if (e.pointerType === 'mouse' && !this.lesson) { this.hoverAt = pos(e); } return; }
      P.set(e.pointerId, pos(e)); if (!down) return; if (down.lesson) { this.lesson?.move?.(pos(e)); return; }
      if (down.pinch && P.size === 2) { const [a, b] = [...P.values()], q = Math.hypot(a[0] - b[0], a[1] - b[1]); this.zoom(q / pinch); pinch = q; return; }
      if (!down.last) return; const [x, y] = pos(e), dx = x - down.last[0], dy = y - down.last[1]; down.last = [x, y]; down.moved += Math.hypot(dx, dy);
      if (down.sun) { let a = altitude(this.base, this.R.fromScreen(x, y)) / DEG + down.off; if (a < 0) a = Math.max(-26, a * 1.7); this.setTime(this.sunTime(a, down.morning), true); return; }
      if (down.moved > 5) { this.pan(dx, dy); this.vel = [mix(this.vel[0], dx, .5), mix(this.vel[1], dy, .5)]; if (this.fresh && down.moved > 60) this.touched(); }
    });
    const up = e => {
      P.delete(e.pointerId); c.classList.remove('held'); const d = down; if (P.size) return; down = null; if (!d) return; if (d.lesson) { this.lesson?.up?.(pos(e)); return; }
      if (d.sun) this.release(); else if (d.moved !== undefined && d.moved <= 6 && e.type === 'pointerup') { if (this.lesson?.tap) { this.lesson.tap(pos(e)); return; } const i = this.pick(...pos(e)); if (i !== null) { this.touched(); this.select(i); } else this.select(null); }
    };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('pointerleave', () => { this.hoverAt = null; });
    c.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0014))); }, { passive: false });
    c.addEventListener('keydown', e => { const k = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key]; if (k) { e.preventDefault(); this.pan(...k); this.touched(); } if (e.key === '+' || e.key === '=') this.zoom(1.2); if (e.key === '-') this.zoom(1 / 1.2); if (e.key === 'Enter' && this.list.length) { const b = this.list.reduce((p, q) => q.mag < p.mag ? q : p); this.touched(); this.select(b.i); } });
    addEventListener('keydown', e => { if (e.target.closest?.('input,dialog,button,[role=slider]') || $('#start')) return; if (e.key === ' ') { e.preventDefault(); $('#film').click(); } if (e.key === 'n' && !this.lesson) $('#now').click(); if (e.key === 'p') openPlay(this); if (e.key === 'u' && !this.lesson) this.liftTo(this.liftGoal > .3 ? 0 : .8); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#start') && !$('#sheet').open) { if (this.lesson) this.leave(); else this.select(null); } });
    $('#play').onclick = () => openPlay(this); $('#set').onclick = () => openSky(this); $('#what').onclick = () => this.enter('what'); $('#about').onclick = () => openStart(this); $('#leave').onclick = () => this.leave(); $('#now').onclick = () => { this.stopFilm(); this.goLive(); if (this.liftGoal) this.liftTo(0); }; $('#film').onclick = () => this.film ? this.stopFilm() : this.playFilm();
    addEventListener('visibilitychange', () => { this.last = performance.now(); });
  }
  pan(dx, dy) {
    const v = this.view, rad = 2 / (innerHeight * v.cam.f) * (v.cam.k > .5 ? 1.05 : 1);
    if (this.cam.lift < .03) { this.cam.az -= dx * rad / Math.max(.35, Math.cos(this.cam.alt)); this.cam.alt = clamp(this.cam.alt + dy * rad, 4 * DEG, 89.5 * DEG); this.follow = false; }
    else { const s = clamp(rad * v.cam.h / 6371, .00002, .006) / DEG; this.cam.lon -= dx * s / Math.max(.3, Math.cos(this.cam.lat * DEG)); this.cam.lat = clamp(this.cam.lat + dy * s, -88, 88); }
  }
  zoom(q) {
    if (this.lesson && !this.lesson.zoom) return; const c = this.cam;
    if (this.liftGoal > .02) { let u = clamp(this.liftGoal - Math.log(q) * .16, 0, 1); if (u < .3 && q > 1) u = 0; this.liftTo(u); return; }
    const z = c.zoom * q; if (z < .62 && q < 1) { this.over1 = (this.over1 || 0) - Math.log(q); if (this.over1 > .5) { this.over1 = 0; this.liftTo(.66); } } else this.over1 = 0; c.zoom = clamp(z, .6, 9);
  }
  sunTime(alt, morning) { const noon = this.night + (morning ? 864e5 : 0), dir = morning ? -1 : 1; let a = noon, b = noon + dir * 432e5; const f = t => altitude(observer(this.place.lat, this.place.lon, t), sunDirection(t)) / DEG; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (f(m) > alt) a = m; else b = m; } return (a + b) / 2; }

  // The film: one evening in under a minute, then up and out ------------------
  playFilm() {
    this.leave(); this.select(null); this.touched(); if (this.cam.lift > .02) this.liftTo(0);
    const set = this.sunTime(0, false); this.film = { t: 0, set, step: 0 }; this.live = false; this.speed = 130; this.sim = set - 7 * 6e4; document.body.classList.add('film'); const o = this.base; this.turn(bearing(o, sunDirection(this.sim)) + 20 * DEG, 38 * DEG); $('#film').innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 6h3.6v12H7zM13.4 6H17v12h-3.6z"/></svg>'; $('#film').setAttribute('aria-label', 'Stop');
  }
  stopFilm() { if (!this.film) return; this.film = null; document.body.classList.remove('film'); $('#film').innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg>'; $('#film').setAttribute('aria-label', 'Play the whole night'); if (this.cam.lift < .1) this.speed = 1; }
  filmStep(dt) {
    const f = this.film; f.t += dt; const once = (n, at, fn) => { if (f.step === n && f.t > at) { f.step++; fn(); } };
    once(0, 14, () => this.toast('Dark down here. Still sunny up there.', 5200));
    once(1, 41, () => { this.speed = 60; this.liftTo(liftAt(11000)); });
    once(2, 47, () => this.toast(`${fmt(this.cat.n)} of them.`, 4200));
    once(3, 54, () => this.liftTo(liftAt(46000)));
    once(4, 64, () => this.stopFilm());
    if (f.t < 40 && !this.goal) { const p = this.ribbon.passes.filter(q => q.end > this.sim && q.start < this.sim + 12e4).sort((a, b) => a.mag - b.mag)[0]; if (p && f.aim !== p) { f.aim = p; this.turn(p.peakAz ?? p.startAz, clamp(p.peakAlt * .7, 34 * DEG, 52 * DEG)); this.goal.slow = true; } }
  }

  // Lessons ------------------------------------------------------------------
  enter(id) {
    this.leave(); this.stopFilm(); this.select(null); const L = LESSONS.find(l => l.id === id); this.before = { cam: { lat: this.cam.lat, lon: this.cam.lon, az: this.cam.az, alt: this.cam.alt, zoom: this.cam.zoom, spaceZoom: this.cam.spaceZoom }, lift: this.liftGoal, sim: this.sim, live: this.live, speed: this.speed, mask: this.mask };
    this.fresh = false; $('#count').hidden = true; document.body.classList.add('toy'); $('#lesson').hidden = false; $('#tools').innerHTML = ''; this.note(''); this.lesson = L.make(this, $('#tools')); this.say(L.title); $('#leave').focus({ preventScroll: true });
  }
  leave() { if (!this.lesson) return; this.lesson.end?.(); this.lesson = null; const b = this.before; Object.assign(this.cam, b.cam); this.mask = b.mask; this.liftGoal = b.lift; this.live = b.live; this.speed = b.speed; if (!b.live) this.sim = b.sim; document.body.classList.remove('toy'); $('#lesson').hidden = true; $('#count').hidden = false; this.say(''); this.canvas.focus({ preventScroll: true }); }
  note(t) { const n = $('#note'); if (n.textContent !== t) n.textContent = t; }

  // One frame ----------------------------------------------------------------
  loop(now) { requestAnimationFrame(t => this.loop(t)); const dt = Math.min(.1, (now - this.last) / 1000); this.last = now; this.frame(dt, now / 1000); this.pace(dt); }
  /** Keeps it smooth: on a slow machine the picture gets a little softer instead of the motion getting jerky. */
  pace(dt) { if (dt >= .1 || document.hidden) return; this.beat = (this.beat ?? dt) * .96 + dt * .04; this.beats = (this.beats || 0) + 1; if (this.beats < 70) return; const q = this.quality ?? 0; if (this.beat > .0235 && q < 3) { this.quality = q + 1; this.beats = 0; this.beat = .017; } }
  frame(dt, clock) {
    const { cam, R } = this;
    if (this.live) this.sim = Date.now(); else if (!this.held && !this.lesson?.frozen) this.sim += dt * 1000 * this.speed;
    if (this.film) this.filmStep(dt);
    // The lift has weight: a spring with a little overshoot.
    const gap = this.liftGoal - cam.lift, stiff = 16; this.liftV += (gap * stiff - this.liftV * 7.2) * dt; cam.lift = Math.max(0, cam.lift + this.liftV * dt); if (calm.matches || still) { cam.lift = this.liftGoal; this.liftV = 0; } if (this.liftGoal === 0 && cam.lift < .012 && Math.abs(this.liftV) < .05) { cam.lift = 0; this.liftV = 0; }
    if (!this.lesson && this.liftGoal < .35) { const q = 1 - Math.exp(-dt * 3); let d = this.place.lon - cam.lon; d = ((d + 540) % 360 + 360) % 360 - 180; cam.lon += d * q; cam.lat += (this.place.lat - cam.lat) * q; }
    if (this.goal) { const q = 1 - Math.exp(-dt * (this.goal.slow ? 1.1 : 3.4)); cam.az += (this.goal.az - cam.az) * q; cam.alt += (this.goal.alt - cam.alt) * q; if (Math.abs(this.goal.az - cam.az) < .02 && Math.abs(this.goal.alt - cam.alt) < .02) this.goal = null; }
    else if (!this.pointers.size && this.view && Math.hypot(...this.vel) > .1) { this.pan(this.vel[0] * dt * 60, this.vel[1] * dt * 60); const k = Math.exp(-dt * 3.6); this.vel = this.vel.map(v => v * k); }
    this.lesson?.tick?.(dt); this.compass?.(cam);
    cam.az = (cam.az % TAU + TAU) % TAU;

    const q = this.quality ?? 0, dpr = Math.min(devicePixelRatio || 1, [innerWidth < 760 ? 2 : 1.75, 1.4, 1.1, .8][q]); this.lean = q > 0; const W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; this.over.width = W; this.over.height = H; }
    const C = cam.compute(this.sim, W / H), sun = sunDirection(this.sim), o = C.o, sa = altitude(o, sun) / DEG;
    if (!this.skyAt || Math.abs(this.skyAt - this.sim) > 3e4 || this.skyPlace !== this.place) this.heavens();
    const pair = this.pair = this.engine.at(this.sim, this.speed, a => R.snap(a)); if (pair && this.shown !== pair.a) { R.setSnaps(pair.a.buf, pair.b.buf); this.shown = pair.a; }
    const air = 1 - smooth(20, 200, C.h), limit = eyeLimit(sa, this.dark), night = 1 - smooth(-14, -4, sa);
    const aim = this.lesson?.shift ? this.lesson.shift[innerWidth < 760 ? 1 : 0] : 0; this.shift = still ? aim : mix(this.shift || 0, aim, 1 - Math.exp(-dt * 4)); const v = this.view = { shift: this.shift, cam: C, W, H, dpr, sun, moon: this.moon, zenith: o.up, north: o.north, east: o.east, stars: this.prec, turn: sidereal(this.sim), time: clock, sunAlt: sa,
      dayness: smooth(-9, 6, sa), glow: [1, .5, .13, .02][this.dark] * night, milk: mix([.0, .02, .34, .75][this.dark] * smooth(-10, -17, sa), .11, 1 - air), sunSize: mix(.017, .012, 1 - air),
      expose: mix(curve([[-20, 1400], [-12, 1500], [-8, 900], [-4, 170], [0, 32], [6, 13], [20, 9.5], [60, 8.5]], sa), 5.2, 1 - air), earthLight: mix(4, 3.1, 1 - air), limit, starLimit: mix(Math.min(limit + .5, 6.6), 6, 1 - air), starGain: mix(1, .8, 1 - air), mask: this.lesson?.mask ?? this.mask, ghost: this.lesson?.ghost ?? 1, eyeOnly: this.eyeOnly, s: pair?.s ?? 0, span: pair?.span ?? 60, tail: clamp(Math.abs(this.speed) * .8, 24, 130) / (pair?.span ?? 60), lean: this.lean };
    this.cull(v, o, sun, limit);
    R.begin(v);
    if (this.lines && night > .2 && C.h < 30 && !this.lesson) R.line(this.conLines(o), { far: true, pairs: true, alpha: .13 * night * [.5, .8, 1, 1][this.dark], width: .8, color: '#9fb8ff' });
    const pl = []; for (const p of this.planets) if (p.mag < limit + .4 && (C.h > 30 || dot(p.dir, o.up) > .02)) pl.push(...add(C.pos, scale(p.dir, 1e6)), ...p.rgb, 1, 7 - p.mag * 1.6); R.points(pl);
    this.lesson?.under?.(R);
    if (pair && !this.lesson?.hideSats) R.satellites();
    if (this.sel !== null) this.drawPath(v, o);
    this.lesson?.draw?.(R);
    const s = C.h < 30 && altitude(o, sun) > -.06 ? R.toScreen(sun) : null; this.sunAt = s; const later = altitude(observer(this.place.lat, this.place.lon, this.sim + 6e4), sun) / DEG; this.sun2 = later;
    this.overlay(v, o); if (!this.lesson) { this.ribbon.draw(this.sim, dpr); this.lift.draw(cam.lift, dpr); }
    if (clock > (this.nextHud || 0)) { this.nextHud = clock + .2; this.hud(v); }
  }
  heavens() {
    this.skyAt = this.sim; this.skyPlace = this.place; this.prec = precession(this.sim); const t = MakeTime(new Date(this.sim)), ob = new Observer(this.place.lat, this.place.lon, 0), at = b => { const e = Equator(b, t, ob, true, true); return fromRaDec(e.ra * 15 * DEG, e.dec * DEG); };
    this.moon = at(Body.Moon); this.planets = PLANETS.map(([n, c]) => ({ name: n, dir: at(Body[n]), mag: Illumination(Body[n], t).mag, rgb: [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255) }));
    this.conCache = null;
  }
  conLines(o) { if (!this.conCache) { const out = []; for (const l of this.sky.lines) for (let i = 0; i + 3 < l.length; i += 2) for (const k of [i, i + 2]) out.push(...rotate(this.prec, fromRaDec(l[k] * DEG, l[k + 1] * DEG))); this.conCache = out; } const L = this.conCache, up = o.up, out = []; for (let i = 0; i < L.length; i += 6) if (L[i] * up[0] + L[i + 1] * up[1] + L[i + 2] * up[2] > .03 && L[i + 3] * up[0] + L[i + 4] * up[1] + L[i + 5] * up[2] > .03) out.push(...L.slice(i, i + 6)); return out; }

  /** Finds what is above the horizon now and which of it an eye could see. */
  cull(v, o, sun, limit) {
    const p = this.pair, list = this.list = []; if (this.lesson?.home) { o = this.base; limit = eyeLimit(altitude(o, sun) / DEG, this.dark); } if (!p || v.cam.h > 60 && !this.lesson?.home) { this.R.nearN = 0; return; }
    const A = p.a.arr, B = p.b.arr, { mag, kind } = this.cat.col, N = this.near, s = p.s, h = p.span, s2 = s * s, s3 = s2 * s, a = 2 * s3 - 3 * s2 + 1, b = (s3 - 2 * s2 + s) * h, c = 3 * s2 - 2 * s3, d = (s3 - s2) * h, [ux, uy, uz] = o.up, base = dot(o.pos, o.up), mask = v.mask; let n = 0, seen = 0;
    for (let i = 0, j = 0; i < kind.length; i++, j += 6) {
      const x = a * A[j] + b * A[j + 3] + c * B[j] + d * B[j + 3], y = a * A[j + 1] + b * A[j + 4] + c * B[j + 1] + d * B[j + 4], z = a * A[j + 2] + b * A[j + 5] + c * B[j + 2] + d * B[j + 5];
      if (x * ux + y * uy + z * uz < base || !A[j] && !A[j + 1] || !B[j] && !B[j + 1]) continue; if (!(mask >> kind[i] & 1)) continue;
      const r = [x, y, z], rel = sub(r, o.pos), range = Math.hypot(...rel), dir = scale(rel, 1 / range), alt = Math.asin(clamp(dot(dir, o.up), -1, 1)), lit = sunlight(r, sun), ph = Math.acos(clamp(-dot(sun, dir), -1, 1)), m = lit > .02 ? magnitude(mag[i] / 100, range, ph, alt, kind[i] === K.starlink || kind[i] === K.net) - 2.5 * Math.log10(lit) : 99, eye = m < limit && alt > .05;
      if (eye) seen++; list.push({ i, dir, alt, range, mag: m, seen: eye, lit });
      if (n < 3000) { const q = n * 16; for (let k = 0; k < 6; k++) { N[q + k] = A[j + k]; N[q + 6 + k] = B[j + k]; } N[q + 12] = mag[i] / 100; N[q + 13] = kind[i]; N[q + 14] = eye ? 1 : 0; N[q + 15] = i; n++; }
    }
    this.R.setNear(N, n); this.count = { seen, all: list.length };
  }
  drawPath(v, o) {
    const i = this.sel, period = 864e5 / (this.cat.col.motion[i] / 1e8), P = this.path, high = v.cam.h > 60;
    if ((!P || P.high !== high || Math.abs(this.sim - P.mid) > P.half * .4) && !this.pathWait) { const mid = this.sim, half = high || period > 2e7 ? Math.min(period / 2, 432e5) : 14 * 6e4, n = 260; this.pathWait = true; this.engine.track(i, mid - half, mid + half, n).then(a => { if (this.sel === i) this.path = { i, mid, half, a, n, high }; }).finally(() => { this.pathWait = false; }); }
    if (!P || P.i !== i || P.high !== high) return; const color = KINDS[this.cat.col.kind[i]].color;
    if (v.cam.h > 60) { this.R.line(P.a, { color, alpha: .95, width: 1.5, hide: .12 }); return; }
    const past = [], next = []; for (let k = 0; k < P.n; k++) { const t = P.mid - P.half + 2 * P.half * k / (P.n - 1), q = observer(this.place.lat, this.place.lon, t), r = [P.a[k * 3], P.a[k * 3 + 1], P.a[k * 3 + 2]], l = look(q, r); if (l.alt < 0) continue; const dir = direction(o, l.alt, l.az); (t < this.sim ? past : next).push(t, ...dir); }
    const now = this.posOf(i), split = (L, a, fade) => { let run = []; const gap = 2 * P.half / (P.n - 1) * 1.5; for (let k = 0; k < L.length; k += 4) { if (run.length && L[k] - L[k - 4] > gap) { this.R.line(run, { far: true, color, alpha: a, width: 1.4, fade }); run = []; } run.push(L[k + 1], L[k + 2], L[k + 3]); } if (run.length > 3) this.R.line(run, { far: true, color, alpha: a, width: 1.4, fade }); };
    if (now) { const d = norm(sub(now, o.pos)); if (dot(d, o.up) > 0) { past.push(this.sim, ...d); next.unshift(this.sim, ...d); } } split(past, .4, [.2, 1]); split(next, .95, [1, .5]);
  }

  overlay(v, o) {
    const { g, R, over } = this, { dpr } = v, w = over.width / dpr, h = over.height / dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.textBaseline = 'middle'; g.lineJoin = 'round';
    const text = (t, x, y, size = 16, weight = 500, a = 1, align = 'center') => { g.font = `${weight} ${size}px Jost,sans-serif`; g.textAlign = align; g.globalAlpha = a; g.shadowColor = 'rgba(5,8,18,.85)'; g.shadowBlur = 7; g.fillStyle = '#fff'; g.fillText(t, x, y); g.shadowBlur = 0; g.globalAlpha = 1; }; this.text = text;
    const ground = 1 - smooth(1, 12, v.cam.h);
    if (ground > 0) ['North', 'NE', 'East', 'SE', 'South', 'SW', 'West', 'NW'].forEach((t, i) => { const s = R.toScreen(direction(o, -.045, i * Math.PI / 4)); if (s && s[0] > -40 && s[0] < w + 40 && s[1] < h - (w < 760 ? 200 : this.lesson ? 190 : 112)) text(t, s[0], s[1] + 12, i % 2 ? 14 : 18, 500, ground * (i % 2 ? .6 : .92)); });
    if (v.cam.h < 60 && !this.lesson?.quiet) {
      const boxes = [], free = (x, y, bw) => { if (y > h - 120 || (x < 300 && y < 210) || (y < 70 && x > w - 420)) return false; for (const b of boxes) if (Math.abs(b[0] - x) < (b[2] + bw) / 2 + 8 && Math.abs(b[1] - y) < 20) return false; boxes.push([x, y, bw]); return true; };
      for (const p of this.planets) if (p.mag < v.limit + .2 && dot(p.dir, o.up) > .06) { const s = R.toScreen(p.dir); if (s && free(s[0], s[1] + 18, 60)) text(p.name, s[0], s[1] + 18, 15, 450, .78); }
      const top = this.list.filter(n => n.seen && n.i !== this.sel).sort((a, b) => a.mag - b.mag).slice(0, w < 760 ? 4 : 7), used = new Set();
      for (const n of top) { const nm = plain(this.cat.names[n.i]).replace('International Space Station', 'Space Station'), key = this.cat.col.kind[n.i] === K.starlink ? 'S' + this.cat.col.launch[n.i] : nm; if (used.has(key)) continue; const s = R.toScreen(n.dir); if (!s) continue; g.font = '500 16px Jost'; const bw = g.measureText(nm).width; if (free(s[0] + 14 + bw / 2, s[1] - 13, bw)) { used.add(key); text(nm, s[0] + 14, s[1] - 13, 16, 500, .95, 'left'); } }
    }
    if (this.sel !== null) { const p = this.posOf(this.sel); if (p) { const rel = sub(p, v.cam.pos), d = norm(rel), up = v.cam.h > 60 || dot(d, o.up) > 0, s = up ? R.toScreen(d) : null, L = look(o, p); if (s) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(s[0], s[1], 15, 0, 7); g.stroke(); }
      const U = $('#cUp'), sp = this.velOf(this.sel); if (U) { U.innerHTML = `${fmt(Math.hypot(...p) - 6371)} <small>km</small>`; $('#cSp').innerHTML = `${sp.toFixed(1)} <small>km/s</small>`; }
      if (this.follow && v.cam.h < 30) { if (L.alt > 0) this.turn(L.az, clamp(L.alt, 20 * DEG, 85 * DEG)); } } }
    if (this.hoverAt && !this.pointers.size && !this.lesson) { const t = performance.now(); if (t - (this.hoverT || 0) > 70) { this.hoverT = t; this.hot = this.pick(...this.hoverAt); const s = this.sunAt; this.canvas.classList.toggle('hot', this.hot !== null || !!(s && Math.hypot(s[0] - this.hoverAt[0], s[1] - this.hoverAt[1]) < 60)); } if (this.hot !== null && this.hot !== this.sel) { const p = this.posOf(this.hot), s = p && R.toScreen(norm(sub(p, v.cam.pos))); if (s) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(s[0], s[1], 12, 0, 7); g.stroke(); text(plain(this.cat.names[this.hot]), s[0], s[1] + 26, 16, 500); } } }
    if (this.fresh && this.sunAt && v.sunAlt > -1) { const [x, y] = this.sunAt, k = calm.matches ? .5 : (v.time * .55) % 1, a = Math.sin(k * Math.PI); g.strokeStyle = `rgba(255,255,255,${.95 * a})`; g.lineWidth = 3; g.lineCap = 'round'; const yy = y + 44 + k * 46; g.beginPath(); g.moveTo(x, yy); g.lineTo(x, yy + 34); g.moveTo(x - 11, yy + 23); g.lineTo(x, yy + 35); g.lineTo(x + 11, yy + 23); g.stroke(); }
    this.lesson?.overlay?.(g, text, v);
  }
  velOf(i) { const p = this.pair; if (!p) return 0; const j = i * 6, A = p.a.arr; return Math.hypot(A[j + 3], A[j + 4], A[j + 5]); }
  hud(v) {
    if (this.lesson) { this.nextLight(false); return; } const up = v.cam.h > 60, S = $('#seen'), A = $('#all'), n = up ? this.shownCount() : this.count.seen;
    S.textContent = fmt(n); S.nextElementSibling.textContent = up ? 'in orbit' : 'you can see'; A.parentElement.hidden = up; A.textContent = fmt(this.count.all);
    this.nextLight(!this.fresh && !up && !this.film && this.count.seen < 4 && this.sel === null);
    $('#now').hidden = this.live || !!this.film; const near = Math.abs(this.speed) > 1 && !this.live; $('#now').textContent = near ? `${Math.round(this.speed)}× · Now` : 'Now';
    if (!this.live && !this.held) { const f = this.noon(this.sim); if (f !== this.night) this.newNight(); }
  }
  shownCount() { if (this.countMask !== this.mask) { this.countMask = this.mask; const k = this.cat.col.kind; let n = 0; for (let i = 0; i < k.length; i++) if (this.mask >> k[i] & 1) n++; this.countN = n; } return this.countN; }
}
export const lap = min => min < 100 ? `${Math.round(min)} <small>min</small>` : min < 2880 ? `${(min / 60).toFixed(min < 600 ? 1 : 0)} <small>h</small>` : `${(min / 1440).toFixed(1)} <small>days</small>`;

try { const app = window.sky = new App(); await app.start(); }
catch (e) { console.error(e); $('#say').textContent = e.message === 'webgl2' ? 'This browser can’t draw the sky. Try another.' : 'The sky didn’t load. Try again.'; document.body.classList.add('quiet'); }
