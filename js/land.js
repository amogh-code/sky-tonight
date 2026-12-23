/*
  The horizon all around you, drawn once into a long strip: bearing across, height up (-3 to 15 degrees).
  Red = distance, green = lit windows, blue = warning lamps, alpha = solid.
  Four places: big city, suburb, village, wild.
*/
const W = 4096, H = 512, DEG = H / 18, base = H - 3 * DEG, y = d => base - d * DEG, x = az => az / 360 * W;

export function drawLand(kind, seed = 7) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  let s = seed * 9301 + kind * 49297; const R = (a = 1, b) => { s = (s * 1103515245 + 12345) & 0x7fffffff; const v = s / 0x7fffffff; return b === undefined ? v * a : a + v * (b - a); };
  const far = d => `rgb(${Math.round(d * 255)},0,0)`;
  const wrap = (cx, r, fn) => { for (const o of [-W, 0, W]) if (cx + o + r > 0 && cx + o - r < W) { g.save(); g.translate(o, 0); fn(); g.restore(); } };
  const hills = (h, rough, d) => { const ph = [R(6.3), R(6.3), R(6.3), R(6.3)]; g.fillStyle = far(d); g.beginPath(); g.moveTo(0, H); for (let i = 0; i <= W; i += 8) { const a = i / W * 6.2832; g.lineTo(i, y(h * (.55 + .28 * Math.sin(a * 3 + ph[0]) + .2 * Math.sin(a * 7 + ph[1]) + rough * .1 * Math.sin(a * 23 + ph[2]) + rough * .05 * Math.sin(a * 61 + ph[3])))); } g.lineTo(W, H); g.fill(); };
  const windows = (l, t, w, h, p, sz) => { for (let yy = t + sz * 1.6; yy < base - sz; yy += sz * 2.5) for (let xx = l + sz; xx < l + w - sz * 1.5; xx += sz * 2.1) if (R() < p) { g.fillStyle = `rgb(40,${Math.round(R(110, 255))},0)`; g.fillRect(xx, yy, sz, sz * 1.25); } };
  const block = (az, w, h, d, p) => { const l = x(az), ww = w * W / 360, top = y(h); wrap(l + ww / 2, ww, () => { g.fillStyle = far(d); g.fillRect(l, top, ww, H - top); const k = R();
    if (k < .3) g.fillRect(l + ww * .15, top - DEG * .35, ww * .3, DEG * .4); else if (k < .5) { g.fillRect(l + ww * .5, top - DEG * R(.5, 1.3), 2, DEG * 1.4); }
    if (k > .72) { const tx = l + ww * R(.15, .6), tw = DEG * .5; g.fillRect(tx + 2, top - DEG * .22, 2, DEG * .3); g.fillRect(tx + tw - 4, top - DEG * .22, 2, DEG * .3); g.beginPath(); g.roundRect(tx, top - DEG * .72, tw, DEG * .52, 4); g.fill(); } // rooftop water tank
    windows(l, top, ww, h, p, Math.max(2.4, 4.2 - d * 3)); }); };
  const tree = (az, h, d) => { const cx = x(az), b = y(-.6), hh = h * DEG, cw = hh * R(.55, .85); wrap(cx, cw, () => { g.fillStyle = far(d); g.fillRect(cx - hh * .035, b - hh * .6, hh * .07, hh * .7); for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(cx + R(-.5, .5) * cw, b - hh * R(.5, .88), cw * R(.2, .36), hh * R(.12, .22), 0, 0, 7); g.fill(); } }); };
  const palm = (az, h, d) => { const cx = x(az), b = y(-.6), hh = h * DEG, lean = R(-.16, .16) * hh, tx = cx + lean, ty = b - hh; wrap(cx, hh, () => { g.strokeStyle = far(d); g.lineCap = 'round'; g.lineWidth = Math.max(2.5, hh * .035); g.beginPath(); g.moveTo(cx, b); g.quadraticCurveTo(cx + lean * .2, b - hh * .6, tx, ty); g.stroke();
    for (let i = 0; i < 11; i++) { const a = -Math.PI * (.02 + i / 10 * .96) + R(-.1, .1), L = hh * R(.3, .4), ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * .55 + L * .32; g.lineWidth = Math.max(1.6, hh * .022); g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * L * .6, ty + Math.sin(a) * L * .8, ex, ey); g.stroke(); g.lineWidth = 1.3; for (let q = .3; q < 1; q += .14) { const px = tx + (ex - tx) * q, py = ty + (ey - ty) * q + Math.sin(a) * L * .26 * (1 - q); g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * 4, py + L * .15); g.stroke(); } } }); };
  const mast = (az, h) => { const cx = x(az), t = y(h); wrap(cx, 20, () => { g.fillStyle = far(.55); g.beginPath(); g.moveTo(cx - 7, base + 10); g.lineTo(cx - 1, t); g.lineTo(cx + 1, t); g.lineTo(cx + 7, base + 10); g.fill(); g.fillStyle = 'rgb(20,0,255)'; for (const q of [0, .45]) { g.beginPath(); g.arc(cx, t + (base - t) * q, 2.4, 0, 7); g.fill(); } }); };
  const house = (az, w, h, d) => { const l = x(az), ww = w * W / 360, t = y(h); wrap(l + ww / 2, ww, () => { g.fillStyle = far(d); g.fillRect(l, t, ww, H); g.beginPath(); g.moveTo(l - ww * .12, t); g.lineTo(l + ww * .5, t - ww * .36); g.lineTo(l + ww * 1.12, t); g.fill(); if (R() < .6) { g.fillStyle = `rgb(30,${Math.round(R(150, 255))},0)`; g.fillRect(l + ww * R(.2, .6), t + ww * .14, ww * .16, ww * .17); } }); };
  const wires = (h) => { g.strokeStyle = far(.25); for (let a = 0; a < 360; a += 24) { const l = x(a), r = x(a + 24); g.lineWidth = 3; g.beginPath(); g.moveTo(l, y(-1)); g.lineTo(l, y(h + .4)); g.moveTo(l - 12, y(h)); g.lineTo(l + 12, y(h)); g.stroke(); g.lineWidth = 1.2; for (const o of [-10, 10]) { g.beginPath(); g.moveTo(l + o, y(h)); g.quadraticCurveTo((l + r) / 2 + o, y(h - .9), r + o, y(h)); g.stroke(); } } };
  // Someone lying back, looking up: you.
  const you = (az) => { const cx = x(az), b = y(-.9), u = DEG * .95; g.fillStyle = far(.05); g.strokeStyle = far(.05); g.lineCap = 'round'; g.lineWidth = u * .2; g.beginPath(); g.arc(cx, b - u * 1.62, u * .17, 0, 7); g.fill(); g.beginPath(); g.moveTo(cx, b - u * 1.4); g.lineTo(cx, b - u * .8); g.stroke(); g.lineWidth = u * .13; for (const o of [-.14, .16]) { g.beginPath(); g.moveTo(cx, b - u * .8); g.lineTo(cx + o * u, b); g.stroke(); } g.lineWidth = u * .1; g.beginPath(); g.moveTo(cx, b - u * 1.32); g.lineTo(cx + u * .3, b - u * 1.5); g.lineTo(cx + u * .52, b - u * 1.86); g.moveTo(cx, b - u * 1.3); g.lineTo(cx - u * .2, b - u * .95); g.stroke(); };

  if (kind === 0) { hills(1.4, .4, .9); for (let i = 0; i < 150; i++) block(R(360), R(1.4, 3.4), R(1.8, 6.4) * (R() < .1 ? 1.5 : 1), .8, .3); for (let i = 0; i < 6; i++) mast(R(360), R(7, 11)); for (let i = 0; i < 80; i++) block(R(360), R(2.4, 5.6), R(.8, 4.2), .45, .34); for (let i = 0; i < 20; i++) palm(R(360), R(2.6, 5), .25); for (let i = 0; i < 34; i++) tree(R(360), R(1.6, 3), .2); }
  if (kind === 1) { hills(1.8, .5, .85); for (let i = 0; i < 50; i++) block(R(360), R(1.8, 4), R(1.2, 3.6), .6, .24); for (let i = 0; i < 40; i++) house(R(360), R(2.5, 4.2), R(.7, 1.6), .4); for (let i = 0; i < 26; i++) palm(R(360), R(3, 6), .25); for (let i = 0; i < 60; i++) tree(R(360), R(1.8, 3.8), .2); mast(R(360), 7); wires(3); }
  if (kind === 2) { hills(2.8, .5, .9); hills(1.7, .8, .7); for (let i = 0; i < 12; i++) house(R(360), R(2.6, 4), R(.5, 1.1), .4); for (let i = 0; i < 44; i++) palm(R(360), R(3, 7.4), .25); for (let i = 0; i < 70; i++) tree(R(360), R(1.4, 3.8), .2); }
  if (kind === 3) { hills(6, .5, 1); hills(4, .9, .8); hills(2.2, 1.4, .5); for (let i = 0; i < 90; i++) tree(R(360), R(1, 2.8), .2); }
  g.fillStyle = far(.05); g.fillRect(0, y(-1), W, H); for (const a of [38, 158, 268]) you(a);
  return c;
}
