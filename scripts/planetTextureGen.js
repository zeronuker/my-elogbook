// Paints the Earth and Moon texture images used by the Year in Review animations (src/assets/planets).
// The Earth is painted on the real coastlines (Natural Earth, from the world-atlas map data the app already has);
// the Moon has its real seas and best-known craters. Run it through the dev server: npm run dev, then open
// /scripts/make-planet-textures.html. Everything here is generated, so the images can be re-made or tuned.
import landTopology from "world-atlas/land-110m.json";
import { clamp, fbm, mix, sstep, vnoise } from "../src/planets.js";

const DEG = Math.PI / 180;
const LAND = landTopology;
const unit = (lat, lon) => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
const wrapD = d => ((d + 540) % 360) - 180;
const blob = (la, lo, la0, lo0, rla, rlo) => { const a = (la - la0) / rla, b = wrapD(lo - lo0) / rlo; return Math.exp(-(a * a + b * b)); };
const ramp = (x, stops) => { for (let i = 1; i < stops.length; i++) if (x <= stops[i][0]) { const t = (x - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]); return stops[i - 1].slice(1).map((v, k) => mix(v, stops[i][k + 1], t)); } return stops[stops.length - 1].slice(1); };

// ── reads the map data (a TopoJSON file) into plain polygons: no outside library needed ──
function landPolygons(topo) {
  const { scale, translate } = topo.transform;
  const arcs = topo.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; }); });
  const arc = i => (i >= 0 ? arcs[i] : arcs[~i].slice().reverse());
  const ring = ids => { const pts = []; ids.forEach((id, n) => { const a = arc(id); pts.push(...(n ? a.slice(1) : a)); }); return pts; };
  const out = [];
  for (const g of topo.objects.land.geometries) for (const poly of g.type === "Polygon" ? [g.arcs] : g.arcs) out.push(poly.map(ring));
  return out;
}

