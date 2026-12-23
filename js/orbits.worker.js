import { Orbits } from './orbits.js';
import { findPasses, matchStreak } from './passes.js';
let orbits;
self.onmessage = ({ data: m }) => {
  if (m.type === 'load') { orbits = new Orbits(m.col); self.postMessage({ type: 'ready' }); return; }
  try {
    if (m.type === 'snapshot') { const s = orbits.snapshot(m.t); self.postMessage({ id: m.id, result: s }, [s.buffer]); }
    if (m.type === 'track') { const s = orbits.track(m.i, m.t0, m.t1, m.n); self.postMessage({ id: m.id, result: s }, [s.buffer]); }
    if (m.type === 'passes') self.postMessage({ id: m.id, result: findPasses(orbits, m) });
    if (m.type === 'match') self.postMessage({ id: m.id, result: matchStreak(orbits, m) });
  } catch (e) { self.postMessage({ id: m.id, error: String(e && e.stack || e) }); }
};
