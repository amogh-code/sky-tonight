// The way in: what this is, our take on it, and what to do. The real sky stays alive behind it.
import { TAU, clamp } from './frames.js';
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
    const hx = x + h * .05, hy = y + h * .03, a = u > .92 ? 0 : 1; g.globalAlpha = a; g.fillStyle = '#fff'; g.strokeStyle = '#0b1020'; g.lineWidth = 2; g.beginPath(); const S = h * .2; g.moveTo(hx, hy); g.lineTo(hx + S * .02, hy + S); g.lineTo(hx + S * .25, hy + S * .78); g.lineTo(hx + S * .42, hy + S * 1.14); g.lineTo(hx + S * .58, hy + S * 1.06); g.lineTo(hx + S * .42, hy + S * .72); g.lineTo(hx + S * .72, hy + S * .7); g.closePath(); g.fill(); g.stroke(); g.globalAlpha = 1; },
];

export function openStart(app) {
  if (document.querySelector('#start')) return; const night = app.sunAlt < -4;
  const s = document.createElement('section'); s.id = 'start'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.setAttribute('aria-label', 'Sky tonight');
  s.innerHTML = `<h2><b></b> satellites are over <span></span> right now.</h2><ol>
    <li><canvas aria-hidden="true"></canvas><p>Every light here is a real one, where it is this second.</p></li>
    <li><canvas aria-hidden="true"></canvas><p>You don’t need a telescope. You need the hour after sunset.</p></li>
    <li><canvas aria-hidden="true"></canvas><p>${night ? 'Slide the night. Tap a light. Fly up.' : 'Pull down the sun. Tap a light. Fly up.'}</p></li></ol>
    <button id="go" data-touch>Look up</button>`;
  document.body.append(s); document.body.classList.add('starting'); s.querySelector('h2 span').textContent = app.place.name; s.tabIndex = -1;
  const all = [...s.querySelectorAll('canvas')], num = s.querySelector('b'); let shown = 0, t0 = performance.now(), open = true;
  const draw = now => { if (!open) return; const t = (now - t0) / 1000 + 2, n = app.count.all; shown += (n - shown) * (calm.matches ? 1 : .09); num.textContent = Math.round(shown).toLocaleString('en-IN');
    all.forEach((c, i) => { const w = c.clientWidth, h = c.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); SCENES[i](g, w, h, calm.matches ? 4.2 : t); });
    if (calm.matches) setTimeout(() => draw(performance.now()), 500); else requestAnimationFrame(draw); }; draw(t0);
  const close = () => { if (!open) return; open = false; app.met = true; app.save(); removeEventListener('keydown', key); document.body.classList.remove('starting'); s.classList.add('gone'); setTimeout(() => s.remove(), calm.matches ? 0 : 620); app.canvas.focus({ preventScroll: true }); navigator.vibrate?.(8); };
  const key = e => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); close(); } if (e.key === 'Tab') { e.preventDefault(); s.querySelector('#go').focus(); } }; addEventListener('keydown', key);
  s.querySelector('#go').onclick = close; s.focus({ preventScroll: true });
}
