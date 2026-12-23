// Talks to the orbit worker and keeps the snapshots the screen glides between.
export class Engine {
  constructor(cat) {
    this.cat = cat; this.n = cat.n; this.wait = new Map(); this.id = 0; this.snaps = new Map(); this.pair = null; this.busy = 0;
    this.main = this.start(); this.side = this.start();
  }
  start() {
    const w = new Worker(new URL('./orbits.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data: m }) => { const p = this.wait.get(m.id); if (!p) return; this.wait.delete(m.id); m.error ? p.no(new Error(m.error)) : p.yes(m.result); };
    w.postMessage({ type: 'load', col: this.cat.col }); return w;
  }
  ask(w, m) { return new Promise((yes, no) => { m.id = ++this.id; this.wait.set(m.id, { yes, no }); w.postMessage(m); }); }
  track(i, t0, t1, n) { return this.ask(this.side, { type: 'track', i, t0, t1, n }); }
  passes(q) { return this.ask(this.side, { type: 'passes', ...q }); }
  match(q) { return this.ask(this.side, { type: 'match', ...q }); }

  /** Makes sure there is a pair of snapshots around this moment. Returns {a, b, t0, span, s} or null while the first one loads. */
  at(ms, speed, upload) {
    const span = Math.abs(speed) > 30 ? 240 : 60, step = span * 1000, t0 = Math.floor(ms / step) * step, dir = speed < 0 ? -1 : 1;
    const has = t => this.snaps.has(t);
    if (has(t0) && has(t0 + step) && (!this.pair || this.pair.t0 !== t0 || this.pair.span !== span)) {
      const a = this.snaps.get(t0), b = this.snaps.get(t0 + step); this.pair = { a, b, t0, span, fresh: true };
    }
    const want = [t0, t0 + step, t0 + step + dir * step, t0 + dir * step * 2].filter(t => !has(t));
    if (want.length && this.busy < 1) {
      const t = want[0]; this.busy++;
      this.ask(this.main, { type: 'snapshot', t }).then(arr => {
        this.snaps.set(t, { arr, buf: upload(arr) });
        if (this.snaps.size > 9) { // drop the one farthest from now
          let far = null, d = -1; for (const k of this.snaps.keys()) { const e = Math.abs(k - this.last); if (e > d && !(this.pair && (k === this.pair.t0 || k === this.pair.t0 + this.pair.span * 1000))) { d = e; far = k; } }
          if (far !== null) { this.drop?.(this.snaps.get(far).buf); this.snaps.delete(far); }
        }
      }).finally(() => this.busy--);
    }
    this.last = ms; if (!this.pair) return null;
    const p = this.pair, s = (ms - p.t0) / (p.span * 1000); return { ...p, s: Math.max(-.6, Math.min(1.6, s)) };
  }
}
