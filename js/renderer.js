// Draws one frame of the sky, from the ground or from space.
import * as S from './shaders.js';
import { KINDS } from './kinds.js';
import { dot, norm, scale, len, clamp, smooth } from './frames.js';

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const COLORS = new Float32Array(KINDS.flatMap(k => hex(k.color)));

export class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: /[?&]shot/.test(location.search) });
    if (!gl) throw new Error('webgl2');
    this.canvas = canvas; this.half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    gl.getExtension('OES_texture_float_linear');
    const P = (v, f) => this.program(v, f);
    this.p = { trans: P(S.FULL, S.TRANSMIT), multi: P(S.FULL, S.MULTI), sky: P(S.FULL, S.SKY), back: P(S.FULL, S.BACK), stars: P(S.STARS_V, S.DOT_F), sat: P(S.SAT_V, S.DOT_F), trail: P(S.TRAIL_V, S.FLAT_F), line: P(S.LINE_V, S.LINE_F), point: P(S.POINT_V, S.DOT_F), cone: P(S.CONE_V, S.CONE_F) };
    this.none = gl.createVertexArray();
    this.trans = this.target(256, 64); this.multi = this.target(32, 32); this.skyT = null;
    this.full(this.p.trans, this.trans, {}); this.full(this.p.multi, this.multi, { uT: this.trans.tex });
    this.dayT = this.solid([20, 50, 90]); this.nightT = this.solid([0, 0, 0]); this.milkyT = this.solid([0, 0, 0]); this.landT = this.solid([0, 0, 0, 0]);
    this.satN = 0; this.nearN = 0; this.lineBuf = gl.createBuffer(); this.pointBuf = gl.createBuffer();
    this.lineVAO = this.vao(() => { for (const [i, n, o] of [[0, 3, 0], [1, 3, 12], [2, 2, 24]]) this.attr(this.lineBuf, i, n, 32, o, 1); });
    this.pointVAO = this.vao(() => { for (const [i, n, o] of [[0, 3, 0], [1, 4, 12], [2, 1, 28]]) this.attr(this.pointBuf, i, n, 32, o, 0); });
  }
  program(v, f) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h) + '\n' + s.slice(0, 200)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = { at: gl.getUniformLocation(p, a.name), type: a.type, size: a.size }; }
    return { p, u };
  }
  use(P, vals) {
    const gl = this.gl; gl.useProgram(P.p); let unit = 0;
    for (const k in P.u) {
      const { at, type, size } = P.u[k], v = vals[k] ?? this.frame?.[k]; if (v === undefined) continue;
      switch (type) {
        case gl.FLOAT: gl.uniform1f(at, v); break; case gl.INT: gl.uniform1i(at, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(at, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(at, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(at, v); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(at, false, v); break;
        case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(at, unit++); break;
      }
    }
  }
  target(w, h) {
    const gl = this.gl, tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    if (this.half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fb, w, h };
  }
  full(P, to, vals) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null); gl.viewport(0, 0, to ? to.w : this.canvas.width, to ? to.h : this.canvas.height); gl.disable(gl.BLEND); gl.bindVertexArray(this.none); this.use(P, vals); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  solid(c) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([...c, 255].slice(0, 4))); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); return t; }
  image(src, { mips = true } = {}) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (mips) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 4); } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return t;
  }
  async load(url) { const r = await fetch(url); if (!r.ok) throw new Error(url); return createImageBitmap(await r.blob()); }
  setLand(canvas) { this.gl.deleteTexture(this.landT); this.landT = this.image(canvas, { mips: false }); }
  attr(buf, i, n, stride, off, div, type) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type || gl.FLOAT, !!type, stride, off); gl.vertexAttribDivisor(i, div); }
  vao(fn) { const gl = this.gl, v = gl.createVertexArray(); gl.bindVertexArray(v); fn(); gl.bindVertexArray(null); return v; }
  setStars(buf) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW); this.starN = buf.byteLength / 6;
    this.starVAO = this.vao(() => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 1, gl.UNSIGNED_SHORT, true, 6, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, true, 6, 4); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.SHORT, true, 6, 2); }); }
  /** Two snapshots of every satellite, a and b, and what each one is. */
  setInfo(info) { const gl = this.gl; this.infoBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.infoBuf); gl.bufferData(gl.ARRAY_BUFFER, info, gl.DYNAMIC_DRAW); this.satN = info.length / 4; }
  snap(arr) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); return b; }
  setSnaps(a, b) {
    const gl = this.gl; if (this.satVAO) gl.deleteVertexArray(this.satVAO);
    this.satVAO = this.vao(() => { this.attr(a, 0, 3, 24, 0, 0); this.attr(a, 1, 3, 24, 12, 0); this.attr(b, 2, 3, 24, 0, 0); this.attr(b, 3, 3, 24, 12, 0); this.attr(this.infoBuf, 4, 4, 16, 0, 0); });
  }
  /** The few hundred overhead now, 16 numbers each, for the light trails. */
  setNear(arr, n) {
    const gl = this.gl; if (!this.nearBuf) { this.nearBuf = gl.createBuffer(); this.nearVAO = this.vao(() => { for (const [i, k, o] of [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 3, 36], [4, 4, 48]]) this.attr(this.nearBuf, i, k, 64, o, 1); }); }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.nearBuf); gl.bufferData(gl.ARRAY_BUFFER, arr.subarray(0, n * 16), gl.DYNAMIC_DRAW); this.nearN = n;
  }
  /** pts: flat xyz list. opt: color, alpha, width, far, dash, fade [from, to], hide (alpha behind Earth), pairs. */
  line(pts, opt = {}) {
    const n = pts.length / 3, seg = opt.pairs ? n / 2 : n - 1; if (seg < 1) return; const a = new Float32Array(seg * 8);
    for (let i = 0; i < seg; i++) { const p = opt.pairs ? i * 2 : i, o = i * 8; for (let k = 0; k < 6; k++) a[o + k] = pts[p * 3 + k]; a[o + 6] = i / seg; a[o + 7] = (i + 1) / seg; }
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STREAM_DRAW); gl.bindVertexArray(this.lineVAO); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    const c = Array.isArray(opt.color) ? opt.color : hex(opt.color || '#ffffff');
    this.use(this.p.line, { uColor: [...c, opt.alpha ?? 1], uFar: opt.far ? 1 : 0, uW: (opt.width || 1.2) * this.frame.uPx, uHide: opt.hide ?? 0, uDash: opt.dash || 0, uFade: opt.fade || [1, 1] }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, seg);
  }
  /** list of [x, y, z, r, g, b, a, size]. */
  points(arr) { const gl = this.gl, a = arr instanceof Float32Array ? arr : new Float32Array(arr); if (!a.length) return; gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuf); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STREAM_DRAW); gl.bindVertexArray(this.pointVAO); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.use(this.p.point, {}); gl.drawArrays(gl.POINTS, 0, a.length / 8); }

  begin(v) {
    const gl = this.gl, { cam, W, H, dpr } = v; this.view = v;
    const inSpace = smooth(40, 400, cam.h), detail = inSpace > .02 ? (v.lean ? .5 : 1) : .25, sw = Math.max(64, Math.round(W * detail)), sh = Math.max(64, Math.round(H * detail));
    if (!this.skyT || this.skyT.w !== sw || this.skyT.h !== sh) { if (this.skyT) { gl.deleteTexture(this.skyT.tex); gl.deleteFramebuffer(this.skyT.fb); } this.skyT = this.target(sw, sh); }
    const e = scale(norm(cam.pos), 6371 + Math.max(cam.h, .002));
    this.frame = { uRight: cam.right, uUp: cam.up, uFwd: cam.fwd, uK: cam.k, uFocal: cam.f, uShift: v.shift || 0, uAspect: W / H, uCam: e, uCamKm: cam.pos, uRe: Math.min(len(cam.pos) - .001, 6371), uSun: v.sun, uMoon: v.moon, uZenith: v.zenith, uNorth: v.north, uEast: v.east, uStars: v.stars, uTurn: v.turn, uTime: v.time, uPx: dpr, uView: [W / 2, H / 2],
      uGround: 1 - smooth(.3, 14, cam.h), uDayness: v.dayness, uGlow: v.glow, uMilk: v.milk, uSunSize: v.sunSize, uExpose: v.expose, uEarthLight: v.earthLight, uLimit: v.limit, uColors: COLORS, uMask: v.mask, uGhost: v.ghost, uEyeOnly: v.eyeOnly ? 1 : 0, uS: v.s, uH: v.span, uSpace: cam.h > 60 ? 1 : 0, uTail: v.tail };
    this.full(this.p.sky, this.skyT, { uT: this.trans.tex, uM: this.multi.tex });
    this.full(this.p.back, null, { uSky: this.skyT.tex, uT: this.trans.tex, uDay: this.dayT, uNight: this.nightT, uMilky: this.milkyT, uLand: this.landT });
    gl.viewport(0, 0, W, H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    if (this.starVAO) { gl.bindVertexArray(this.starVAO); this.use(this.p.stars, { uLimit: v.starLimit, uGain: v.starGain }); gl.drawArrays(gl.POINTS, 0, this.starN); }
  }
  satellites() {
    const gl = this.gl; if (!this.satVAO) return; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    if (this.nearN && this.frame.uGround > .01) { gl.bindVertexArray(this.nearVAO); this.use(this.p.trail, {}); gl.drawArraysInstanced(gl.TRIANGLES, 0, 14 * 6, this.nearN); }
    gl.bindVertexArray(this.satVAO); this.use(this.p.sat, {}); gl.drawArrays(gl.POINTS, 0, this.satN);
  }
  shadow(alpha, length = 45000) { const gl = this.gl; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(this.none); this.use(this.p.cone, { uA: alpha, uLen: length }); gl.drawArrays(gl.TRIANGLES, 0, 48 * 6); }

  /** Where a direction or a point in space lands on the page, in CSS pixels, or null when it is out of view. */
  toScreen(dir) {
    const f = this.frame, x = dot(dir, f.uRight), y = dot(dir, f.uUp), z = dot(dir, f.uFwd), w = f.uK + z; if (w < .06 || (f.uK < .5 && z < .02)) return null;
    const m = (1 + f.uK) / w * f.uFocal, v = this.view; return [(x * m / f.uAspect * .5 + .5) * v.W / v.dpr, (.5 - (y * m + f.uShift) * .5) * v.H / v.dpr];
  }
  fromScreen(px, py) {
    const f = this.frame, v = this.view, qx = (px * v.dpr / v.W * 2 - 1) * f.uAspect / f.uFocal / (1 + f.uK), qy = (1 - py * v.dpr / v.H * 2 - f.uShift) / f.uFocal / (1 + f.uK), R = qx * qx + qy * qy, k = f.uK;
    const c = (-R * k + Math.sqrt(Math.max(0, 1 + R * (1 - k * k)))) / (1 + R), s = k + c;
    return norm([0, 1, 2].map(i => f.uRight[i] * qx * s + f.uUp[i] * qy * s + f.uFwd[i] * c));
  }
}
