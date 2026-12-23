// Time, vectors and the few pieces of astronomy everything else needs. Distances in km, angles in radians.
export const RE = 6378.137, F = 1 / 298.257223563, DEG = Math.PI / 180, TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const norm = a => scale(a, 1 / (len(a) || 1));

export const julian = ms => ms / 864e5 + 2440587.5;

/** Earth's turn since the reference direction (Greenwich sidereal time). */
export function sidereal(ms) {
  const T = (julian(ms) - 2451545) / 36525;
  const s = -6.2e-6 * T ** 3 + .093104 * T * T + (876600 * 3600 + 8640184.812866) * T + 67310.54841;
  return ((s * DEG / 240) % TAU + TAU) % TAU;
}

/** Direction to the Sun, good to about a hundredth of a degree. */
export function sunDirection(ms) {
  const T = (julian(ms) - 2451545) / 36525;
  const M = (357.52911 + 35999.05029 * T) * DEG, L = 280.46646 + 36000.76983 * T;
  const C = (1.914602 - .004817 * T) * Math.sin(M) + .019993 * Math.sin(2 * M) + .000289 * Math.sin(3 * M);
  const l = (L + C - .00569) * DEG, e = (23.439291 - .0130042 * T) * DEG;
  return [Math.cos(l), Math.cos(e) * Math.sin(l), Math.sin(e) * Math.sin(l)];
}
export const SUN_KM = 149597870.7;

/** Where a place is at a moment, in the same non-turning frame as the satellites, with its up, north and east. */
export function observer(lat, lon, ms, height = 0) {
  const p = lat * DEG, a = lon * DEG + sidereal(ms), sp = Math.sin(p), cp = Math.cos(p), sa = Math.sin(a), ca = Math.cos(a);
  const N = RE / Math.sqrt(1 - F * (2 - F) * sp * sp), h = height;
  return {
    pos: [(N + h) * cp * ca, (N + h) * cp * sa, (N * (1 - F) ** 2 + h) * sp],
    up: [cp * ca, cp * sa, sp], north: [-sp * ca, -sp * sa, cp], east: [-sa, ca, 0],
  };
}

/** Height above the horizon, compass bearing and distance of a point seen from an observer. */
export function look(o, r) {
  const d = sub(r, o.pos), range = len(d);
  const u = dot(d, o.up) / range, n = dot(d, o.north), e = dot(d, o.east);
  return { alt: Math.asin(clamp(u, -1, 1)), az: (Math.atan2(e, n) + TAU) % TAU, range };
}
export const altitude = (o, dir) => Math.asin(clamp(dot(dir, o.up), -1, 1));
export const bearing = (o, dir) => (Math.atan2(dot(dir, o.east), dot(dir, o.north)) + TAU) % TAU;
export const direction = (o, alt, az) => add(scale(o.up, Math.sin(alt)), add(scale(o.north, Math.cos(alt) * Math.cos(az)), scale(o.east, Math.cos(alt) * Math.sin(az))));

/** How much of the Sun a point in space can see: 1 in sunlight, 0 inside Earth's shadow. */
export function sunlight(r, sun) {
  const along = dot(r, sun); if (along >= 0) return 1;
  const off = Math.sqrt(Math.max(0, dot(r, r) - along * along)), d = -along;
  const dark = RE - d * .004622, dim = RE + d * .004699;
  return clamp((off - dark) / (dim - dark), 0, 1);
}

/** Smooth path between two known positions and speeds (km, km/s) h seconds apart. */
export function hermite(A, B, i, s, h) {
  const s2 = s * s, s3 = s2 * s, a = 2 * s3 - 3 * s2 + 1, b = (s3 - 2 * s2 + s) * h, c = 3 * s2 - 2 * s3, d = (s3 - s2) * h;
  return [a * A[i] + b * A[i + 3] + c * B[i] + d * B[i + 3], a * A[i + 1] + b * A[i + 4] + c * B[i + 1] + d * B[i + 4], a * A[i + 2] + b * A[i + 5] + c * B[i + 2] + d * B[i + 5]];
}

/** Turns star-chart directions of the year 2000 into today's: Earth's axis has wobbled about a third of a degree since. */
export function precession(ms) {
  const T = (julian(ms) - 2451545) / 36525, s = DEG / 3600;
  const z1 = 2306.2181 * T * s, z2 = (2306.2181 * T + 1.09468 * T * T) * s, th = (2004.3109 * T - .42665 * T * T) * s;
  const cz = Math.cos(z1), sz = Math.sin(z1), cZ = Math.cos(z2), sZ = Math.sin(z2), ct = Math.cos(th), st = Math.sin(th);
  return [cz * ct * cZ - sz * sZ, cz * ct * sZ + sz * cZ, cz * st, -sz * ct * cZ - cz * sZ, -sz * ct * sZ + cz * cZ, -sz * st, -st * cZ, -st * sZ, ct]; // column major
}
export const rotate = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
export const fromRaDec = (ra, dec) => [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