// ── Earth: real coastlines, painted ──
export function buildEarth() {
  const W = 1024, H = 512, w2 = 512, h2 = 256;
  const mc = document.createElement("canvas"); mc.width = W; mc.height = H;
  const mx = mc.getContext("2d"); mx.fillStyle = "#fff";
  for (const poly of landPolygons(LAND)) {
    mx.beginPath();
    const rings = poly.map(ring => { let prev = ring[0][0]; return ring.map(([lo, la], i) => { if (i) { while (lo - prev > 180) lo -= 360; while (lo - prev < -180) lo += 360; } prev = lo; return [lo, la]; }); });
    const antarctic = rings[0].some(q => q[1] < -60);
    for (const off of antarctic ? [0] : [-360, 0, 360]) {
      mx.beginPath();
      for (const ring of rings) { ring.forEach(([lo, la], i) => { const x = (lo + off + 180) / 360 * W, y = (90 - la) / 180 * H; i ? mx.lineTo(x, y) : mx.moveTo(x, y); }); mx.closePath(); }
      mx.fill("evenodd");
    }
  }
  const md = mx.getImageData(0, 0, W, H).data, land = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) land[i] = md[i * 4 + 3] / 255;
  // shallow seas: a blurred copy of the land mask
  let sh = new Float32Array(w2 * h2);
  for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) sh[y * w2 + x] = (land[2 * y * W + 2 * x] + land[2 * y * W + 2 * x + 1] + land[(2 * y + 1) * W + 2 * x] + land[(2 * y + 1) * W + 2 * x + 1]) / 4;
  for (let pass = 0; pass < 3; pass++) {
    const t = new Float32Array(sh.length);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { let s = 0; for (let k = -3; k <= 3; k++) s += sh[y * w2 + ((x + k + w2) % w2)]; t[y * w2 + x] = s / 7; }
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { let s = 0; for (let k = -3; k <= 3; k++) s += t[clamp(y + k, 0, h2 - 1) * w2 + x]; sh[y * w2 + x] = s / 7; }
  }
  const deserts = [[24, 10, 11, 28, 1], [24, 45, 9, 16, 1], [42, 104, 6, 14, 0.9], [-25, 133, 8, 15, 1], [-24, 18, 7, 8, 0.9], [-24, -69, 8, 3, 0.9], [34, -112, 6, 9, 0.8], [28, 70, 5, 6, 0.8], [33, 55, 6, 12, 0.7], [-39, -68, 6, 5, 0.7], [18, -5, 5, 18, 0.7]];
  const mounts = [[33, 88, 7, 16, 1], [-18, -69, 22, 3, 1], [8, -75, 10, 4, 0.9], [-42, -71, 12, 3, 0.9], [45, -112, 14, 8, 0.9], [60, -132, 8, 10, 0.8], [46, 10, 3, 9, 0.9], [38, 55, 6, 12, 0.8], [9, 39, 5, 5, 0.7], [60, 60, 10, 2, 0.7], [38, -80, 8, 3, 0.6], [64, 14, 6, 5, 0.7], [30, 80, 4, 12, 0.8], [43, 44, 2, 6, 0.8], [-5, 140, 3, 10, 0.8], [-30, 28, 4, 4, 0.6]];
  const DEEP = [6, 28, 66], MID = [12, 58, 112], SHAL = [38, 128, 168];
  const tex = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    const latD = 90 - (y + 0.5) / H * 180, lat = latD * DEG, al = Math.abs(latD), shy = Math.min(h2 - 1, y >> 1);
    for (let x = 0; x < W; x++) {
      const lonD = (x + 0.5) / W * 360 - 180, p = unit(lat, lonD * DEG), m = land[y * W + x], o = (y * W + x) * 4;
      const n1 = fbm(p[0] * 6 + 3, p[1] * 6, p[2] * 6, 4), n2 = fbm(p[0] * 2.5 + 9, p[1] * 2.5, p[2] * 2.5, 4);
      // sea: deep blue, lighter on the shelves, with slow swirls
      const shelf = sstep(0.05, 0.55, sh[shy * w2 + (x >> 1)]);
      let r, g, b;
      { const base = [mix(mix(DEEP[0], MID[0], n2), SHAL[0], shelf), mix(mix(DEEP[1], MID[1], n2), SHAL[1], shelf), mix(mix(DEEP[2], MID[2], n2), SHAL[2], shelf)]; const k = 0.9 + 0.2 * n1; r = base[0] * k; g = base[1] * k; b = base[2] * k; }
      // sea ice
      const ice = sstep(76, 84, al + 5 * (n1 - 0.5)) * (lat > 0 ? 1 : 0.7) + sstep(67, 73, -latD + 4 * (n1 - 0.5)) * 0.9;
      r = mix(r, 232, clamp(ice, 0, 0.92)); g = mix(g, 240, clamp(ice, 0, 0.92)); b = mix(b, 248, clamp(ice, 0, 0.92));
      if (m > 0.01) {
        // land: forest, savanna, desert, mountain, snow
        const veg = ramp(al, [[0, 30, 88, 44], [10, 36, 96, 46], [22, 96, 124, 56], [34, 70, 114, 54], [48, 62, 108, 52], [60, 40, 80, 56], [68, 108, 118, 100], [76, 190, 200, 196]]);
        const dry = fbm(p[0] * 4 + 1, p[1] * 4, p[2] * 4 + 5, 4);
        let v0 = veg[0] * (0.82 + 0.36 * dry), v1 = veg[1] * (0.82 + 0.36 * dry), v2 = veg[2] * (0.82 + 0.36 * dry);
        let dz = 0; for (const d of deserts) dz = Math.max(dz, blob(latD, lonD, d[0], d[1], d[2], d[3]) * d[4]);
        dz = clamp(dz * 1.0 + 0.6 * (n2 - 0.5) + 0.3 * sstep(0.55, 0.7, dry) * sstep(10, 20, al) * (1 - sstep(34, 40, al)), 0, 1);
        const dd = sstep(0.34, 0.7, dz) * 0.72, sand = 0.9 + 0.2 * n1;
        v0 = mix(v0, 192 * sand, dd); v1 = mix(v1, 164 * sand, dd); v2 = mix(v2, 116 * sand, dd);
        let mt = 0; for (const d of mounts) mt = Math.max(mt, blob(latD, lonD, d[0], d[1], d[2], d[3]) * d[4]);
        const ridge = 1 - Math.abs(2 * fbm(p[0] * 9 + 4, p[1] * 9, p[2] * 9, 4) - 1), ma = clamp(mt * sstep(0.3, 0.75, ridge) * 1.4, 0, 1);
        v0 = mix(v0, 118, ma * 0.85); v1 = mix(v1, 100, ma * 0.85); v2 = mix(v2, 84, ma * 0.85);
        const snow = sstep(0.84, 1.0, ma) * 0.45;
        v0 = mix(v0, 238, snow); v1 = mix(v1, 240, snow); v2 = mix(v2, 244, snow);
        // ice sheets
        const gl = lat > 0 ? sstep(58, 64, latD + 3 * (n1 - 0.5)) * (lonD > -75 && lonD < -10 ? 1 : 0) : 0, an = sstep(62, 68, -latD);
        const sheet = Math.max(gl, an), t = 0.93 + 0.07 * n1;
        v0 = mix(v0, 244 * t, sheet); v1 = mix(v1, 247 * t, sheet); v2 = mix(v2, 252 * t, sheet);
        r = mix(r, v0, m); g = mix(g, v1, m); b = mix(b, v2, m);
      }
      tex[o] = r; tex[o + 1] = g; tex[o + 2] = b; tex[o + 3] = (1 - m) * 255;   // alpha holds "this is sea" (for the sun glint)
    }
  }
  // clouds
  const clouds = new Uint8ClampedArray(w2 * h2);
  for (let y = 0; y < h2; y++) {
    const latD = 90 - (y + 0.5) / h2 * 180, lat = latD * DEG, al = Math.abs(latD);
    const band = 0.16 * Math.exp(-Math.pow(latD / 9, 2)) + 0.2 * Math.exp(-Math.pow((al - 52) / 13, 2)) - 0.16 * Math.exp(-Math.pow((al - 24) / 9, 2));
    for (let x = 0; x < w2; x++) {
      const lonD = (x + 0.5) / w2 * 360 - 180, p = unit(lat, lonD * DEG);
      const wx = fbm(p[0] * 2 + 11, p[1] * 2, p[2] * 2, 3);
      const c = fbm(p[0] * 3.2 + wx * 1.6, p[1] * 4.2 + wx, p[2] * 3.2 - wx * 1.2, 6) + band;
      clouds[y * w2 + x] = sstep(0.5, 0.74, c) * 235;
    }
  }
  // city lights
  const pop = [[38, -80, 8, 11, 1], [41, -88, 4, 5, 0.8], [36, -119, 4, 4, 0.8], [49, 5, 7, 12, 1], [52, 0, 3, 4, 0.9], [36, 138, 4, 5, 1], [32, 115, 8, 8, 1], [23, 113, 3, 3, 0.9], [37, 127, 3, 2, 0.9], [22, 80, 9, 9, 0.9], [28, 77, 3, 5, 0.9], [14, 101, 5, 5, 0.6], [-7, 110, 2, 6, 0.8], [28, 31, 5, 3, 0.8], [6, 4, 3, 4, 0.7], [-23, -46, 5, 6, 0.9], [-34, -58, 3, 3, 0.7], [19, -99, 3, 3, 0.8], [56, 38, 4, 5, 0.8], [36, 45, 6, 12, 0.5], [-34, 150, 3, 3, 0.6], [-26, 28, 3, 3, 0.7], [4, 20, 6, 10, 0.12]];
  const lights = new Uint8ClampedArray(w2 * h2);
  for (let y = 0; y < h2; y++) {
    const latD = 90 - (y + 0.5) / h2 * 180, lat = latD * DEG;
    for (let x = 0; x < w2; x++) {
      const lonD = (x + 0.5) / w2 * 360 - 180;
      if (land[(2 * y) * W + 2 * x] < 0.5 || Math.abs(latD) > 68) continue;
      let hot = 0; for (const q of pop) hot += blob(latD, lonD, q[0], q[1], q[2], q[3]) * q[4];
      const p = unit(lat, lonD * DEG), v = hot * (0.45 + fbm(p[0] * 14, p[1] * 14, p[2] * 14, 3)) + 0.3 * (fbm(p[0] * 40 + 2, p[1] * 40, p[2] * 40, 2) - 0.5);
      lights[y * w2 + x] = sstep(0.3, 0.8, v) * 255;
    }
  }
  return { tex, W, H, clouds, lights, w2, h2 };
}

