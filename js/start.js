// The way in: what this is, our take on it, and what to do. The real sky stays alive behind it.
import { TAU, clamp } from './frames.js';
import { icon } from './lessons.js';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const dot = (g, x, y, r, c = '#fff', a = 1) => { g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1; };
const earth = (g, x, y, r, lit = -2.4) => { const q = g.createRadialGradient(x + Math.cos(lit) * r * .7, y + Math.sin(lit) * r * .7, r * .1, x, y, r * 1.25); q.addColorStop(0, '#7fc0ff'); q.addColorStop(.45, '#2b67b8'); q.addColorStop(1, '#07122c'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const you = (g, x, y, s) => { g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = s * .16; g.beginPath(); g.arc(x, y - s * 1.7, s * .2, 0, 7); g.fill(); g.beginPath(); g.moveTo(x, y - s * 1.35); g.lineTo(x, y - s * .7); g.lineTo(x - s * .17, y); g.moveTo(x, y - s * .7); g.lineTo(x + s * .17, y); g.moveTo(x, y - s * 1.25); g.lineTo(x + s * .5, y - s * 1.75); g.stroke(); };

const SCENES = [
  // What it is: a dome of moving lights over one person.
  (g, w, h, t) => { const cx = w / 2, cy = h * .9, R = Math.min(w * .46, h * .8); g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, R, Math.PI, TAU); g.moveTo(cx - R - 14, cy); g.lineTo(cx + R + 14, cy); g.stroke();
    for (let i = 0; i < 26; i++) { const u = ((i * .618 + t * (.035 + (i % 5) * .009)) % 1), k = ((i * .37) % 1) * 1.7 - .85, a = Math.PI * (1 + u), rr = R * .97, x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * (1 - Math.abs(k) * .82), on = i % 6 === 0; for (let j = 1; j < 7; j++) { const b = a - j * .035; if (b > Math.PI) dot(g, cx + Math.cos(b) * rr, cy + Math.sin(b) * rr * (1 - Math.abs(k) * .82), on ? 1.8 : 1.1, '#fff', (on ? .6 : .3) * (1 - j / 7)); } dot(g, x, y, on ? 4 : 2, on ? '#fff' : ['#8fd0ff', '#ffd27a', '#73efbd'][i % 3]); } you(g, cx, cy, h * .13); },
  // Our take: your ground is in shadow while they are still in sunshine.
  (g, w, h, t) => { const R = h * 1.5, cx = w * .5, cy = h * .72 + R, k = .5 - .5 * Math.cos(t * .55), top = cy - R; const sx = w * .1, sy = top + h * (.02 + k * .36); g.save(); g.beginPath(); g.roundRect(0, 0, w, h, 14); g.clip(); g.fillStyle = '#0c1130'; g.fillRect(0, 0, w, h); const q = g.createRadialGradient(sx, sy, 2, sx, sy, w * .75); q.addColorStop(0, 'rgba(255,196,110,.75)'); q.addColorStop(.25, 'rgba(240,120,90,.28)'); q.addColorStop(1, 'rgba(60,70,150,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); dot(g, sx, sy, h * .062, '#ffd98a'); g.fillStyle = '#060a16'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; g.stroke();
    for (const [i, y] of [[0, .17], [1, .3], [2, .1]]) { const x = ((i * .37 + t * .045) % 1.1) * w, Y = h * y, on = clamp((k - .35) * 3, 0, 1); g.strokeStyle = `rgba(255,217,138,${.5 * on})`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(sx, sy); g.lineTo(x, Y); g.stroke(); dot(g, x, Y, 2.4 + 3 * on, on > .3 ? '#fff' : '#9fb0d8', .4 + .6 * on); } you(g, w * .68, top + h * .035, h * .13); g.restore(); },
  // What to do: pull the sun down, and the lights come out.
  (g, w, h, t) => { const u = (t * .28) % 1, e = u < .12 ? 0 : u < .55 ? 1 - Math.pow(1 - (u - .12) / .43, 3) : u < .9 ? 1 : 1 - (u - .9) / .1, gy = h * .76, y = h * .24 + e * h * .62, x = w * .5; const q = g.createLinearGradient(0, 0, 0, gy); const m = (a, b) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * e)).join()})`; q.addColorStop(0, m([63, 134, 214], [9, 14, 38])); q.addColorStop(1, m([160, 208, 240], [226, 122, 84])); g.fillStyle = q; g.beginPath(); g.roundRect(0, 0, w, h, 14); g.fill(); for (let i = 0; i < 13; i++) dot(g, ((i * .618 + .07 + t * .004 * (i % 3)) % 1) * w, ((i * .377) % 1) * gy * .8 + 6, i % 4 ? 1.7 : 3.4, '#fff', clamp(e * 1.5 - .5, 0, 1)); g.save(); g.beginPath(); g.rect(0, 0, w, gy); g.clip(); dot(g, x, y, h * .095, m([255, 250, 225], [255, 190, 110])); g.restore(); g.fillStyle = '#070b18'; g.beginPath(); g.roundRect(0, gy, w, h - gy, [0, 0, 14, 14]); g.fill();
    const hx = x + h * .05, hy = y + h * .03, a = u > .9 ? 0 : clamp((.93 - e) * 9, 0, 1); g.globalAlpha = a; g.fillStyle = '#fff'; g.strokeStyle = '#0b1020'; g.lineWidth = 2; g.beginPath(); const S = h * .2; g.moveTo(hx, hy); g.lineTo(hx + S * .02, hy + S); g.lineTo(hx + S * .25, hy + S * .78); g.lineTo(hx + S * .42, hy + S * 1.14); g.lineTo(hx + S * .58, hy + S * 1.06); g.lineTo(hx + S * .42, hy + S * .72); g.lineTo(hx + S * .72, hy + S * .7); g.closePath(); g.fill(); g.stroke(); g.globalAlpha = 1; },
];

// Three more small drawings for "how to use it".
const TAP = (g, w, h, t) => { const u = (t * .4) % 1, x = w * (.2 + u * .5), y = h * (.62 - .34 * Math.sin(u * 2.2)); for (let i = 1; i < 16; i++) { const v = Math.max(0, u - i * .012); dot(g, w * (.2 + v * .5), h * (.62 - .34 * Math.sin(v * 2.2)), 2.4 * (1 - i / 16), '#fff', .7 * (1 - i / 16)); } dot(g, x, y, 5); if (u > .3) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 13 + 4 * Math.sin(t * 5), 0, 7); g.stroke(); const a = clamp((u - .3) * 6, 0, 1), cx = clamp(x + 24, 0, w - 104); g.globalAlpha = a; g.fillStyle = '#1b2440'; g.beginPath(); g.roundRect(cx, y + 14, 98, 52, 10); g.fill(); g.fillStyle = '#fff'; g.font = '500 15px Jost,sans-serif'; g.fillText('Hubble', cx + 11, y + 35); g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '450 13px Jost,sans-serif'; g.fillText('7.6 km/s', cx + 11, y + 54); g.globalAlpha = 1; } };
const RISE = (g, w, h, t) => { const u = .5 - .5 * Math.cos(t * .6), R = h * (2.6 - 2.32 * u), cy = h * (.74 + .0 * u) + R * (1 - u) - h * .2 * u; g.save(); g.beginPath(); g.roundRect(0, 0, w, h, 14); g.clip(); g.fillStyle = '#060a18'; g.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) dot(g, ((i * .618) % 1) * w, ((i * .377) % 1) * h, 1, '#fff', .5); earth(g, w * .46, cy, R); for (let i = 0; i < 40; i++) { const a = i * 2.4 + t * .2, r = R * (1.06 + (i % 5) * .03); dot(g, w * .46 + Math.cos(a) * r, cy + Math.sin(a) * r, 1.8, '#fff', .9 * u); } g.restore(); const x = w - 20; g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x - 1, 16, 2, h - 32); dot(g, x, h - 16 - (h - 32) * u, 8); };
const SWIPE = (g, w, h, t) => { const u = (t * .45) % 1, e = clamp(u / .45, 0, 1), x0 = w * .14, y0 = h * .7, x1 = w * .74, y1 = h * .26, x = x0 + (x1 - x0) * e, y = y0 + (y1 - y0) * e; g.lineCap = 'round'; g.strokeStyle = '#73efbd'; g.lineWidth = 5; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.stroke(); if (u < .5) dot(g, x, y, 11, '#fff', .9); else { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x1, y1, 15, 0, 7); g.stroke(); dot(g, x1, y1, 4); g.fillStyle = '#fff'; g.font = '500 17px Jost,sans-serif'; g.globalAlpha = clamp((u - .5) * 8, 0, 1); g.textAlign = 'right'; g.fillText('That was it.', x1 + 14, y1 + 44); g.textAlign = 'left'; g.globalAlpha = 1; } };
const toy = id => (g, w, h, t) => icon(id, g, w, h * 1.08, t);

const KNOW = [
  [toy('throw'), 'Why don’t they fall?', 'They do, all the time. But they move 8 km every second, so the ground curves away before they can hit it.'],
  [SCENES[1], 'Why only after sunset?', 'Satellites have no lamps. You see sunshine bouncing off them. Your street is dark, but 500 km up it is still day.'],
  [toy('race'), 'Why do some never move?', 'Low ones race round in 90 minutes. At 36,000 km a lap takes one day, the same as Earth, so they hang still. That is where TV comes from.'],
  [toy('phone'), 'What are they all doing?', 'Two out of three are Starlink, carrying internet. Others find your phone, watch the rain or spy. People live on two of them.'],
];
const USE = [
  [SCENES[2], 'Pull down the sun', 'Night falls and the lights come out. The ribbon at the bottom slides through the whole night.'],
  [TAP, 'Tap a light', 'See what it is, who sent it up, how high and how fast.'],
  [RISE, 'Fly up', 'Drag the lift on the right. It goes from your street to 60,000 km.'],
  [SWIPE, 'Ask “What was that?”', 'Saw something move outside? Swipe the way it went and it tells you the name.'],
  [toy('smash'), 'Press Play', 'Six things to try with your hands. Throw a ball into orbit. Lose your phone. Break a satellite.'],
  [toy('shadow'), 'Set your sky', 'City, suburb, village or wild. The darker your place, the more you can see.'],
];

export function openStart(app) {
  if (document.querySelector('#start')) return; const night = app.sunAlt < -4;
  const s = document.createElement('section'); s.id = 'start'; s.tabIndex = -1; s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.setAttribute('aria-label', 'Sky tonight');
  const cell = ([, t, p]) => `<li><canvas aria-hidden="true"></canvas><div><h3>${t}</h3><p>${p}</p></div></li>`;
  s.innerHTML = `<div class="first"><h2><b></b> satellites are over <span></span> right now.</h2><ol>
    <li><canvas aria-hidden="true"></canvas><p>Every light here is a real one, where it is this second.</p></li>
    <li><canvas aria-hidden="true"></canvas><p>You don’t need a telescope. You need the hour after sunset.</p></li>
    <li><canvas aria-hidden="true"></canvas><p>${night ? 'Slide the night. Tap a light. Fly up.' : 'Pull down the sun. Tap a light. Fly up.'}</p></li></ol></div>
    <div class="more"><h2>What’s up there?</h2><ul class="know">${KNOW.map(cell).join('')}</ul><h2>What can you do?</h2><ul class="use">${USE.map(cell).join('')}</ul></div>
    <div class="bar"><button id="tell" class="pill" data-touch>Tell me more</button><button id="go" data-touch>Look up</button></div>`;
  document.body.append(s); document.body.classList.add('starting'); s.querySelector('h2 span').textContent = app.place.name;
  const all = [...s.querySelectorAll('canvas')], art = [...SCENES, ...KNOW.map(k => k[0]), ...USE.map(k => k[0])], num = s.querySelector('b'), tell = s.querySelector('#tell'); let shown = 0, t0 = performance.now(), open = true; const seen = new Set(all.slice(0, 3)); const eye = new IntersectionObserver(l => l.forEach(e => seen[e.isIntersecting ? 'add' : 'delete'](e.target)), { root: s, rootMargin: '80px' }); all.forEach(c => eye.observe(c));
  const draw = now => { if (!open) return; const t = (now - t0) / 1000 + 2, n = app.count.all; shown += (n - shown) * (calm.matches ? 1 : .09); num.textContent = Math.round(shown).toLocaleString('en-IN');
    all.forEach((c, i) => { if (!seen.has(c)) return; const w = c.clientWidth, h = c.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); art[i](g, w, h, calm.matches ? 4.2 : t); });
    if (calm.matches) setTimeout(() => draw(performance.now()), 500); else requestAnimationFrame(draw); }; draw(t0);
  const close = () => { if (!open) return; open = false; eye.disconnect(); app.met = true; app.save(); removeEventListener('keydown', key); document.body.classList.remove('starting'); s.classList.add('gone'); setTimeout(() => s.remove(), calm.matches ? 0 : 620); app.canvas.focus({ preventScroll: true }); navigator.vibrate?.(8); };
  const key = e => { if (e.key === 'Escape' || e.key === 'Enter' && document.activeElement !== tell) { e.preventDefault(); close(); } if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === s.querySelector('#go') ? tell : s.querySelector('#go')).focus(); } }; addEventListener('keydown', key);
  s.addEventListener('scroll', () => { const deep = s.scrollTop > innerHeight * .35; s.classList.toggle('deep', deep); tell.tabIndex = deep ? -1 : 0; }, { passive: true });
  tell.onclick = () => s.querySelector('.more').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' }); s.querySelector('#go').onclick = close; s.focus({ preventScroll: true });
}
