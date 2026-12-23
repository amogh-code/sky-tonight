// SGP4 for the whole catalogue. Runs inside a worker, and in Node for the tests.
import { json2satrec, sgp4 } from '../vendor/sgp4.js';

export class Orbits {
  constructor(col) { this.col = col; this.recs = new Array(col.num.length); }
  rec(i) {
    let r = this.recs[i]; if (r) return r;
    const c = this.col, whole = Math.floor(c.epoch[i]), rest = Math.round((c.epoch[i] - whole) * 1000);
    r = json2satrec({
      NORAD_CAT_ID: c.num[i], EPOCH: new Date(whole).toISOString().slice(0, 23) + String(rest).padStart(3, '0'),
      MEAN_MOTION: c.motion[i] / 1e8, ECCENTRICITY: c.ecc[i] / 1e8, INCLINATION: c.inc[i] / 1e4, RA_OF_ASC_NODE: c.node[i] / 1e4,
      ARG_OF_PERICENTER: c.peri[i] / 1e4, MEAN_ANOMALY: c.mean[i] / 1e4, BSTAR: c.bstar[i], MEAN_MOTION_DOT: 0, MEAN_MOTION_DDOT: 0,
    });
    return this.recs[i] = r;
  }
  /** Position and speed at a moment, or null when the orbit has decayed. */
  at(i, ms) {
    const r = this.rec(i); if (r.error === 1 || r.dead) return null;
    const s = sgp4(r, (ms - this.col.epoch[i]) / 6e4);
    if (!s || !s.position || !(s.position.x === s.position.x)) return null;
    const p = s.position, d = p.x * p.x + p.y * p.y + p.z * p.z;
    return d < 6400 * 6400 || d > 5e11 ? null : s;
  }
  /** Six numbers for every object: x y z (km) and vx vy vz (km/s). Zeros mean gone. */
  snapshot(ms, out = new Float32Array(this.col.num.length * 6)) {
    for (let i = 0, j = 0; i < this.recs.length; i++, j += 6) {
      const s = this.at(i, ms);
      if (!s) { out.fill(0, j, j + 6); continue; }
      const p = s.position, v = s.velocity;
      out[j] = p.x; out[j + 1] = p.y; out[j + 2] = p.z; out[j + 3] = v.x; out[j + 4] = v.y; out[j + 5] = v.z;
    }
    return out;
  }
  track(i, t0, t1, n) {
    const out = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { const s = this.at(i, t0 + (t1 - t0) * k / (n - 1)); if (s) out.set([s.position.x, s.position.y, s.position.z], k * 3); }
    return out;
  }
}