// ── Moon: the real seas and the best-known craters ──
export function buildMoon() {
  const W = 1024, H = 512, tex = new Uint8ClampedArray(W * H * 4), mult = new Float32Array(W * H).fill(1);
  const maria = [[32.8, -15.6, 17, 22, 1], [28, 17.5, 10, 12, 1], [8.5, 31.4, 11, 16, 1], [17, 59, 6.5, 9, 1], [-7.8, 51.3, 10, 13, 0.85], [-15.2, 35.5, 5.5, 6, 0.8], [-21.3, -16.6, 10, 13, 0.9], [-24.4, -38.6, 6, 7, 0.95], [18.4, -57.4, 26, 36, 0.95], [56, 1.4, 5, 26, 0.7], [13.3, 3.6, 6, 7, 0.8], [-10, -23, 6, 9, 0.8], [7.5, -30, 6, 10, 0.7], [27, 147, 4, 6, 0.8], [-19, -93, 6, 7, 0.7], [-53, -169, 18, 24, 0.35], [-5, -68, 3, 3, 0.8]];
  for (let y = 0; y < H; y++) {
    const latD = 90 - (y + 0.5) / H * 180, lat = latD * DEG;
    for (let x = 0; x < W; x++) {
      const lonD = (x + 0.5) / W * 360 - 180, p = unit(lat, lonD * DEG), o = (y * W + x) * 4;
      let mr = 0; for (const q of maria) mr = Math.max(mr, blob(latD, lonD, q[0], q[1], q[2], q[3]) * q[4]);
      const n1 = fbm(p[0] * 3 + 21, p[1] * 3, p[2] * 3, 5), n2 = fbm(p[0] * 14, p[1] * 14 + 7, p[2] * 14, 4), n3 = fbm(p[0] * 60, p[1] * 60, p[2] * 60 + 3, 2);
      const mare = sstep(0.3, 0.78, clamp(mr * 1.15 + 0.85 * (n1 - 0.5) + 0.35 * (n2 - 0.5), 0, 1)) * (0.8 + 0.2 * n2);
      const hl = 0.8 + 0.4 * n1 + 0.14 * (n2 - 0.5) + 0.08 * (n3 - 0.5);
      tex[o] = mix(176 * hl, 100 * (0.85 + 0.3 * n2), mare); tex[o + 1] = mix(171 * hl, 103 * (0.85 + 0.3 * n2), mare); tex[o + 2] = mix(162 * hl, 113 * (0.85 + 0.3 * n2), mare); tex[o + 3] = 255;
    }
  }
  const crater = (la0, lo0, r, fresh, floorDark, rayLen) => {
    const dLa = Math.min(90, (rayLen || r * 1.9) * 1.05), dLo = Math.min(180, dLa / Math.max(0.12, Math.cos(la0 * DEG)));
    const y0 = clamp(Math.floor((90 - la0 - dLa) / 180 * H), 0, H - 1), y1 = clamp(Math.ceil((90 - la0 + dLa) / 180 * H), 0, H - 1);
    const sl0 = Math.sin(la0 * DEG), cl0 = Math.cos(la0 * DEG), seed = Math.abs(la0 * 7 + lo0 * 3) | 0;
    for (let y = y0; y <= y1; y++) {
      const la = (90 - (y + 0.5) / H * 180) * DEG, sl = Math.sin(la), cl = Math.cos(la);
      for (let xx = Math.floor((lo0 - dLo + 180) / 360 * W); xx <= Math.ceil((lo0 + dLo + 180) / 360 * W); xx++) {
        const x = (xx + W) % W, dl = ((x + 0.5) / W * 360 - 180 - lo0) * DEG;
        const d = Math.acos(clamp(sl0 * sl + cl0 * cl * Math.cos(dl), -1, 1)) / DEG, t = d / r, i = y * W + x;
        if (t < 1) mult[i] *= 1 - floorDark * (1 - t * t) + 0.04 * t * t;
        else if (t < 2) mult[i] *= 1 + 0.2 * fresh * Math.exp(-Math.pow((t - 1) / 0.12, 2)) + 0.12 * fresh * Math.exp(-(t - 1) * 1.8);
        if (rayLen && d > r && d < rayLen) {
          const bear = Math.atan2(Math.sin(dl) * cl, cl0 * sl - sl0 * cl * Math.cos(dl));
          const ray = sstep(0.55, 0.9, vnoise(bear * 5 + seed, seed * 0.37, 1.5)) * Math.exp(-d / (rayLen * 0.4));
          mult[i] *= 1 + 0.55 * ray * fresh;
        }
      }
    }
  };
  let s = 12345; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 1100; k++) { const u = 0.004 + 0.996 * rnd(); crater(Math.asin(2 * rnd() - 1) / DEG, rnd() * 360 - 180, Math.min(5.5, 0.26 / Math.pow(u, 0.6)), rnd() * 0.8, 0.05 + 0.1 * rnd(), 0); }
  for (const c of [[-43.3, -11.4, 1.5, 1, 0.05, 40], [9.6, -20.1, 1.8, 1, 0.08, 18], [8.1, -38, 1.0, 0.9, 0.06, 12], [23.7, -47.4, 1.2, 1.4, 0.05, 11], [-8.9, 61.1, 1.9, 0.6, 0.08, 0], [51.6, -9.4, 1.9, 0.2, 0.22, 0], [-58.4, -14.4, 3.1, 0.4, 0.1, 0], [-5.2, -68.3, 2.7, 0.2, 0.2, 0], [-60, -170, 5, 0.3, 0.1, 0]]) crater(...c);
  for (let i = 0; i < W * H; i++) { const k = clamp(mult[i], 0.45, 1.7); tex[i * 4] = tex[i * 4] * k; tex[i * 4 + 1] = tex[i * 4 + 1] * k; tex[i * 4 + 2] = tex[i * 4 + 2] * k; }
  return { tex, W, H };
}


// ── saving them as small JPEG files ──
const toJpeg = (rgba, w, h, quality) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const px = new Uint8ClampedArray(rgba); for (let i = 3; i < px.length; i += 4) px[i] = 255;   // the Earth's alpha is a sea mask; the picture itself is opaque
  c.getContext("2d").putImageData(new ImageData(px, w, h), 0, 0);
  return c.toDataURL("image/jpeg", quality);
};
const grey = (a, w, h) => { const o = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = a[i]; return o; };

export function makeAll() {
  const e = buildEarth(), m = buildMoon();
  return {
    "earth.jpg": toJpeg(e.tex, e.W, e.H, 0.86),
    "clouds.jpg": toJpeg(grey(e.clouds, e.w2, e.h2), e.w2, e.h2, 0.8),
    "lights.jpg": toJpeg(grey(e.lights, e.w2, e.h2), e.w2, e.h2, 0.8),
    "moon.jpg": toJpeg(m.tex, m.W, m.H, 0.86),
  };
}
