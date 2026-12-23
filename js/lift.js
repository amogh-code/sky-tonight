// The lift: drag yourself from the ground to 60,000 km. The bars are the real crowd at each height.
import { heightAt, liftAt } from './camera.js';
import { clamp } from './frames.js';
import { heightFromMotion } from './brightness.js';
const STOPS = [[35786, 'TV'], [20200, 'GPS'], [420, 'Stations'], [0, 'You']];
export class Lift {
  constructor(el, app, col) {
    this.el = el; this.app = app; this.c = el.querySelector('canvas'); this.bins = new Float32Array(90);
    for (let i = 0; i < col.num.length; i++) { const b = Math.round(liftAt(heightFromMotion(col.motion[i] / 1e8)) * 89); this.bins[clamp(b, 0, 89)]++; }
    this.top = Math.max(...this.bins);
    let down = false; const go = e => { const r = this.c.getBoundingClientRect(); let u = clamp(1 - (e.clientY - r.top - 12) / (r.height - 24), 0, 1); if (u < .05) u = 0; app.liftTo(u); };
    el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); down = true; go(e); }); el.addEventListener('pointermove', e => down && go(e)); el.addEventListener('pointerup', () => { down = false; }); el.addEventListener('pointercancel', () => { down = false; });
    el.addEventListener('keydown', e => { const k = { ArrowUp: .04, ArrowDown: -.04, Home: -1, End: 1 }[e.key]; if (k) { e.preventDefault(); app.liftTo(clamp(app.liftGoal + k, 0, 1)); } });
  }
  draw(u, dpr) {
    const { c } = this, w = c.clientWidth, h = c.clientHeight; if (!w) return; if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d'), Y = v => 12 + (1 - v) * (h - 24), x = w - 14; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.shadowColor = '#05070d'; g.shadowBlur = 5;
    g.fillStyle = 'rgba(255,255,255,.62)'; for (let i = 0; i < 90; i++) { const n = this.bins[i]; if (!n) continue; const L = Math.pow(n / this.top, .42) * (w - 34); g.fillRect(x - 6 - L, Y(i / 89) - (h - 24) / 180 + .4, L, Math.max(1.2, (h - 24) / 90 - .9)); }
    g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x - 1, 12, 2, h - 24);
    g.font = '500 14px Jost,sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.shadowBlur = 8;
    const uy = Y(u), km = heightAt(u), lab = km < 1 ? '' : (km < 100 ? Math.round(km) : Math.round(km / 10) * 10).toLocaleString('en-IN') + ' km';
    for (const [k, t] of STOPS) { const y = Y(liftAt(k)) - (k === 420 ? 24 : 0); if (Math.abs(y - uy) < 17 && lab || k === 20200 && Y(liftAt(35786)) + 16 > y) continue; g.fillStyle = '#fff'; g.globalAlpha = .9; g.fillText(t, x - 14, y); g.globalAlpha = 1; }
    if (lab) { g.font = '600 15px Jost,sans-serif'; const tw = g.measureText(lab).width; g.shadowBlur = 0; g.fillStyle = '#0b1020'; g.beginPath(); g.roundRect(x - 24 - tw, uy - 11, tw + 12, 22, 11); g.fill(); g.fillStyle = '#fff'; g.fillText(lab, x - 18, uy + 1); }
    g.shadowBlur = 8; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, uy, 9, 0, 7); g.fill();
    this.el.setAttribute('aria-valuenow', Math.round(km)); this.el.setAttribute('aria-valuetext', km < 1 ? 'On the ground' : `${Math.round(km)} kilometres up`);
  }
}
