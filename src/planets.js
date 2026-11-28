// The Earth, the Moon and the stars behind the Year in Review animations. Pure (no React, no DOM) so Node can test it.
// A globe's lighting never changes (the Sun stays on the upper left), so it is worked out once; each frame only
// turns the texture underneath. Textures are equirectangular images, as arrays: { data, w, h } mip levels.

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ── noise (smooth, repeatable; also used to paint the textures) ──
const h3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const fade = t => t * t * (3 - 2 * t);
export function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi);
  const a = mix(mix(h3(xi, yi, zi), h3(xi + 1, yi, zi), xf), mix(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), xf), yf);
  const b = mix(mix(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), xf), mix(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), xf), yf);
  return mix(a, b, zf);
}
export function fbm(x, y, z, oct) {   // 0 to 1
  let a = 0.5, f = 1, s = 0;
  for (let o = 0; o < oct; o++) { s += a * vnoise(x * f, y * f, z * f); f *= 2.03; a *= 0.5; }
  return s / (1 - Math.pow(0.5, oct));
}

// ── texture mip levels, so a small globe samples a small texture (no shimmer while it turns) ──
function halve(src, w, h, ch) {
  const out = new Uint8ClampedArray((w >> 1) * (h >> 1) * ch);
  for (let y = 0; y < h >> 1; y++) for (let x = 0; x < w >> 1; x++) for (let c = 0; c < ch; c++) {
    const i = (2 * y * w + 2 * x) * ch + c;
    out[(y * (w >> 1) + x) * ch + c] = (src[i] + src[i + ch] + src[i + w * ch] + src[i + w * ch + ch] + 2) >> 2;
  }
  return out;
}
export const mips = (data, w, h, ch, n) => {
  const levels = [{ data, w, h }];
  for (let i = 1; i < n; i++) { const p = levels[i - 1]; levels.push({ data: halve(p.data, p.w, p.h, ch), w: p.w >> 1, h: p.h >> 1 }); }
  return levels;
};
const flat = (r, g, b) => [{ data: new Uint8ClampedArray([r, g, b, 255, r, g, b, 255, r, g, b, 255, r, g, b, 255]), w: 2, h: 2 }];
export const FLAT_TEXTURES = { earth: { tex: flat(30, 92, 164) }, moon: { tex: flat(150, 148, 142) } };   // shown until the real ones arrive, or if they cannot load

// ── how the globes sit and turn ──
export const SUN = (() => { const v = [-0.62, -0.3, 0.73], n = Math.hypot(...v); return v.map(x => x / n); })();
export const BODY = {
  earth: { roll: 0.41, pitch: 0.26, ambient: 0.1, atmosphere: true },     // axis tilted 23.5 degrees, north a little towards us
  moon: { roll: 0.12, pitch: 0.08, ambient: 0.035, atmosphere: false },
};
export const EARTH_TURNS_PER_S = 1 / 24, MOON_RATIO = 0.25, CLOUD_RATIO = 1.16;
const START_LON = -105 / 360;   // the Earth opens centred on Southeast Asia
// How far each layer of a body has turned after `clock` seconds. Positive turns the surface eastward, left to right.
export function bodyRotation(kind, clock) {
  const turns = clock * EARTH_TURNS_PER_S * (kind === "earth" ? 1 : MOON_RATIO);
  return kind === "earth" ? { ground: turns + START_LON, clouds: turns * CLOUD_RATIO + START_LON + 0.31 } : { ground: turns, clouds: 0 };
}

