/*
  How bright a satellite looks.
  Every object has a standard magnitude: its brightness 1000 km away when half lit.
  Constellation values are measured averages from Mallama and Cole (see README).
  Older objects use Mike McCants's list. The rest are guessed from radar size.
*/
const EARTH_MU = 398600.4418;

export function heightFromMotion(revsPerDay, ecc = 0) {
  const n = revsPerDay * 2 * Math.PI / 86400;
  return Math.cbrt(EARTH_MU / (n * n)) * (1 - ecc) - 6378.137;
}

/** Standard magnitude for the big constellations, or null. */
export function fleetMagnitude(name, height, inclination) {
  const n = name.toUpperCase(); let m;
  if (n.startsWith('STARLINK')) {
    if (inclination < 32) return 6.42;                                   // V3
    const id = +(n.match(/STARLINK-(\d+)/) || [])[1];
    if (/DTC/.test(n) || (id >= 11000 && id < 12000)) return 6.47;      // Direct to Cell
    if (id < 3000) return 5.89;                                          // V1.0
    if (id < 7000) return 6.34;                                          // V1.5
    return height < 357 ? 4.58 : 7.15;                                   // V2 Mini, brighter while climbing
  }
  if (n.startsWith('ONEWEB')) return 7.05;
  if (n.startsWith('QIANFAN')) return 5.24;
  if (/^(HULIANWANG|GUOWANG)/.test(n)) return 4.21;
  if (/^(KUIPER|LEO-|AMAZON)/.test(n)) return 6.6;
  if ((m = n.match(/^(?:SPACEMOBILE|BLUEBIRD)-?0*(\d+)/))) return +m[1] <= 5 ? 3.77 : 4.32;
  return null;
}

/** A matt sphere of this area (square metres), seen half lit from 1000 km, reflecting a fifth of the light. */
export const sizeMagnitude = area => 7.93 - 2.5 * Math.log10(Math.max(area, .005));

/**
 * Apparent magnitude.
 * @param std standard magnitude  @param range km  @param phase angle Sun-satellite-you in radians  @param alt height above the horizon in radians
 * @param flat true for flat fleets, whose averages already include the usual angles
 */
export function magnitude(std, range, phase, alt, flat = false) {
  const lit = Math.max(.02, Math.sin(phase) + (Math.PI - phase) * Math.cos(phase));
  const air = 1 / (Math.sin(Math.max(alt, .02)) + .15 * Math.pow(Math.max(alt, .02) * 57.3 + 3.885, -1.253));
  return std + 5 * Math.log10(range / 1000) - (flat ? 0 : 2.5 * Math.log10(lit)) + .22 * (air - 1);
}

/** Faintest thing a normal eye can see overhead. sunAlt in degrees, dark 0 (big city) to 3 (wild). */
export const DARK = [3.4, 4.6, 5.6, 6.4];
export function eyeLimit(sunAlt, dark) {
  const best = DARK[dark];
  if (sunAlt >= 0) return -4.5;
  // Twilight: about -3 at sunset, 1 at 6 degrees down, 4.3 at 12, full dark near 16.
  const t = -sunAlt, tw = t < 6 ? -3 + t * .67 : t < 12 ? 1 + (t - 6) * .55 : 4.3 + (t - 12) * .55;
  return Math.min(best, tw);
}
