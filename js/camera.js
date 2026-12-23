// One camera from your feet to the far side of the Moon's neighbourhood. lift 0 is the ground, 1 is 60,000 km up.
import { observer, add, scale, cross, clamp, smooth, mix, DEG } from './frames.js';
const LOW = Math.log(.4), HIGH = Math.log(60000);
export const heightAt = u => u <= 0 ? 0 : Math.exp(mix(LOW, HIGH, u)) - .4 * (1 - u);
export const liftAt = h => h <= .01 ? 0 : clamp((Math.log(h + .4) - LOW) / (HIGH - LOW), 0, 1);

export class Camera {
  constructor() { this.lat = 12.97; this.lon = 77.56; this.homeLat = this.lat; this.homeLon = this.lon; this.az = 250 * DEG; this.alt = 36 * DEG; this.zoom = 1; this.lift = 0; this.spaceZoom = 1; }
  home(lat, lon) { this.homeLat = this.lat = lat; this.homeLon = this.lon = lon; }
  compute(ms, aspect) {
    const h = heightAt(this.lift), o = observer(this.lat, this.lon, ms), fall = smooth(0, 1, clamp((Math.log(h + 1)) / Math.log(1800), 0, 1));
    const pitch = mix(this.alt, -Math.PI / 2, fall), az = this.az * (1 - fall) + (this.az > Math.PI ? 2 * Math.PI : 0) * fall;
    const flat = add(scale(o.north, Math.cos(az)), scale(o.east, Math.sin(az))), fwd = add(scale(flat, Math.cos(pitch)), scale(o.up, Math.sin(pitch))), up = add(scale(flat, -Math.sin(pitch)), scale(o.up, Math.cos(pitch)));
    const tall = aspect < 1, ground = (tall ? .84 : 1.12) * this.zoom, space = (tall ? 1.72 * Math.max(aspect, .5) * 1.12 : 1.9) * this.spaceZoom, k = 1 - fall;
    return { pos: add(o.pos, scale(o.up, h + .002)), fwd, up, right: cross(fwd, up), k, f: mix(ground, space, fall), h, fall, o };
  }
}
