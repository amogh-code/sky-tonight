// The night ribbon: noon to noon in the colours of the sky, with everything you could see drawn as arcs.
import { observer, sunDirection, altitude, DEG, clamp, mix } from './frames.js';
const SHADES = [[-18, 6, 9, 24], [-13, 11, 20, 52], [-8, 34, 52, 108], [-4, 104, 88, 130], [-1, 214, 128, 102], [2, 246, 184, 122], [7, 142, 186, 218], [18, 74, 142, 208], [90, 54, 122, 196]];
export function shade(a) { let i = 1; while (i < SHADES.length - 1 && a > SHADES[i][0]) i++; const p = SHADES[i - 1], q = SHADES[i], t = clamp((a - p[0]) / (q[0] - p[0]), 0, 1); return `rgb(${[1, 2, 3].map(k => Math.round(mix(p[k], q[k], t)))})`; }

export class Ribbon {
  constructor(el, app) {
    this.el = el; this.app = app; this.c = el.querySelector('canvas'); this.from = 0; this.passes = [];
    const at = e => { const r = this.c.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1); };
    let down = null;
    el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); down = { x: e.clientX, moved: false }; });
    el.addEventListener('pointermove', e => { this.hover = this.near(at(e), e); el.style.cursor = this.hover ? 'pointer' : 'ew-resize'; if (!down) return; if (Math.abs(e.clientX - down.x) > 4) down.moved = true; if (down.moved) app.setTime(this.from + at(e) * 864e5, true); });
    const up = e => { if (!down) return; const d = down; down = null; if (d.moved) { app.release(); return; } const p = this.near(at(e), e); p ? app.showPass(p) : (app.setTime(this.from + at(e) * 864e5), app.release()); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { down = null; app.release(); }); el.addEventListener('pointerleave', () => { this.hover = null; });
    el.addEventListener('keydown', e => { const k = { ArrowLeft: -1, ArrowRight: 1, PageDown: -30, PageUp: 30 }[e.key]; if (k) { e.preventDefault(); app.setTime(app.sim + k * 6e4); } });
  }
  setDay(from) { this.from = from; this.strip = null; }
  near(u, e) { const t = this.from + u * 864e5, r = this.c.getBoundingClientRect(), slack = 864e5 / r.width * (e.pointerType === 'mouse' ? 5 : 14); let best = null, d = slack; for (const p of this.passes) { const q = Math.max(0, p.start - t, t - p.end) + Math.abs((p.start + p.end) / 2 - t) * .1 + (p.mag + 3) * slack * .03; if (q < d) { d = q; best = p; } } return best; }
  draw(sim, dpr) {
    const { c, app } = this, w = c.clientWidth, h = c.clientHeight; if (!w) return; if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); this.strip = null; }
    const g = c.getContext('2d'), top = 24, bh = h - top - 2; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    if (!this.strip) { this.strip = g.createLinearGradient(0, 0, w, 0); for (let i = 0; i <= 96; i++) { const t = this.from + i / 96 * 864e5; this.strip.addColorStop(i / 96, shade(altitude(observer(app.place.lat, app.place.lon, t), sunDirection(t)) / DEG)); } }
    g.fillStyle = this.strip; g.beginPath(); g.roundRect(0, top, w, bh, 9); g.fill(); g.save(); g.clip();
    const X = t => (t - this.from) / 864e5 * w;
    for (const p of this.passes) { const a = X(p.start), b = Math.max(X(p.end), a + 1.5), m = (a + b) / 2, hh = bh * (.25 + .68 * p.peakAlt / (Math.PI / 2)), s = clamp((5 - p.mag) / 6, .16, 1), on = p === this.hover || app.sel === p.i; g.strokeStyle = on ? '#fff' : `rgba(255,255,255,${(.25 + s * .75).toFixed(2)})`; g.lineWidth = on ? 3 : .8 + s * 1.7; if (p.train) g.setLineDash([1.5, 2]); g.beginPath(); g.moveTo(a, top + bh); g.quadraticCurveTo(m, top + bh - hh * 2, b, top + bh); g.stroke(); g.setLineDash([]); }
    g.restore();
    g.font = '500 14px Jost,sans-serif'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g.shadowColor = '#05070d'; g.shadowBlur = 6;
    const x = clamp(X(sim), 1, w - 1), label = app.clock(sim), lw = g.measureText(label).width, lx = clamp(x - lw / 2, 0, w - lw);
    for (const [f, t] of [[.25, app.clock(this.from + 216e5, true)], [.5, 'midnight'], [.75, app.clock(this.from + 648e5, true)]]) { const tw = g.measureText(t).width, tx = f * w - tw / 2; if (Math.abs(tx + tw / 2 - x) > (tw + lw) / 2 + 12) { g.globalAlpha = .72; g.fillText(t, tx, 15); g.globalAlpha = 1; } }
    g.font = '600 15px Jost,sans-serif'; g.fillText(label, lx, 15); g.shadowBlur = 0;
    g.fillRect(x - 1.25, top - 3, 2.5, bh + 6); g.beginPath(); g.arc(x, top + bh / 2, 8, 0, 7); g.fill();
    if (this.hover) { const p = this.hover, t = `${app.clock(p.start)}  ${app.label(p)}`; g.font = '500 15px Jost,sans-serif'; const tw = g.measureText(t).width + 20, tx = clamp(X(p.start) - tw / 2, 0, w - tw); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(tx, 0, tw, 23, 11); g.fill(); g.fillStyle = '#0b1020'; g.fillText(t, tx + 10, 16.5); }
    this.el.setAttribute('aria-valuetext', label);
  }
}