// A globe of radius Rpx pixels. draw(out, ground, clouds) paints it into out, an RGBA array of S * S pixels.
// cfg: { roll, pitch, ambient, atmosphere, tex: { tex, clouds?, lights? } }
export function makeGlobe(Rpx, cfg) {
  const S = Math.ceil(Rpx * 2) + 4, N = S * S, c = S / 2;
  const lon = new Float32Array(N), row = new Float32Array(N), lit = new Float32Array(N), dsg = new Float32Array(N), spec = new Float32Array(N), rim = new Float32Array(N), term = new Float32Array(N), alpha = new Uint8Array(N);
  const cr = Math.cos(cfg.roll), sr = Math.sin(cfg.roll), cp = Math.cos(cfg.pitch), sp = Math.sin(cfg.pitch);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = (i + 0.5 - c) / Rpx, y = (j + 0.5 - c) / Rpx, r2 = x * x + y * y, k = j * S + i, cov = clamp((1 - Math.sqrt(r2)) * Rpx + 0.5, 0, 1);
    if (cov <= 0) continue;
    alpha[k] = cov * 255;
    const z = Math.sqrt(Math.max(0, 1 - r2)), x1 = x * cr + y * sr, y1 = -x * sr + y * cr, yb = y1 * cp - z * sp, zb = y1 * sp + z * cp;
    lon[k] = Math.atan2(x1, zb) / TAU;                       // longitude as a fraction of a turn (0 at the middle of the disc)
    row[k] = 0.5 - Math.asin(clamp(-yb, -1, 1)) / Math.PI;     // 0 at the north pole, 1 at the south
    const d = x * SUN[0] + y * SUN[1] + z * SUN[2];
    dsg[k] = d; lit[k] = clamp(d, 0, 1);
    spec[k] = Math.pow(Math.max(0, 2 * d * z - SUN[2]), 90) * (d > 0 ? 1 : 0);
    rim[k] = Math.pow(1 - z, 3);
    term[k] = Math.exp(-Math.pow(d / 0.07, 2)) * Math.pow(1 - z, 1.6);
  }
  const pick = (levels, need) => { for (const l of levels) if (l.w <= need * 1.5) return l; return levels[levels.length - 1]; };
  const need = TAU * Rpx * 1.2, T = pick(cfg.tex.tex, need), C = cfg.tex.clouds ? pick(cfg.tex.clouds, need * 0.5) : null, Lt = cfg.tex.lights ? pick(cfg.tex.lights, need * 0.5) : null;
  const amb = cfg.ambient, atmo = cfg.atmosphere;
  const bil = (lv, ch, u, v, c0) => {
    const fx = u * lv.w - 0.5, fy = clamp(v * lv.h - 0.5, 0, lv.h - 1), x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, y1 = Math.min(lv.h - 1, y0 + 1);
    const xa = ((x0 % lv.w) + lv.w) % lv.w, xb = (xa + 1) % lv.w, d = lv.data;
    return mix(mix(d[(y0 * lv.w + xa) * ch + c0], d[(y0 * lv.w + xb) * ch + c0], tx), mix(d[(y1 * lv.w + xa) * ch + c0], d[(y1 * lv.w + xb) * ch + c0], tx), ty);
  };
  const draw = (out, ground, clouds) => {
    for (let k = 0; k < N; k++) {
      const o = k * 4;
      if (!alpha[k]) { out[o + 3] = 0; continue; }
      let u = lon[k] + 0.5 - ground; u -= Math.floor(u);
      const v = row[k], light = amb + (1 - amb) * lit[k];
      const ar = bil(T, 4, u, v, 0), ag = bil(T, 4, u, v, 1), ab = bil(T, 4, u, v, 2);
      let r = ar * light, g = ag * light, b = ab * light;
      if (atmo) {
        let ca = 0;
        if (C) {
          let uc = lon[k] + 0.5 - clouds; uc -= Math.floor(uc);
          ca = bil(C, 1, uc, v, 0) / 255 * 0.92;
        }
        if (Lt) {   // city lights, only well into the night, and hidden under cloud
          const night = (1 - sstep(-0.14, 0, dsg[k])) * (1 - ca * 0.8), lg = Lt.data[Math.min(Lt.h - 1, (v * Lt.h) | 0) * Lt.w + ((u * Lt.w) | 0) % Lt.w] / 255 * night;
          r += lg * 255; g += lg * 200; b += lg * 120;
        }
        if (ca) { const cl = 248 * light; r = mix(r, cl, ca); g = mix(g, cl, ca); b = mix(b, cl * 1.02, ca); }
        const sea = sstep(1.05, 1.3, ab / (ag + 1)) * sstep(1.2, 1.8, ab / (ar + 1)), gl = spec[k] * sea * (1 - ca) * 0.4;   // sunlight glinting off the sea
        r += 255 * gl; g += 250 * gl; b += 235 * gl;
        const rm = rim[k] * 0.95 * (0.25 + 0.75 * sstep(-0.15, 0.4, dsg[k]));                                            // blue air at the edge
        r += 70 * rm; g += 140 * rm; b += 255 * rm;
        const tm = term[k] * 0.28; r += 255 * tm; g += 110 * tm; b += 40 * tm;                                            // sunset glow
      }
      out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = alpha[k];
    }
  };
  return { S, draw };
}

// ── the sky: stars that twinkle, and a faint Milky Way ──
const TINTS = [[255, 255, 255], [205, 225, 255], [255, 238, 205], [255, 214, 170], [190, 210, 255]];
export function makeStars(w, h, seed) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: Math.round(w * h / 160) }, () => ({ x: rnd() * w, y: rnd() * h, r: 0.35 + Math.pow(rnd(), 3) * 0.95, b: 0.35 + rnd() * 0.65, sp: 0.7 + rnd() * 2.6, ph: rnd() * TAU, ph2: rnd() * TAU, c: TINTS[(rnd() * TINTS.length) | 0] }));
}
// How a star looks t seconds in: tw is 0 to 1 (how bright it is flickering), a is its opacity.
export function starLook(s, t) {
  const tw = 0.5 + 0.5 * Math.sin(t * s.sp + s.ph) * (0.7 + 0.3 * Math.sin(t * s.sp * 2.7 + s.ph2));
  return { tw, a: clamp(s.b * (0.3 + 0.7 * tw), 0, 0.9) };
}
export function makeMilkyWay(w, h) {   // a small RGBA image, stretched over the sky
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h, dist = Math.abs((v - 0.5) - (0.62 - u) * 0.55), n = fbm(u * 6, v * 6, 2.1, 4), dust = fbm(u * 14 + 5, v * 14, 7.3, 3);
    const a = Math.exp(-Math.pow(dist / 0.16, 2)) * (0.35 + 1.1 * n) * (1 - 0.35 * sstep(0.55, 0.75, dust)), o = (y * w + x) * 4;
    data[o] = 150; data[o + 1] = 170; data[o + 2] = 220; data[o + 3] = clamp(a * 34, 0, 60);
  }
  return { data, width: w, height: h };
}
