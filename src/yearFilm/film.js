// The Year in Review film. makeFilm() turns a year's numbers (src/yearStats.js) into chapters and one draw(ctx, t) function.
// The same time always gives the same picture, so the player and the shared video use the same code.
// Each chapter hands one object to the next; where a chapter has nothing to show, its neighbours join with a cut-corner wipe.
// Chapters are timed in beats (see music.js). A "hold" stops a finished picture for reading while the background goes on.
import { greatCirclePoints } from "../routeMapScene.js";
import { countryOf } from "../icaoCountries.js";
import { W, H, MINT, INK, TAU, clamp, mix, seg, keys, inOut, outCubic, outExpo, nf, hash, text, fit, font, setFace, LOGO_FONT } from "./lib.js";
import { airliner, passengers, fleet, fleetSlot, drawJet, jetScale, shuttle } from "./aircraft.js";
import { drawGlobe, project, stars, unit, view } from "./gl.js";
import { BPM } from "./music.js";
import { drawPfd, PFD, pfdStyle } from "./pfd.js";

// the brand's colours, painted on a canvas; gold is the one small warm accent
const BLUE = "#3B8DFF", INDIGO = "#5B6BFF", VIOLET = "#a855f7", GOLD = "#eab308", WHITE = "#ffffff", SOFT = "#c3cbe0", DARK = "#10061f", NIGHT = "#050914";   // brand-ok: painted on a canvas
const RANK = [GOLD, BLUE, VIOLET], PAPER = "#eef2fb";   // brand-ok: painted on a canvas
const HEAT = [[0, 18, 26, 64], [0.35, 70, 64, 170], [0.62, 91, 107, 255], [0.82, 63, 224, 197], [1, 234, 179, 8]];   // navy, violet, blue, mint, gold
const N = 72, M = 90, WIDE = W - 2 * M, DEG = 180 / Math.PI;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// the logo's two frame lines, in its own 512 units (@brand/BrandBanner)
const FRAME = [[10, [[50, 334], [50, 86], [86, 50], [426, 50], [462, 86], [462, 426], [426, 462], [178, 462]]], [6, [[66, 330], [66, 102], [102, 66], [410, 66], [446, 102], [446, 410], [410, 446], [190, 446]]]];
const EARTH = { x: 270, y: 1500, R: 250 }, MOON = EARTH.R * 0.2727, SUN = [-0.55, 0.42, 0.72], TILT = -0.32;
const heat = v => `rgb(${[1, 2, 3].map(i => Math.round(keys(v, HEAT.map(k => [k[0], k[i]]), x => x)))})`;   // brand-ok: heat colours on a canvas

// ── small helpers ──
// the brand's gradient, mint to blue to violet: every trail and route is painted with it
const brandGrad = (ctx, x0, y0, x1, y1) => { const g = ctx.createLinearGradient(x0, y0, x1 + 0.01, y1); g.addColorStop(0, MINT); g.addColorStop(0.55, BLUE); g.addColorStop(1, INDIGO); return g; };
// the logo's cut corner, on every box and opening
function chamfer(ctx, x, y, w, h, c) {
  ctx.moveTo(x + c, y); ctx.lineTo(x + w - c, y); ctx.lineTo(x + w, y + c); ctx.lineTo(x + w, y + h - c); ctx.lineTo(x + w - c, y + h); ctx.lineTo(x + c, y + h); ctx.lineTo(x, y + h - c); ctx.lineTo(x, y + c); ctx.closePath();
}
const box = (ctx, x, y, w, h, color, c = 24) => { if (w <= 0 || h <= 0) return; ctx.fillStyle = color; ctx.beginPath(); chamfer(ctx, x, y, w, h, Math.min(c, w / 2, h / 2)); ctx.fill(); };
const back = x => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;   // overshoots, then settles
const pulse = b => Math.exp(-(b - Math.floor(b)) * 4);
const hm = mins => (mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")} min`);
const count = (n, one, many = `${one}s`) => `${nf(n)} ${Math.round(n) === 1 ? one : many}`;
const pct = x => (x < 0.01 ? `${(x * 100).toFixed(1)}%` : `${Math.round(x * 100)}%`);
const faded = (ctx, a, fn) => { if (a <= 0) return; ctx.save(); ctx.globalAlpha *= Math.min(1, a); fn(); ctx.restore(); };
// words and pictures that leave upwards
const lift = (ctx, p, fn) => faded(ctx, 1 - p, () => { ctx.translate(0, -900 * p); fn(); });
// draws fn around (x, y) so that it lands from `from` times its size
function slam(ctx, x, y, p, from, fn) {
  if (p <= 0) return;
  const k = mix(from, 1, back(p)); ctx.save(); ctx.globalAlpha *= clamp(p * 3); ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-x, -y); fn(); ctx.restore();
}
// words that rise from behind a line, one after another
function rise(ctx, s, y, size, color, p, x = M, width = WIDE) {
  if (p <= 0) return;
  const fitted = fit(ctx, s, width, size);
  ctx.font = font(fitted); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  s.split(" ").forEach((w, i) => {
    const e = outExpo(clamp(p * 1.6 - i * 0.18)), wide = ctx.measureText(`${w} `).width;
    ctx.save(); ctx.beginPath(); ctx.rect(x - 10, y - fitted, wide + 20, fitted * 1.3); ctx.clip(); ctx.fillStyle = color; ctx.fillText(w, x, y + (1 - e) * fitted * 1.2); ctx.restore();
    x += wide;
  });
}
// words on one line with country flags among them, rising from behind it; items are words or flag pictures
function flagLine(ctx, items, x, y, max, width, color = WHITE, p = 1) {
  if (p <= 0) return;
  const list = items.filter(Boolean); ctx.font = font(100);
  const widths = list.map(s => (typeof s === "string" ? ctx.measureText(s).width / 100 : 1.05)), size = Math.min(max, width / (widths.reduce((a, b) => a + b, 0) + 0.3 * (list.length - 1)));
  ctx.font = font(size); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  list.forEach((s, i) => {
    const e = outExpo(clamp(p * 1.6 - i * 0.18)), wide = widths[i] * size;
    ctx.save(); ctx.beginPath(); ctx.rect(x - 10, y - size, wide + 20, size * 1.3); ctx.clip(); ctx.translate(0, (1 - e) * size * 1.2);
    if (typeof s === "string") { ctx.fillStyle = color; ctx.fillText(s, x, y); } else ctx.drawImage(s, x, y - size * 0.72, wide, size * 0.7);
    ctx.restore(); x += wide + 0.3 * size;
  });
}
// a departure board: the letters of `from` turn over one after another into `to`, centred on y
function flip(ctx, from, to, y, p) {
  const s = p < 0.5 ? from : to, q = p < 0.5 ? p * 2 : p * 2 - 1, size = fit(ctx, s, WIDE, 58), chars = [...s];
  ctx.font = font(size); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = INK;
  let x = 540 - ctx.measureText(s).width / 2;
  chars.forEach((c, i) => {
    const t = clamp(q * 1.6 - i / chars.length * 0.6), wide = ctx.measureText(c).width;
    ctx.save(); ctx.translate(x, y - size * 0.35); ctx.scale(1, Math.max(0.001, p < 0.5 ? 1 - t : t)); ctx.fillText(c, 0, size * 0.35); ctx.restore();
    x += wide;
  });
}
// a huge number with a solid shadow
function hero(ctx, s, y, max, color = WHITE, width = WIDE, x = M) {
  const size = fit(ctx, s, width, max), left = x - size * 0.04;
  text(ctx, s, left + 14, y + 14, { size, align: "left", color: DARK });
  text(ctx, s, left, y, { size, align: "left", color });
}
// a number that slams in and counts up
function number(ctx, value, y, max, u, color = WHITE) {
  slam(ctx, 540, y - max * 0.36, seg(u, 0, 1), 2.4, () => hero(ctx, nf(outCubic(seg(u, 0, 3)) * value), y, max, color));
}
// a tilted label stuck on the picture
function sticker(ctx, s, x, y, p, fill, ink = DARK) {
  const size = fit(ctx, s, Math.min(WIDE, W - M - x) - 80, 56), w = ctx.measureText(s).width * size / 100 + 80;
  slam(ctx, x + w / 2, y, p, 2.2, () => {
    ctx.translate(x + w / 2, y); ctx.rotate(-0.04);
    box(ctx, -w / 2 + 10, -40, w, 104, "rgba(0,0,0,.3)", 26); box(ctx, -w / 2, -52, w, 104, fill, 26);   // brand-ok: a shadow on a canvas
    text(ctx, s, 0, size * 0.36, { size, color: ink });
  });
}
function blob(ctx, x, y, r, color, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, `${color}00`);
  faded(ctx, a, () => { ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); });
}
function sky(ctx, top, bottom, dx) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, top); g.addColorStop(1, bottom);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); stars(ctx, dx, 0, 0.7);
}
function shade(ctx) { const g = ctx.createLinearGradient(0, 0, 0, 900); g.addColorStop(0, "rgba(7,10,31,.92)"); g.addColorStop(1, "rgba(7,10,31,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, 900); }   // brand-ok: shade behind the words
function burst(ctx, x, y, b, at, color) {
  const p = seg(b, at, at + 1.2); if (p <= 0 || p >= 1) return;
  ctx.save(); ctx.strokeStyle = color; ctx.lineCap = "round";
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU + hash(i), r0 = 200 + outExpo(p) * (500 + hash(i + 9) * 300), r1 = r0 + 90 * (1 - p); ctx.globalAlpha = 1 - p; ctx.lineWidth = 10 * (1 - p) + 2; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); ctx.stroke(); }
  ctx.restore();
}
const disc = (ctx, x, y, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
// from p to q along a curve that bends towards c
const bend = (p, c, q, t) => [0, 1].map(i => (1 - t) ** 2 * p[i] + 2 * t * (1 - t) * c[i] + t * t * q[i]);
// from p to q, leaving towards b and arriving from c
const cubic = (p, b, c, q, t) => [0, 1].map(i => (1 - t) ** 3 * p[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * q[i]);
// the Earth to the far side of the Moon and home, as one smooth curve; `turn` is the share of it at the far side
const TRIP = (() => {
  const [mx, my, r] = [780, 960, 150], from = [EARTH.x, EARTH.y - EARTH.R], home = [EARTH.x + EARTH.R, EARTH.y - 20];
  const legs = [
    t => cubic(from, [from[0], from[1] - 420], [mx - 330, my - r], [mx, my - r], t),
    t => [mx + r * 0.86 * Math.cos((t - 0.5) * Math.PI), my + r * Math.sin((t - 0.5) * Math.PI)],
    t => cubic([mx, my + r], [mx - 300, my + r], [home[0] + 220, home[1] - 160], home, t),
  ];
  const pts = [from, ...legs.flatMap(f => Array.from({ length: 40 }, (_, i) => f((i + 1) / 40)))], len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const all = len.at(-1);
  const at = x => { const d = clamp(x) * all, i = Math.max(1, len.findIndex(l => l >= d)), k = (d - len[i - 1]) / (len[i] - len[i - 1] || 1); return [mix(pts[i - 1][0], pts[i][0], k), mix(pts[i - 1][1], pts[i][1], k)]; };
  return { m: [mx, my], at, turn: len[60] / all };
})();
// draws the first `to` share of a line through points, and returns where it ends and which way it points
function trace(ctx, pts, to) {
  const len = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])); let left = to * len.reduce((a, c) => a + c, 0), tip = pts[0], ang = -Math.PI / 2;
  ctx.beginPath(); ctx.moveTo(...tip);
  for (let i = 0; i < len.length && left > 0; i++) {
    const k = Math.min(1, left / len[i]), [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    tip = [mix(x0, x1, k), mix(y0, y1, k)]; ang = Math.atan2(y1 - y0, x1 - x0); left -= len[i]; ctx.lineTo(...tip);
  }
  ctx.stroke(); return [...tip, ang];
}

// bits of paper thrown up from (x, y), t beats ago
function confetti(ctx, x, y, t) {
  if (t <= 0 || t >= 4) return;
  const colors = [MINT, BLUE, VIOLET, GOLD, WHITE];
  faded(ctx, 1 - seg(t, 2.8, 4), () => {
    for (let i = 0; i < 90; i++) {
      const a = -Math.PI / 2 + (hash(i) - 0.5) * 3.4, v = 260 + hash(i + 200) * 460, go = outCubic(clamp(t / 1.4));
      ctx.save(); ctx.translate(x + Math.cos(a) * v * go, y + Math.sin(a) * v * go + 90 * t * t); ctx.rotate(hash(i + 400) * TAU + t * (2 + hash(i) * 5));
      ctx.fillStyle = colors[i % colors.length]; ctx.fillRect(-11, -6 * Math.abs(Math.cos(t * 4 + i)), 22, 12 * Math.abs(Math.cos(t * 4 + i))); ctx.restore();
    }
  });
}
// the rank as a medal, t beats old: it spins in like a coin, rings burst out of it, and it catches the light while it waits
function medal(ctx, n, color, t) {
  if (t <= 0) return;
  const x = 200, y = 525, r = 138, land = clamp(t / 1.3), k = mix(2.4, 1, back(land)), turn = Math.max(0.06, Math.abs(Math.cos((1 - outCubic(land)) * TAU * 1.5)));
  const coin = (cx, cy, rad) => { ctx.beginPath(); chamfer(ctx, cx - rad, cy - rad, rad * 2, rad * 2, rad * 0.55); };
  for (let i = 0; i < 2; i++) { const p = seg(t, 1.1 + i * 0.35, 2.3 + i * 0.35); if (p > 0 && p < 1) faded(ctx, 1 - p, () => { ctx.strokeStyle = color; ctx.lineWidth = 16 * (1 - p) + 3; coin(x, y, r + outCubic(p) * 230); ctx.stroke(); }); }
  ctx.save(); ctx.translate(x, y); ctx.scale(k * turn, k); ctx.globalAlpha *= clamp(t * 3);
  coin(10, 12, r); ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fill(); coin(0, 0, r); ctx.fillStyle = color; ctx.fill();   // brand-ok: a shadow on a canvas
  ctx.strokeStyle = DARK; ctx.lineWidth = 8; coin(0, 0, r - 18); ctx.stroke();
  text(ctx, String(n), 0, 74, { size: 210, color: DARK });
  coin(0, 0, r); ctx.clip();
  const sweep = -2.2 * r + ((t * 0.35) % 1.5) * 4.4 * r; ctx.fillStyle = "rgba(255,255,255,.4)"; ctx.beginPath(); ctx.moveTo(sweep, -r); ctx.lineTo(sweep + 56, -r); ctx.lineTo(sweep - 40, r); ctx.lineTo(sweep - 96, r); ctx.fill();   // brand-ok: light on metal
  ctx.restore();
  if (n === 1) confetti(ctx, x, y, t - 1.2);
}

// ── route lines ──
// a route follows the great circle and stands off the globe in an arc, as high as it is long
const lineOf = (A, B) => {
  const u = unit(A.lat, A.lon), v = unit(B.lat, B.lon), high = Math.min(0.28, Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) * 0.35);
  return greatCirclePoints(A.lat, A.lon, B.lat, B.lon, N).map(([la, lo], i) => unit(la, lo).map(c => c * (1 + high * Math.sin(Math.PI * i / N))));
};
const at = (scr, f) => { const g = f * N, j = Math.min(N - 1, Math.floor(g)), p = scr[j], q = scr[j + 1]; return [mix(p[0], q[0], g - j), mix(p[1], q[1], g - j), Math.atan2(q[1] - p[1], q[0] - p[0]), p[2]]; };
function arc(ctx, scr, to, width, alpha, color) {
  if (to <= 0 || alpha <= 0) return;
  ctx.beginPath(); let up = true;
  for (let i = 0; i <= Math.ceil(to * N); i++) { const [x, y, , hidden] = at(scr, Math.min(to, i / N)); if (hidden) { up = true; continue; } if (up) ctx.moveTo(x, y); else ctx.lineTo(x, y); up = false; }
  ctx.save(); ctx.lineCap = ctx.lineJoin = "round"; ctx.strokeStyle = color;
  ctx.globalAlpha *= alpha * 0.25; ctx.lineWidth = width * 4.5; ctx.stroke(); ctx.globalAlpha *= 4; ctx.lineWidth = width; ctx.stroke(); ctx.restore();
}
// The camera that fits a route: it looks from the side, so the arc shows as a curve. [lat, lon, R, ox, oy]:
// ox and oy move the globe's centre (counted in radii) so that the route stays in the middle of the picture.
function frameOf(line) {
  const unit3 = p => { const n = Math.hypot(...p) || 1; return p.map(c => c / n); };
  const a = line[0], b = line[N], m = unit3(line[N / 2]);
  let side = unit3([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
  if (side[1] > 0) side = side.map(c => -c);   // from the south, so an east to west route arcs upwards
  const tilt = mix(42, 26, clamp(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 1.4)) / DEG, c = m.map((v, i) => v * Math.cos(tilt) + side[i] * Math.sin(tilt));
  const lat = Math.asin(clamp(c[1], -1, 1)) * DEG, lon = Math.atan2(c[0], c[2]) * DEG, v = view(lat, lon, -8), pts = line.map(p => project(v, p, 0, 0, 1));
  const [x0, x1, y0, y1] = [0, 0, 1, 1].map((i, k) => (k % 2 ? Math.max : Math.min)(...pts.map(p => p[i])));
  return [lat, lon, clamp(Math.min(680 / (x1 - x0 + 0.001), 720 / (y1 - y0 + 0.001)), 300, 4200), -(x0 + x1) / 2, -(y0 + y1) / 2];
}
const near = f => [f[0], f[1], f[2] * 1.12, f[3], f[4]];

// st: computeYearStats(). getCoords(icao) gives { lat, lon } or null, cityOf(icao) a name, flags a Map of country name to picture.
// face: the CSS font family chosen in Settings.
export function makeFilm(st, { getCoords, cityOf, flags = new Map(), face = "sans-serif" }) {
  setFace(face);
  let live = 0, held = 0;   // beats of real time and of reading time so far
  const year = String(st.year), base = st.away.base, hours = Math.round(st.totalMins / 60), flown = st.sectors;
  const place = r => {   // home first when the route touches it, and codes when both ends are the same city
    const [a, b] = r.b === base ? [r.b, r.a] : [r.a, r.b], A = getCoords(a), B = getCoords(b), same = cityOf(a) === cityOf(b);
    return { ...r, a, b, from: same ? a : cityOf(a), to: same ? b : cityOf(b), line: A && B && a !== b ? lineOf(A, B) : null };
  };
  const net = st.network.map(place).filter(r => r.line).slice(0, 40);   // shortcut: 40 route lines, the busiest; more would blur together
  const spots = [...new Map(net.flatMap(r => [[r.a, r.line[0]], [r.b, r.line[N]]]))].filter(([c]) => c !== base).map(([, p]) => p);
  const homeAt = base && getCoords(base), home = homeAt ? unit(homeAt.lat, homeAt.lon) : null;
  const lead = st.types[0]?.[0];   // the type flown most: it is the aircraft that flies across the film
  const jet = (ctx, x, y, angle, size) => airliner(ctx, lead, x, y, angle, size, live * 40);
  // the middle of everywhere flown, home counted like half of it
  const sum = [0, 1, 2].map(i => spots.reduce((s, p) => s + p[i], 0) + (home ? home[i] * Math.max(1, spots.length) : 0)), size = Math.hypot(...sum);
  const CLAT = size > 0.01 ? clamp(Math.asin(sum[1] / size) * DEG, -45, 45) : 5, CLON = size > 0.01 ? Math.atan2(sum[0], sum[2]) * DEG : 105;
  const pins = spots.length ? spots : [unit(CLAT, CLON)];   // where loose pieces fly to

  // a camera moving through [beat, lat, lon, R, ox, oy] keys, pushing slowly in while its chapter holds; the picture's middle is (540, 1220)
  function camera(id, list) {
    list.forEach((k, i) => { if (i) while (Math.abs(k[2] - list[i - 1][2]) > 180) k[2] += k[2] < list[i - 1][2] ? 360 : -360; });   // turn the short way round
    return u => {
      const [lat, lon, r, ox, oy] = [1, 2, 3, 4, 5].map(i => keys(u, list.map(k => [k[0], k[i] || 0]))), R = r * (1 + 0.006 * Math.max(0, held - holdsBefore[id])), v = view(lat, lon, -8);
      const cx = 540 + ox * R, cy = 1220 + oy * R;
      return { v, R, lon, cx, cy, P: p => project(v, p, cx, cy, R) };
    };
  }
  const holdsBefore = {};   // filled by the timeline below
  const since = (id, u) => live - later(list.find(c => c.id === id).from + u);   // beats of real time since that moment of a chapter

  // the whole network, with a few planes on it
  function network(ctx, P, u, from, alpha, planes) {
    net.forEach((r, i) => {
      const grow = outCubic(seg(u, from + i * 0.03, from + 2 + i * 0.03)); if (!grow) return;
      const scr = r.line.map(P); arc(ctx, scr, grow, 2.6, alpha, i % 2 ? MINT : BLUE);
      if (planes && i < 14 && grow >= 1) { const f = (live * (0.07 + hash(i) * 0.05) + hash(i + 40)) % 1, [x, y, a, hidden] = at(scr, f); if (!hidden) jet(ctx, x, y, a, 64); }
    });
  }

  // Every scene below takes u: beats since its own chapter began (it may be a little under 0 or past the end, during a change).
  // Every "into" takes d: beats since the new chapter began, and the chapter being left.

  // ── opening ──
  // a plane crossing the opening picture: the one the camera goes into
  const heroAt = u => { const f = t => bend([-160, 1560], [430, 1180], [1240, 1300], t), t = (u + 1) / 11, p = f(t), q = f(t + 0.01); return [p[0], p[1], Math.atan2(q[1] - p[1], q[0] - p[0])]; };
  function openingBack(ctx, u) {
    sky(ctx, "#070a1f", "#0d1240", -live * 6); blob(ctx, 950, 260, 800, VIOLET, 0.5); blob(ctx, 60, 1100, 800, MINT, 0.35);   // brand-ok: a night sky
    const v = view(CLAT + 4, CLON - 40 + u * 4, -12), P = p => project(v, p, 540, 1700, 760);
    drawGlobe(ctx, "globe", { v, cx: 540, cy: 1700, R: 760 });
    network(ctx, P, u, 1, 0.7, true);
    jet(ctx, ...heroAt(u), 130);
  }
  function openingWords(ctx, u) {
    rise(ctx, "Your", 420, 120, MINT, seg(u, 0, 2));
    slam(ctx, 540, 660, seg(u, 0.8, 2.2), 2.6, () => hero(ctx, year, 800, 420));
    rise(ctx, "in the air", 960, 120, WHITE, seg(u, 2.6, 4.4));
    burst(ctx, 540, 660, u, 2, MINT);
  }
  const opening = (ctx, u) => { openingBack(ctx, u); openingWords(ctx, u); };
  // into the plane until it is all white, which is the paper of a boarding pass: pull back to all of them
  function intoFlights(ctx, d, prev) {
    const paper = a => faded(ctx, a, () => { ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H); });
    if (d < -0.1) {
      const u = d + prev.len, p = seg(d, -1.4, -0.1), k = Math.exp(p ** 1.7 * Math.log(26)), [x, y] = heroAt(u), e = inOut(clamp(p * 1.3));
      ctx.save(); ctx.translate(mix(x, 540, e), mix(y, 960, e)); ctx.scale(k, k); ctx.translate(-x, -y); opening(ctx, u); ctx.restore();
      paper(seg(p, 0.82, 1)); return;
    }
    const q = seg(d, -0.1, 1.3), e = outCubic(q), k = 18 ** (1 - e), first = passes[0] || { x: 540, y: 1320 };
    flightsBack(ctx);
    ctx.save(); ctx.translate(mix(540, first.x, e), mix(960, first.y, e)); ctx.scale(k, k); ctx.translate(-first.x, -first.y); passes.forEach((p, i) => resting(ctx, p, i)); ctx.restore();
    flightsWords(ctx, d);
    paper(1 - seg(q, 0, 0.3));
  }

  // ── flights: boarding passes laid out ──
  // one pass for each sector, up to 24, in a loose grid under the words, each in its own colour and naming one of the year's routes
  const routesFlown = st.network.filter(r => r.a && r.b), shown = Math.min(flown, 24);
  const cols = shown <= 1 ? 1 : shown <= 4 ? 2 : shown <= 9 ? 3 : 4, rows = Math.ceil(shown / cols), passSize = [1.7, 1.2, 0.88, 0.68][cols - 1];
  const passes = Array.from({ length: shown }, (_, i) => {
    const r = routesFlown[i % 3 === 2 ? Math.floor(hash(i + 60) * routesFlown.length) : i % Math.min(6, routesFlown.length || 1)];
    const row = Math.floor(i / cols), inRow = Math.min(cols, shown - row * cols);
    return { x: 540 + (i % cols - (inRow - 1) / 2) * (W / cols) + (hash(i * 7 + 1) - 0.5) * 14, y: 1320 + (row - (rows - 1) / 2) * (172 * passSize + 18) + (hash(i * 7 + 2) - 0.5) * 12, turn: (hash(i * 7 + 3) - 0.5) * 0.1, size: passSize, color: `hsl(${(i * 7 % 24) * 15} 85% 68%)`, words: r ? [r.a, r.b] : null, n: i + 1 };   // brand-ok: a colour for each pass
  });
  function pass(ctx, p, x, y, turn, size) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.scale(size, size);
    box(ctx, -168, -76, 348, 172, "rgba(4,6,24,.35)", 22); box(ctx, -174, -86, 348, 172, PAPER, 22);   // brand-ok: paper and its shadow on a canvas
    ctx.save(); ctx.beginPath(); chamfer(ctx, -174, -86, 348, 172, 22); ctx.clip(); ctx.fillStyle = p.color; ctx.fillRect(-174, -86, 348, 44); ctx.restore();
    text(ctx, "BOARDING PASS", -152, -55, { size: 22, align: "left", color: DARK, track: 3 });
    ctx.setLineDash([8, 8]); ctx.strokeStyle = "#8b93b0"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(92, -34); ctx.lineTo(92, 76); ctx.stroke(); ctx.setLineDash([]);   // brand-ok: the tear line
    if (p.words) {
      text(ctx, p.words[0], -152, 18, { size: fit(ctx, p.words[0], 84, 40), align: "left", color: DARK });
      airliner(ctx, lead, -40, 5, 0, 34);
      text(ctx, p.words[1], 72, 18, { size: fit(ctx, p.words[1], 84, 40), align: "right", color: DARK });
    } else text(ctx, "FLIGHT", -40, 18, { size: 44, color: DARK });
    text(ctx, year, -152, 62, { size: 24, align: "left", color: "#5a6282" });   // brand-ok: small print
    text(ctx, String(p.n).padStart(2, "0"), 72, 62, { size: 24, align: "right", color: "#5a6282" });   // brand-ok: small print
    ctx.fillStyle = DARK; for (let i = 0, at = 108; i < 9; i++) { const wide = 2 + Math.floor(hash(p.n * 11 + i) * 4); ctx.fillRect(at, -22, wide, 88); at += wide + 3; }
    ctx.restore();
  }
  const places = [...new Set(st.network.flatMap(r => [cityOf(r.a), cityOf(r.b)]))];
  const strips = Array.from({ length: 11 }, (_, row) => [`${nf(flown)} ${flown === 1 ? "sector" : "sectors"}`, ...Array.from({ length: Math.min(4, places.length) }, (_, i) => places[(row * 4 + i) % places.length])].join(" · ") + " · ");
  function flightsBack(ctx) {
    const g = ctx.createLinearGradient(0, 0, W * 0.6, H); g.addColorStop(0, "#120d4a"); g.addColorStop(0.5, INDIGO); g.addColorStop(1, BLUE);   // brand-ok: a sky in the brand's colours
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    blob(ctx, 900 + 120 * Math.sin(live * 0.5), 380, 620, VIOLET, 0.7); blob(ctx, 120, 1500 + 140 * Math.cos(live * 0.4), 700, MINT, 0.6);
    faded(ctx, 0.15, () => {   // the number of sectors and the places flown to, drifting past
      ctx.font = font(120); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = WHITE;
      strips.forEach((s, row) => {
        const wide = ctx.measureText(s).width, off = (live * 60 + hash(row) * wide) % wide;
        for (let x = row % 2 ? off - wide : -off; x < W; x += wide) ctx.fillText(s, x, 130 + row * 165);
      });
    });
  }
  function flightsWords(ctx, u, up = 0) {
    lift(ctx, up, () => {
      rise(ctx, "You flew", 340, 96, WHITE, seg(u, 0, 1.6));
      slam(ctx, 540, 560, seg(u, 0.4, 1.6), 2.6, () => hero(ctx, nf(outCubic(seg(u, 0.6, 3.8)) * flown), 720, 430));
      rise(ctx, flown === 1 ? "sector" : "sectors", 860, 110, MINT, seg(u, 2.2, 3.6));
      burst(ctx, 540, 560, u, 4, GOLD);
      const week = Math.round(flown / (st.facts.daysInYear / 7));
      if (week > 1) sticker(ctx, `About ${week} flights a week`, M, 1790, seg(u, 4.6, 5.4), MINT);
    });
  }
  const resting = (ctx, p, i) => pass(ctx, p, p.x, p.y + 5 * Math.sin(live * 1.6 + i), p.turn, p.size);
  const flights = (ctx, u) => { flightsBack(ctx); passes.forEach((p, i) => resting(ctx, p, i)); flightsWords(ctx, u); };
  // a pass folded into a paper plane, nose in the canvas direction `angle`
  function dart(ctx, x, y, angle, size, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(size, size);
    for (const [fill, pts] of [[color, [[1, 0], [-0.9, -0.75], [-0.45, 0]]], [PAPER, [[1, 0], [-0.9, 0.75], [-0.45, 0]]], [color, [[1, 0], [-0.45, 0], [-0.75, 0.24]]]]) { ctx.fillStyle = fill; ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  // each pass folds into a paper plane and flies to the globe, which opens out of the old colour
  function intoRoutes(ctx, d, prev) {
    const u = d + prev.len;
    routesScene(ctx, d);
    const R = inOut(seg(d, -1, 1.2)) * 1500, { P } = routeCam(d);
    const hole = o => chamfer(ctx, 540 - (R + o) * 0.75, 1220 - R - o, (R + o) * 1.5, (R + o) * 2, (R + o) * 0.1);
    ctx.save(); ctx.beginPath(); ctx.rect(-100, -100, W + 200, H + 200); if (R > 0) hole(0); ctx.clip("evenodd"); flightsBack(ctx); ctx.restore();
    if (R > 0 && R < 1500) for (const [off, width] of [[0, 34], [62, 18]]) { ctx.strokeStyle = brandGrad(ctx, 0, 400, W, 1900); ctx.lineWidth = width; ctx.beginPath(); hole(off); ctx.stroke(); }
    flightsWords(ctx, u, inOut(seg(u, 6.6, 7.8)));
    passes.forEach((p, i) => {
      const t0 = 6.6 + 0.7 * hash(i + 3);
      if (u < t0) { resting(ctx, p, i); return; }
      const gone = seg(u, t0 + 1.9, t0 + 2.4); if (gone >= 1) return;
      const fold = seg(u, t0, t0 + 0.5), k = inOut(seg(u, t0 + 0.3, t0 + 1.9));
      const tp = net.length ? P(net[i % net.length].line[Math.floor(hash(i) * N)]) : [540, 1220];
      const pos = k => { const x = mix(p.x, tp[0], k) - 540, y = mix(p.y, tp[1], k) - 1100, a = Math.sin(Math.PI * k) * 0.8; return [540 + x * Math.cos(a) - y * Math.sin(a), 1100 + x * Math.sin(a) + y * Math.cos(a)]; };
      const [x, y] = pos(k), [nx, ny] = pos(k + 0.01);
      if (fold < 0.5) { ctx.save(); ctx.translate(x, y); ctx.scale(1, 1 - fold * 1.9); ctx.translate(-x, -y); pass(ctx, p, x, y, p.turn * (1 - fold * 2), p.size); ctx.restore(); return; }
      faded(ctx, 1 - gone, () => {
        if (k > 0) { ctx.strokeStyle = p.color; ctx.lineCap = "round"; ctx.lineWidth = mix(8, 4, k); ctx.beginPath(); ctx.moveTo(...pos(Math.max(0, k - 0.2))); ctx.lineTo(x, y); ctx.stroke(); }
        dart(ctx, x, y, Math.atan2(ny - y, nx - x), mix(mix(20, 90, seg(fold, 0.5, 1)), 24, k), p.color);
      });
    });
  }

  // ── top routes: 4 beats to set out, then 4 for each route, the busiest last ──
  const flagOf = icao => flags.get(countryOf(icao));
  const top = st.routes.slice(0, 3).map(place).reverse(), tops = top.length, routesLen = 4 + 4 * tops;
  const frames = top.map(r => (r.line ? frameOf(r.line) : [CLAT, CLON, 900]));
  const routeCam = camera("routes", [[-1.2, CLAT, CLON - 25, 520], [2, CLAT, CLON, 700], [3.6, CLAT, CLON + 4, 740],
    ...frames.flatMap((f, i) => [[5.2 + 4 * i, ...f], [i === tops - 1 ? routesLen + 1 : 7.6 + 4 * i, ...near(f)]])]);
  const routeHolds = [[3.45, 4], ...top.map((_, i) => (i === tops - 1 ? [6.9 + 4 * i, 3] : [7.4 + 4 * i, 2]))];   // the count of routes is read first
  function routesScene(ctx, u, planeLeaves = Infinity, leave = 0) {
    const { v, R, lon, cx, cy, P } = routeCam(u), k = clamp(Math.floor((u - 4) / 4), 0, tops - 1), color = u < 4 ? MINT : RANK[tops - 1 - k];
    sky(ctx, "#070a1f", "#070a1f", clamp((lon - CLON) * -2, -90, 90)); blob(ctx, 900, 260, 820, color === GOLD ? MINT : color, 0.55); blob(ctx, 80, 1750, 760, BLUE, 0.45);   // brand-ok: a night sky
    drawGlobe(ctx, "globe", { v, cx, cy, R });
    ctx.save(); ctx.globalCompositeOperation = "screen"; blob(ctx, 540, 1800, 1100, color === GOLD ? MINT : color, 0.65); blob(ctx, 1040, 960, 720, BLUE, 0.45); ctx.restore();   // colour over the map
    network(ctx, P, u, 0.1, u < 4 ? 0.8 : mix(0.8, 0.3, seg(u, 4, 5)), u < 4);
    shade(ctx);
    lift(ctx, leave, () => rise(ctx, st.network.length > 1 ? "Where you flew most" : "Your route", 300, 60, MINT, seg(u, 0.4, 2)));
    if (u < 4) { faded(ctx, 1 - seg(u, 3.5, 4), () => { number(ctx, st.network.length, 640, 260, u - 0.4); rise(ctx, st.network.length === 1 ? "route" : "different routes", 750, 80, WHITE, seg(u, 2, 3.2)); }); return; }
    const r = top[k], w = u - 4 - k * 4, out = k < tops - 1 ? inOut(seg(w, 3.6, 4)) : 0, fly = inOut(seg(w, 0.6, 3.2)), x = tops > 1 ? 380 : M, wide = W - M - x;
    ctx.save(); ctx.translate(-1100 * out, -900 * leave); ctx.globalAlpha *= 1 - leave;
    if (tops > 1) medal(ctx, tops - k, color, since("routes", 4 + 4 * k));
    ctx.translate((1 - outExpo(seg(w, 0.15, 1.3))) * 900, 0);
    flagLine(ctx, [flagOf(r.a), r.from, "to"], x, 450, 54, wide, INK);
    flagLine(ctx, [flagOf(r.b), r.to], x, 545, 92, wide);
    sticker(ctx, count(r.n, "flight"), x, 660, seg(w, 0.9, 1.6), color);
    ctx.restore();
    if (!r.line) return;   // an airport with no known position: named, not drawn
    const line = r.line.map(P);
    faded(ctx, 1 - out, () => {
      arc(ctx, line, fly, 9, 1, brandGrad(ctx, line[0][0], line[0][1], line[N][0], line[N][1]));
      for (const [p, c] of [[line[0], MINT], [line[N], color]]) if (!p[2]) disc(ctx, p[0], p[1], 14, c);
      const [px, py, a] = at(line, fly); if (u < planeLeaves && fly > 0) jet(ctx, px, py, a, 210);
    });
  }

  // ── hours: sunrise ──
  // one box, two skies, told apart by a line at `angle` pushed `offset` from the middle; `r` rounds it into an instrument
  function twoSkies(ctx, [x, y, w, h], r, angle, offset, top, bottom, inside) {
    ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.clip();
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(angle);
    ctx.fillStyle = bottom; ctx.fillRect(-2000, offset, 4000, 2000); ctx.fillStyle = top; ctx.fillRect(-2000, -2000, 4000, 2000 + offset);
    ctx.restore(); if (inside) inside(); ctx.restore();
  }
  const SPLIT = [M, 1040, WIDE, 510], SLANT = -Math.PI / 2 + 0.16, DAY = "#8fdcff", DUSK = "#0a0e2e";   // brand-ok: a day sky and a night sky
  function dayNight(ctx, u) {
    const p = seg(u, 3.2, 4.2); if (p <= 0) return;
    const day = Math.round(st.dayMins / 60), share = st.dayMins / st.totalMins, up = outCubic(seg(u, 3.5, 5.2)), [x, y, w, h] = SPLIT;
    const sun = [x + w * 0.25, y + 190 + (1 - up) * 420, 34 + 100 * Math.sqrt(share)], moon = [x + w * 0.75, y + 190 + (1 - up) * 420, 34 + 100 * Math.sqrt(1 - share)];
    slam(ctx, x + w / 2, y + h / 2, p, 1.5, () => {
      twoSkies(ctx, SPLIT, 34, SLANT, 0, DAY, DUSK, () => {
        for (let i = 0; i < 46; i++) disc(ctx, x + w * (0.56 + 0.42 * hash(i)), y + h * hash(i + 90), 1.5 + 2.5 * hash(i + 7) * (0.6 + 0.4 * Math.sin(live * 2 + i)), "rgba(255,255,255,.8)");   // brand-ok: stars
        ctx.save(); ctx.translate(sun[0], sun[1]); ctx.rotate(live * 0.3); ctx.strokeStyle = GOLD; ctx.lineWidth = 12; ctx.lineCap = "round";
        for (let i = 0; i < 12; i++) { ctx.rotate(TAU / 12); ctx.beginPath(); ctx.moveTo(sun[2] + 18, 0); ctx.lineTo(sun[2] + 44, 0); ctx.stroke(); }
        ctx.restore(); disc(ctx, ...sun, GOLD);
        const [mx, my, mr] = moon; ctx.save(); ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.clip(); disc(ctx, mx, my, mr, "#f1f3ff"); disc(ctx, mx + mr * 0.5, my - mr * 0.3, mr * 0.9, DUSK); ctx.restore();   // brand-ok: moonlight
        text(ctx, nf(day * up), x + w * 0.25, y + h - 90, { size: 92, color: DARK }); text(ctx, "day", x + w * 0.25, y + h - 32, { size: 50, color: DARK });
        text(ctx, nf((hours - day) * up), x + w * 0.75, y + h - 90, { size: 92, color: WHITE }); text(ctx, "night", x + w * 0.75, y + h - 32, { size: 50, color: WHITE });
      });
    });
  }
  function hoursScene(ctx, u) {
    const up = outCubic(seg(u, 0, 8));
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#0b0f3a"); g.addColorStop(0.45, INDIGO); g.addColorStop(0.72, BLUE); g.addColorStop(1, MINT);   // brand-ok: a sunrise in the brand's colours
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); stars(ctx, 0, -40 * up, 0.5 * (1 - up));
    const sy = mix(1900, 1530, up);
    ctx.save(); ctx.translate(540, sy); ctx.rotate(live * 0.05); ctx.fillStyle = WHITE; ctx.globalAlpha *= 0.07;
    for (let i = 0; i < 16; i++) { ctx.rotate(TAU / 16); ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 1600, -0.09, 0.09); ctx.fill(); }
    ctx.restore();
    blob(ctx, 540, sy, 620 + 60 * pulse(live), MINT, 0.9); blob(ctx, 540, sy, 380, GOLD, 0.85); blob(ctx, 540, sy, 220, WHITE, 0.9);
    drawGlobe(ctx, "globe", { v: view(-22, 90 + live * 1.2, -8), cx: 540, cy: 2640, R: 1000, night: 1 - up * 0.6 });
    lift(ctx, inOut(seg(u, 7, 8.4)), () => {
      rise(ctx, "You spent", 390, 80, WHITE, seg(u, -0.2, 1));
      slam(ctx, 540, 640, seg(u, 0, 1), 2.6, () => hero(ctx, nf(outCubic(seg(u, 0, 3)) * hours), 800, 430));
      rise(ctx, `${hours === 1 ? "hour" : "hours"} in the air`, 950, 92, GOLD, seg(u, 1.2, 2.8));
      burst(ctx, 540, 640, u, 3, WHITE);
      if (u < 7) dayNight(ctx, u);
      if (st.facts.blockDays >= 1) faded(ctx, 1 - seg(u, 7, 7.4), () => sticker(ctx, `That's ${count(st.facts.blockDays, "full day")} up there`, M, 1650, seg(u, 4.8, 5.6), WHITE));
    });
  }
  // the camera chases the busiest route's plane up into the sunrise: its trail widens until it is the whole sky
  function intoHours(ctx, d, prev) {
    const left = prev.len - 0.8, line = top.at(-1).line, scr = line && line.map(routeCam(left).P), from = scr ? at(scr, 1) : [540, 1100, -Math.PI / 2];
    routesScene(ctx, d + prev.len, left, inOut(seg(d, -1, -0.4)));
    if (d < -0.8) return;
    const p = seg(d, -0.8, 1.2), x = mix(from[0], 540, inOut(clamp(p * 2))), y = mix(from[1], -1100, inOut(p)), half = mix(3, 1500, p ** 2);
    const wedge = () => { ctx.beginPath(); ctx.moveTo(x - half, y); ctx.lineTo(x + half, y); ctx.lineTo(x + half * 2.4, H + 100); ctx.lineTo(x - half * 2.4, H + 100); ctx.closePath(); };
    ctx.save(); wedge(); ctx.clip(); hoursScene(ctx, d); ctx.restore();
    wedge(); ctx.strokeStyle = brandGrad(ctx, x - half, y, x + half, H); ctx.lineWidth = 22; ctx.lineJoin = "round"; ctx.stroke();
    const turn = Math.atan2(Math.sin(-Math.PI / 2 - from[2]), Math.cos(-Math.PI / 2 - from[2]));   // the short way round to straight up
    jet(ctx, x, y, from[2] + turn * inOut(clamp(p * 3)), mix(210, 900, p));
  }

  // ── pilot flying ──
  // a square flight display in the style of the type flown most, banking and pitching all the way through
  const DIAL = [120, 1040, 840, 840], screen = pfdStyle(lead), zoom = DIAL[2] / 800;
  const attitude = () => [0.42 * Math.sin(live * 1.15), 80 * Math.sin(live * 0.8 + 1)];   // [bank, pixels the horizon sits low]
  const pfCentre = () => [0, 1].map(i => DIAL[i] + PFD[screen].centre[i] * zoom);
  function horizon(ctx) {
    const [bank, pitch] = attitude(), climb = Math.cos(live * 0.8 + 1);   // nose up: higher and slower
    ctx.save(); ctx.translate(DIAL[0], DIAL[1]); ctx.scale(zoom, zoom);
    drawPfd(ctx, screen, { bank, pitch, speed: 282 + 10 * climb, alt: 35000 - 240 * climb, hdg: 285 + 20 * Math.cos(live * 1.15) });
    ctx.restore();
  }
  function pfBack(ctx) { sky(ctx, "#0a0e33", "#241464", live * 4); blob(ctx, 60, 300, 700, MINT, 0.3); blob(ctx, 1020, 900, 760, VIOLET, 0.45); }   // brand-ok: a night sky
  function pfWords(ctx, u) {
    number(ctx, st.pf, 480, 300, u, MINT); rise(ctx, `${st.pf === 1 ? "sector" : "sectors"} as pilot flying`, 580, 60, WHITE, seg(u, 0.8, 2.2));
    number(ctx, st.pm, 880, 300, u - 1.2, BLUE); rise(ctx, "as pilot monitoring", 980, 60, WHITE, seg(u, 2, 3.4));
  }
  const pf = (ctx, u) => { pfBack(ctx); pfWords(ctx, u); horizon(ctx); };
  // the day and night card spins round into the flight display, and the sun becomes its bank pointer
  function intoPf(ctx, d, prev) {
    hoursScene(ctx, d + prev.len);
    faded(ctx, inOut(seg(d, -0.8, 0.8)), () => pfBack(ctx));
    pfWords(ctx, d);
    const p = inOut(seg(d, -0.55, 0.8)), [a, pitch] = attitude(), { sky: up, ground, r } = PFD[screen], box4 = SPLIT.map((v, i) => mix(v, DIAL[i], p)), color = (from, to) => `rgb(${[1, 3, 5].map(i => Math.round(mix(parseInt(from.slice(i, i + 2), 16), parseInt(to.slice(i, i + 2), 16), p)))})`;   // brand-ok: one sky turning into the other
    const cx = box4[0] + box4[2] / 2, cy = box4[1] + box4[3] / 2;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(TAU * p); ctx.translate(-cx, -cy);
    twoSkies(ctx, box4, mix(34, 12, p), mix(SLANT, a, p), pitch * p, color(DAY, up), color(DUSK, ground));
    ctx.restore();
    faded(ctx, 1 - seg(d, -1, -0.55), () => dayNight(ctx, 8));
    faded(ctx, seg(d, 0.3, 1), () => horizon(ctx));
    const [mx, my] = pfCentre(), reach = (r - 18) * zoom, to = [mx + reach * Math.sin(a), my - reach * Math.cos(a)], sun = [SPLIT[0] + SPLIT[2] * 0.25, SPLIT[1] + 190];
    faded(ctx, seg(d, -0.75, -0.55) * (1 - seg(d, 0.8, 1)), () => disc(ctx, mix(sun[0], to[0], p), mix(sun[1], to[1], p) - 260 * Math.sin(Math.PI * p), mix(34 + 100 * Math.sqrt(st.dayMins / st.totalMins), 18, p), GOLD));
  }

  // ── longest and shortest: the music takes a breath ──
  const two = !!st.longest && st.shortest.km < st.longest.km - 1;
  const ends = r => {   // kept in the direction it was flown
    const same = cityOf(r.a) === cityOf(r.b);
    return { ...r, line: lineOf(getCoords(r.a), getCoords(r.b)), from: same ? r.a : cityOf(r.a), to: same ? r.b : cityOf(r.b) };
  };
  const long = st.longest && ends(st.longest), short = two ? ends(st.shortest) : long;
  const farCam = long && camera("far", [[-1.2, CLAT, CLON - 20, 520], [1.6, ...frameOf(long.line)],
    ...(two ? [[4, ...near(frameOf(long.line))], [5.4, ...frameOf(short.line)], [9.6, ...near(frameOf(short.line))]] : [[6, ...near(frameOf(long.line))]])]);
  function farScene(ctx, u, leave = 0, routeGone = false) {
    const { v, R, lon, cx, cy, P } = farCam(u), late = two && u >= 4.4, r = late ? short : long, w = late ? u - 4.4 : u;
    sky(ctx, "#070a1f", "#0b0c2e", clamp((lon - CLON) * -2, -90, 90)); blob(ctx, 900, 300, 820, VIOLET, 0.55); blob(ctx, 80, 1750, 760, MINT, 0.3);   // brand-ok: a night sky
    drawGlobe(ctx, "globe", { v, cx, cy, R });
    shade(ctx);
    const out = two && !late ? inOut(seg(u, 3.9, 4.4)) : leave;
    lift(ctx, out, () => {
      rise(ctx, two ? (late ? "Your shortest flight" : "Your longest flight") : "Your flight", 300, 60, MINT, seg(w, 0.1, 1.4));
      flagLine(ctx, [flagOf(r.a), r.from, "to", flagOf(r.b), r.to], M, 400, 66, WIDE, WHITE, seg(w, 0.4, 1.8));
      slam(ctx, 540, 520, seg(w, 0.8, 1.7), 2.2, () => hero(ctx, r.mins ? hm(r.mins) : `${nf(r.km)} km`, 570, 140));
      if (r.mins) rise(ctx, `${nf(r.km)} km`, 660, 56, SOFT, seg(w, 1.4, 2.4));
    });
    if (routeGone) return;   // the route has left to become the months
    const line = r.line.map(P), fly = inOut(seg(w, late ? 0.6 : 1, late ? 2.4 : 3.4));
    faded(ctx, two && !late ? 1 - out : 1, () => {
      arc(ctx, line, fly, 9, 1, brandGrad(ctx, line[0][0], line[0][1], line[N][0], line[N][1]));
      disc(ctx, line[0][0], line[0][1], 14, MINT); if (fly >= 1) disc(ctx, line[N][0], line[N][1], 14, VIOLET);
      const [x, y, a] = at(line, fly); if (fly > 0) jet(ctx, x, y, a, 210);
    });
  }
  // into the middle of the flight display, which opens onto the longest flight
  function intoFar(ctx, d, prev) {
    const p = seg(d, -1, 0.6), k = 1 + 5 * p ** 2, [cx, cy] = pfCentre(), x = mix(cx, 540, inOut(p)), y = mix(cy, 960, inOut(p));
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-cx, -cy);
    pfBack(ctx); lift(ctx, inOut(seg(d, -1, -0.3)), () => pfWords(ctx, d + prev.len)); horizon(ctx);
    ctx.restore();
    const q = seg(d, -0.7, 0.8); if (q <= 0) return;
    const r = 14 * 175 ** (q ** 1.3), near = 1 + 0.25 * (1 - outCubic(q)), hole = () => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); };
    ctx.save(); hole(); ctx.clip(); ctx.translate(x, y); ctx.scale(near, near); ctx.translate(-x, -y); farScene(ctx, d); ctx.restore();
    hole(); ctx.strokeStyle = GOLD; ctx.lineWidth = 10 + 16 * q; ctx.stroke();
  }

  // ── months: the more hours, the hotter ──
  const hrs = st.months.map(m => m / 60), most = Math.max(...hrs), best = hrs.indexOf(most);
  const tile = i => [M + (i % 3) * ((WIDE - 28) / 3 + 14), 720 + Math.floor(i / 3) * 250, (WIDE - 28) / 3, 236];
  const monthsBack = ctx => { sky(ctx, "#0a0c30", "#2a1670", -live * 3); blob(ctx, 1000, 250, 700, GOLD, 0.25); blob(ctx, 80, 1800, 800, BLUE, 0.4); };   // brand-ok: a night sky
  function oneTile(ctx, u, i, p = seg(u, -0.2 + i * 0.09, 0.6 + i * 0.09)) {
    if (p <= 0) return;
    const [x, y, w, h] = tile(i), grow = inOut(seg(u, 0.4 + i * 0.09, 2 + i * 0.09)), hot = grow * hrs[i] / most, ink = hot > 0.75 ? DARK : WHITE;
    ctx.save(); ctx.translate(0, y + h / 2); ctx.scale(1, back(p)); ctx.translate(0, -y - h / 2);
    box(ctx, x, y, w, h, heat(hot));
    if (i === best && u > 3) { ctx.strokeStyle = WHITE; ctx.lineWidth = 8; ctx.beginPath(); chamfer(ctx, x - 6, y - 6, w + 12, h + 12, 28); ctx.stroke(); }
    text(ctx, MONTHS[i], x + 24, y + 62, { size: fit(ctx, MONTHS[i], w - 48, 42), align: "left", color: ink });
    text(ctx, nf(hrs[i] * grow), x + 22, y + 192, { size: fit(ctx, nf(hrs[i]), w - 44, 112), align: "left", color: ink });
    ctx.restore();
  }
  // the busiest month has its moment: it steps forward while the others step back
  const party = () => since("months", 6.9);   // under 0 before it
  // then it thumps three times, before the camera dives in
  const thump = t => (t > 1.2 && t < 4.8 ? Math.sin(Math.PI * ((t - 1.2) / 1.2 % 1)) ** 2 : 0);
  const bestRect = () => { const [x, y, w, h] = tile(best), k = 1 + 0.45 * back(seg(party(), 0, 1.1)) + 0.22 * thump(party()); return [x + w / 2 - w * k / 2, y + h / 2 - h * k / 2, w * k, h * k]; };
  function tiles(ctx, u) {
    const t = party();
    for (let i = 0; i < 12; i++) if (i !== best) faded(ctx, 1 - 0.65 * seg(t, 0, 0.8), () => oneTile(ctx, u, i));
    if (t <= 0) { oneTile(ctx, u, best); return; }
    const [bx, by, bw, bh] = bestRect(), [x, y, w, h] = tile(best), cx = x + w / 2, cy = y + h / 2;
    faded(ctx, seg(t, 0, 0.8) * 0.3, () => { ctx.translate(cx, cy); ctx.rotate(live * 0.25); ctx.fillStyle = GOLD; for (let i = 0; i < 12; i++) { ctx.rotate(TAU / 12); ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 720, -0.09, 0.09); ctx.fill(); } });
    ctx.save(); ctx.translate(cx, cy); ctx.scale(bw / w, bh / h); ctx.translate(-cx, -cy);
    oneTile(ctx, u, best);
    ctx.beginPath(); chamfer(ctx, x, y, w, h, 24); ctx.clip();
    const sweep = x - 120 + ((t * 0.6) % 1.6) * (w + 320); ctx.fillStyle = "rgba(255,255,255,.45)"; ctx.beginPath(); ctx.moveTo(sweep, y); ctx.lineTo(sweep + 46, y); ctx.lineTo(sweep - 30, y + h); ctx.lineTo(sweep - 76, y + h); ctx.fill();   // brand-ok: light across the tile
    ctx.restore();
    burst(ctx, cx, cy, t, 0.3, GOLD); burst(ctx, cx, cy, t, 1.4, WHITE);
    for (let i = 0; i < 3; i++) {   // a ring off every thump
      const q = seg(t, 1.8 + i * 1.2, 2.8 + i * 1.2), g = q * 200;
      if (q > 0 && q < 1) faded(ctx, 1 - q, () => { ctx.strokeStyle = i % 2 ? WHITE : GOLD; ctx.lineWidth = 22 * (1 - q) + 4; ctx.beginPath(); chamfer(ctx, bx - g, by - g, bw + 2 * g, bh + 2 * g, 44); ctx.stroke(); });
    }
    for (let i = 0; i < 16; i++) {   // small stars twinkling round it
      const a = i / 16 * TAU + hash(i), px = cx + Math.cos(a) * (bw * 0.56 + hash(i + 7) * 90), py = cy + Math.sin(a) * (bh * 0.56 + hash(i + 9) * 90), s = 24 * Math.max(0, Math.sin(live * 2.2 + i * 1.9)) * seg(t, 0.4, 1);
      ctx.fillStyle = i % 2 ? WHITE : GOLD; ctx.beginPath(); ctx.moveTo(px, py - s); ctx.quadraticCurveTo(px, py, px + s, py); ctx.quadraticCurveTo(px, py, px, py + s); ctx.quadraticCurveTo(px, py, px - s, py); ctx.quadraticCurveTo(px, py, px, py - s); ctx.fill();
    }
  }
  function monthsWords(ctx, u) {
    rise(ctx, "Your busiest month", 300, 60, MINT, seg(u, 0.2, 1.6));
    slam(ctx, 540, 450, seg(u, 0.8, 1.8), 2.2, () => hero(ctx, MONTHS[best], 520, 210));
    rise(ctx, count(most, "hour"), 630, 70, WHITE, seg(u, 1.8, 3));
  }
  const months = (ctx, u) => { monthsBack(ctx); monthsWords(ctx, u); tiles(ctx, u); };
  // the arrival sends out a ripple, and the ripple flips the months in
  function intoMonths(ctx, d, prev) {
    farScene(ctx, d + prev.len, inOut(seg(d, -1, -0.3)));
    const [ox, oy] = farCam(prev.len - 1).P(short.line[N]), R = seg(d, -0.9, 0.9) ** 1.4 * 2400;
    if (R <= 0) return;
    ctx.save(); ctx.beginPath(); ctx.arc(ox, oy, R, 0, TAU); ctx.clip(); monthsBack(ctx); ctx.restore();
    for (let i = 0; i < 3; i++) { const r = R - i * 110; if (r > 0 && r < 2300) faded(ctx, 1 - r / 2400, () => { ctx.strokeStyle = i ? WHITE : MINT; ctx.lineWidth = 20 - 6 * i; ctx.beginPath(); ctx.arc(ox, oy, r, 0, TAU); ctx.stroke(); }); }
    monthsWords(ctx, d);
    for (let i = 0; i < 12; i++) {
      const [x, y, w, h] = tile(i), t0 = -0.9 + 1.8 * (Math.hypot(x + w / 2 - ox, y + h / 2 - oy) / 2400) ** (1 / 1.4), q = seg(d, t0, t0 + 0.7); if (q <= 0) continue;
      ctx.save(); ctx.translate(x + w / 2, 0); ctx.scale(Math.max(0.02, back(q)), 1); ctx.translate(-x - w / 2, 0); oneTile(ctx, d, i, 1); ctx.restore();
    }
  }

  // ── away from home ──
  const lands = st.away.countries.map(c => c.name), ports = st.away.airports;
  const awayCam = u => { const v = view(CLAT + 6, CLON - 8 + u * 1.3, -10); return { v, P: p => project(v, p, 540, 1050, 340) }; };
  let laid = null;   // the countries with their flags, in two or three columns under the globe
  function countries(ctx) {
    if (laid) return laid;
    const cols3 = lands.length > 16 ? 3 : 2, rows = cols3 === 3 ? 9 : 8, over = lands.length > cols3 * rows, list = over ? lands.slice(0, cols3 * rows - 1) : lands;
    const wide = (WIDE - 30 * (cols3 - 1)) / cols3, tall = Math.min(52, 364 / Math.max(1, Math.ceil((over ? cols3 * rows : list.length) / cols3))), max = Math.min(38, tall * 0.8);
    const spot = i => [M + (i % cols3) * (wide + 30), 1562 + Math.floor(i / cols3) * tall];
    laid = list.map((s, i) => { const flag = flags.get(s), f = fit(ctx, s, wide, 100); return { s, flag, size: Math.min(max, wide / (wide / f + (flag ? 1.85 : 0))), at: spot(i) }; });
    if (over) laid.push({ s: `and ${lands.length - list.length} more`, size: max, at: spot(cols3 * rows - 1) });
    return laid;
  }
  // every airport, in three columns over the globe that roll for ever, each the other way to the one beside it
  const codes = st.away.codes, ROW = 84;
  function airportList(ctx, u) {
    const across = outCubic(seg(u, 5, 5.5)), open = inOut(seg(u, 5.4, 6.2)); if (across <= 0 || !codes.length) return;
    const [x, y, w, h] = [M, 730, WIDE, 640], col = w / 3, run = Math.max(0, since("away", 5.4)), tall = mix(8, h, open), top0 = y + (h - tall) / 2;
    const speed = clamp(codes.length / 3 * ROW / 14, 55, 120);   // shortcut: pixels a beat; past about 90 airports not every one comes round before the chapter ends
    const rolled = run * speed + 1100 * outCubic(clamp(run / 3));   // fast at first, like a departure board, then steady
    box(ctx, 540 - w * across / 2, top0, w * across, tall, "rgba(7,10,31,.44)", 40);   // brand-ok: a see-through panel over the globe
    faded(ctx, 1 - seg(u, 6, 6.8), () => { ctx.fillStyle = MINT; for (const edge of [top0, top0 + tall - 6]) ctx.fillRect(540 - w * across / 2 + 40, edge, Math.max(0, w * across - 80), 6); });
    if (open <= 0) return;
    ctx.save(); ctx.beginPath(); ctx.rect(x, top0 + 12, w, Math.max(0, tall - 24)); ctx.clip();
    for (let c = 0; c < 3; c++) {
      const own = codes.filter((_, i) => i % 3 === c), mine = own.length ? own : codes, row = Math.max(ROW, h / mine.length), loop = mine.length * row, move = rolled * (c % 2 ? 1 : -1);
      for (let i = 0, top = y + ((move % loop) + loop) % loop - loop; top < y + h; i++, top += row) {   // rows spread out when there are few, so none shows twice
        if (top + row < y) continue;
        const code = mine[i % mine.length], name = cityOf(code), mid = x + col * (c + 0.5);
        text(ctx, code, mid, top + 40, { size: 36, color: MINT });
        if (name !== code) text(ctx, name, mid, top + 72, { size: fit(ctx, name, col - 28, 28) });
      }
    }
    ctx.restore();
  }
  const awayBack = ctx => { sky(ctx, "#070a1f", "#0e1a52", -live * 3); blob(ctx, 540, 1050, 700, BLUE, 0.6); blob(ctx, 1000, 200, 600, MINT, 0.3); };   // brand-ok: a night sky
  function awayScene(ctx, u, up = 0) {
    const { v, P } = awayCam(u), shown = seg(u, 1, 6);
    awayBack(ctx);
    drawGlobe(ctx, "globe", { v, cx: 540, cy: 1050, R: 340 });
    network(ctx, P, u, 0.2, 0.45, true);
    spots.forEach((s, i) => {
      const p = P(s), n = shown * spots.length - i; if (p[2] || n <= 0) return;
      disc(ctx, p[0], p[1], 10, MINT);
      const ring = clamp(n / 4); if (ring < 1) faded(ctx, 1 - ring, () => { ctx.strokeStyle = MINT; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(p[0], p[1], 10 + ring * 56, 0, TAU); ctx.stroke(); });
    });
    lift(ctx, up, () => {
      airportList(ctx, u);
      const first = ports || lands.length, where = lands.length === 1 ? "country" : "countries";
      rise(ctx, ports ? "You landed at" : "You landed in", 300, 70, WHITE, seg(u, 0.6, 2));
      number(ctx, first, 520, 240, u - 1);
      rise(ctx, ports ? (ports === 1 ? "airport" : "airports") : where, 640, 80, MINT, seg(u, 2, 3.2));
      sticker(ctx, ports && lands.length ? `in ${lands.length} ${where}` : "away from home", M, 1452, seg(u, 3.4, 4.2), GOLD);
      const list = countries(ctx), gap = Math.min(0.22, 3.6 / Math.max(1, list.length));
      list.forEach(({ s, flag, size: sz, at: [x, y] }, i) => {
        slam(ctx, x + 200, y - sz * 0.36, seg(u, 4 + i * gap, 4.6 + i * gap), 2.4, () => {
          if (flag) ctx.drawImage(flag, x, y - sz * 0.89, sz * 1.42, sz * 0.95);
          text(ctx, s, x + (flag ? sz * 1.85 : 0), y, { size: sz, align: "left" });
        });
      });
    });
  }
  // the busiest month rounds off and turns over like a coin, and its other side is the globe
  function intoAway(ctx, d, prev) {
    const u = d + prev.len, p = inOut(seg(d, -1, 0.6)), [bx, by, bw, bh] = bestRect();
    monthsBack(ctx); faded(ctx, inOut(seg(d, -0.7, 0.4)), () => awayBack(ctx));
    lift(ctx, inOut(seg(d, -1, -0.4)), () => monthsWords(ctx, u));
    faded(ctx, 0.35 * (1 - seg(d, -1, -0.5)), () => { for (let i = 0; i < 12; i++) if (i !== best) oneTile(ctx, u, i); });
    const cx = mix(bx + bw / 2, 540, p), cy = mix(by + bh / 2, 1050, p), w = mix(bw, 680, p), h = mix(bh, 680, p);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(Math.max(0.03, Math.abs(Math.cos(Math.PI * p))), 1);
    if (p < 0.5) {
      ctx.fillStyle = heat(1); ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, mix(24, Math.min(w, h) / 2, p * 2)); ctx.fill();
      faded(ctx, 1 - p * 2, () => { text(ctx, MONTHS[best], 0, -20, { size: fit(ctx, MONTHS[best], w - 60, 66), color: DARK }); text(ctx, nf(hrs[best]), 0, 120, { size: fit(ctx, nf(hrs[best]), w - 60, 150), color: DARK }); });
    } else {
      ctx.scale(w / 680, h / 680); ctx.translate(-540, -1050);
      drawGlobe(ctx, "globe", { v: awayCam(d).v, cx: 540, cy: 1050, R: 340 });
      faded(ctx, 1 - seg(p, 0.55, 0.95), () => disc(ctx, 540, 1050, 340, heat(1)));
    }
    ctx.restore();
    faded(ctx, seg(d, 0.3, 0.8), () => awayScene(ctx, d));
  }

  // ── passengers ──
  const paxBack = ctx => { ctx.fillStyle = NIGHT; ctx.fillRect(0, 0, W, H); stars(ctx, live * 3, 0, 0.6); blob(ctx, 1000, 100, 560, VIOLET, 0.55); blob(ctx, 60, 300, 380, MINT, 0.25); };
  const KINDS = ["people", "fathers", "mothers", "aunties", "uncles", "newborns", "grandparents", "sons", "daughters", "cousins", "best friends"];
  const ROLL = 3, EACH = 1.2, SAFE = ROLL + EACH * (KINDS.length - 1);   // beats: the roll starts, how long each is there, and SAFELY takes the screen
  // "people" rolls on into everyone they also are: each one moves up, stops long enough to be read, and moves on
  function kinds(ctx, u) {
    const y = 672, word = (s, dy, a, size) => faded(ctx, a, () => text(ctx, s, M, y + dy, { size: fit(ctx, s, WIDE, size), align: "left", color: MINT }));
    if (st.pax.total === 1) { word("person", 0, 1, 90); return; }
    const f = clamp((u - ROLL) / EACH, 0, KINDS.length - 1), n = Math.floor(f), pos = n + inOut(clamp((f - n) / 0.4));
    ctx.save(); ctx.beginPath(); ctx.rect(0, y - 118, W, 223); ctx.clip();   // under the number's comma
    for (let i = Math.max(0, Math.floor(pos) - 1); i <= Math.min(KINDS.length - 1, Math.floor(pos) + 2); i++) {
      const off = i - pos, near = clamp(1 - Math.abs(off));
      word(KINDS[i], off * 85, 0.22 + 0.78 * near, mix(48, 90, near));
    }
    ctx.restore();
  }
  // SAFELY, bold, and the line under it: [left, right, height]
  const safeLine = (ctx, y, size) => { ctx.font = font(size); const half = ctx.measureText("SAFELY").width / 2 + size / 8; return [540 - half, 540 + half, y + size * 0.23]; };
  function safeWord(ctx, y, size) {
    const k = 1 + 0.03 * pulse(live);
    ctx.save(); ctx.translate(540, y); ctx.scale(k, k); ctx.font = font(size); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.lineJoin = "round";
    ctx.shadowColor = DARK; ctx.shadowBlur = 24; ctx.fillStyle = ctx.strokeStyle = WHITE; ctx.lineWidth = size * 0.065;   // the outline makes it bold in every font
    ctx.strokeText("SAFELY", 0, 0); ctx.shadowBlur = 0; ctx.fillText("SAFELY", 0, 0); ctx.restore();
  }
  const underline = (ctx, x0, to, y, width, color) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(to, y); ctx.stroke(); };
  // "enough to fill ..." turns into the news that they all got there, and SAFELY is stamped in with a plane landing under it
  function arrival(ctx, u, enough) {
    if (u >= SAFE) return;   // the word has its own screen now
    const t = SAFE - 8, y = 1862, size = 128, [x0, x1, line] = safeLine(ctx, y, size);
    flip(ctx, enough, "and they've all arrived", 1750, seg(u, t - 1, t + 0.5));
    slam(ctx, 540, y - 44, seg(u, t + 0.8, t + 1.6), 3.2, () => safeWord(ctx, y, size));
    burst(ctx, 540, y - 44, u, t + 1.8, MINT);
    const come = seg(u, t + 0.6, t + 1.4), roll = outCubic(seg(u, t + 1.4, t + 3.2)), to = mix(x0, x1, roll);
    if (roll > 0) underline(ctx, x0, to, line, 14, brandGrad(ctx, x0, line, x1, line));
    if (come > 0) jet(ctx, roll > 0 ? to : mix(x0 - 280, x0, come), roll > 0 ? line : line - 170 * (1 - come) ** 2, roll > 0 ? 0 : 0.55 * (1 - come), 92);
  }
  // the news alone: a blank screen in the brand's colours opens out of the word, which grows to fill it
  const SAFE_Y = 1030, safeSize = ctx => fit(ctx, "SAFELY", 830, 300);
  function safeScreen(ctx, q) {
    const p = inOut(seg(q, 0, 1.4)), big = safeSize(ctx), y = mix(1862, SAFE_Y, p), size = mix(128, big, p), [x0, x1, line] = safeLine(ctx, y, size);
    const gone = seg(q, 6, 7.4); if (gone < 1) {   // the screen flies off the top, leaving the cabin plane
      ctx.save(); ctx.translate(0, -3400 * gone ** 2);
      const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, MINT); g.addColorStop(0.5, BLUE); g.addColorStop(1, VIOLET);
      const R = p * 2400, c = y - size * 0.35;
      ctx.fillStyle = g; ctx.beginPath(); chamfer(ctx, 540 - R * 0.75, c - R, R * 1.5, R * 2, R * 0.1); ctx.fill();
      safeWord(ctx, y, size); underline(ctx, x0, x1, line, mix(14, 26, p), WHITE);
      ctx.restore();
    }
    burst(ctx, 540, y - size * 0.35, q, 1.3, WHITE);
    if (q < 5.5) jet(ctx, x1, line, 0, mix(92, 130, p));
  }
  // the little plane runs off the end of the line, swings round below and climbs into the middle, growing into the cabin plane
  const takeOff = (ctx, q) => k => {
    const [, x1, line] = safeLine(ctx, SAFE_Y, safeSize(ctx)), s = seg(q, 5.5, 7.5), path = t => cubic([x1, line], [x1 + 260, line], [W / 2, 1900], [W / 2, 960], t);
    const t = inOut(s), [x, y] = path(t), a = path(clamp(t - 0.01)), b = path(clamp(t - 0.01) + 0.01), k0 = jetScale(lead, 130);
    return { x, y, turn: Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2, k: k0 * (k / k0) ** (t ** 1.6), words: 1 };
  };
  // the picture of the jumbo jets waits through the roll; the cabin plane's own story starts once it is in the middle
  const paxTime = u => (u < ROLL ? u / 16 * 10 : u < SAFE + 5.5 ? ROLL / 16 * 10 : clamp(3.5 + (u - SAFE - 7.5) / 16 * 10, 3.5, 10));
  const paxSays = ctx => (s, y, sz) => text(ctx, s, W / 2, y, { size: fit(ctx, s, WIDE, sz) });
  function paxLayer(ctx, u) {
    const q = u - SAFE;
    if (q < 1.5) {
      rise(ctx, "You've flown", 240, 76, WHITE, seg(u, 0, 1.2));
      number(ctx, st.pax.total, 500, 260, u);
      faded(ctx, seg(u, 1.4, 2), () => kinds(ctx, u));
      rise(ctx, `in ${year}`, 832, 60, WHITE, seg(u, 1.8, 2.8));
    }
    if (q >= 5.5) safeScreen(ctx, q);   // behind the plane that is taking off
    passengers(ctx, paxTime(u), st.pax.total, Math.round(st.pax.avgSector), lead, paxSays(ctx), enough => arrival(ctx, u, enough), q >= 5.5 && q < 7.5 ? takeOff(ctx, q) : undefined);
    if (q >= 0 && q < 5.5) safeScreen(ctx, q);
    if (q >= 5.5 && q < 6.1) { const at = takeOff(ctx, q)(1); faded(ctx, 1 - seg(q, 5.5, 6.1), () => jet(ctx, at.x, at.y, at.turn - Math.PI / 2, 130)); }
  }
  const pax = (ctx, u) => { paxBack(ctx); paxLayer(ctx, u); };
  // a plane takes off from the globe towards you, and becomes the jumbo jets
  function intoPax(ctx, d, prev) {
    awayScene(ctx, d + prev.len, inOut(seg(d, -1, -0.2)));
    faded(ctx, inOut(seg(d, -0.7, 0)), () => paxBack(ctx));
    paxLayer(ctx, d);
    if (d > 0) return;
    const p = seg(d, -1, 0), [px, py, hidden] = awayCam(d + prev.len).P(pins[0]), from = hidden ? [540, 1050] : [px, py];
    const path = t => bend(from, [540, 1800], [540, 1235], t), q = path(inOut(p)), n = path(inOut(p) + 0.01);
    drawJet(ctx, "B744", q[0], q[1], Math.atan2(n[1] - q[1], n[0] - q[0]), mix(0.3, 600 / 76, p ** 1.6), live);   // 600 / 76: the size the jumbos start from
  }

  // ── aircraft ──
  const types = st.types.slice(0, 4), slot = fleetSlot(types);
  const stood = st.pax.sectors ? 1 : undefined;   // after the passengers, the first jet is the one from the cabin
  const fleetBack = ctx => {
    sky(ctx, "#060a24", "#101a58", -live * 4); blob(ctx, 120, 600, 760, MINT, 0.22); blob(ctx, 1000, 1500, 800, INDIGO, 0.5);   // brand-ok: a night sky
    ctx.save(); ctx.globalAlpha *= 0.16; ctx.strokeStyle = WHITE; ctx.lineWidth = 3; ctx.lineCap = "round";   // air rushing past
    for (let i = 0; i < 16; i++) { const x = hash(i) * W, y = (hash(i + 3) * H + live * (260 + hash(i + 5) * 260)) % (H + 200) - 100; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 60 + 90 * hash(i + 7)); ctx.stroke(); }
    ctx.restore();
  };
  function fleetLayer(ctx, u, parked = stood) {
    fleet(ctx, clamp((u + 1) / 9 * 5.5, 0, 5.5), types, (s, y, sz) => rise(ctx, "Your aircraft", y, sz, WHITE, seg(u, -0.6, 1)), parked);
  }
  const aircraftScene = (ctx, u) => { fleetBack(ctx); fleetLayer(ctx, u); };
  // the full cabin shrinks, dips and climbs to the head of the formation, the other types coming up behind it
  function intoFleet(ctx, d) {
    paxBack(ctx);
    faded(ctx, inOut(seg(d, -1, 0.2)), () => fleetBack(ctx));
    fleetLayer(ctx, d, seg(d, 1.2, 1.5));
    const m = inOut(seg(d, -1, 1.4)), pose = k => { const [x, y] = bend([W / 2, 960], [slot.x, 1900], [slot.x, slot.y], m); return { x, y, turn: 0.25 * Math.sin(Math.PI * m), k: k * (slot.k / k) ** Math.min(1, m * 1.4), words: 1 - seg(d, -1, -0.6) }; };
    faded(ctx, 1 - seg(d, 1.35, 1.6), () => passengers(ctx, 10, st.pax.total, Math.round(st.pax.avgSector), lead, paxSays(ctx), () => {}, pose));
  }

  // ── distance ──
  const { laps, moonTrips } = st.facts, ringStep = Math.min(0.022, 0.36 / Math.max(laps, 0.001));
  const ringAt = (E, g) => { const r = E.R * (1.17 + ringStep * g / TAU), x = r * Math.cos(g), y = r * 0.3 * Math.sin(g); return [E.cx + x * Math.cos(TILT) - y * Math.sin(TILT), E.cy + x * Math.sin(TILT) + y * Math.cos(TILT)]; };
  // the plane flies at its own steady pace, a lap a second, while the lap lines and the count do the adding up
  const LAP = Math.PI;   // radians a beat
  const planeAt = () => { const g = LAP * Math.max(0, since("distance", 0.6)); return laps < 1 ? Math.min(g, laps * TAU) : g; };
  // laps round the Earth: far half behind it, near half in front
  function rings(ctx, u, E, front) {
    const a = 1 - seg(u, 3.6, 4.3); if (a <= 0 || u < 0.6) return;
    const g = planeAt(), turns = Math.min(laps * Math.sin(seg(u, 0.6, 3.2) * Math.PI / 2), laps < 3 ? g / TAU : laps);   // few laps: the line is the plane's own
    ctx.save(); ctx.lineWidth = 4; ctx.lineCap = "round";
    for (let i = 0; i < Math.ceil(turns); i++) {
      const s = i * TAU + (front ? 0 : Math.PI), e = Math.min(s + Math.PI, turns * TAU); if (e <= s) continue;
      ctx.beginPath(); for (let j = 0; j <= 40; j++) { const p = ringAt(E, mix(s, e, j / 40)); if (j) ctx.lineTo(...p); else ctx.moveTo(...p); }
      ctx.strokeStyle = `hsl(${mix(168, 250, i / laps)} 82% 66%)`; ctx.globalAlpha = a * (front ? 0.95 : 0.4); ctx.stroke();   // brand-ok: mint to violet, lap by lap
    }
    const p = ringAt(E, g), q = ringAt(E, g + 0.02);
    if (Math.sin(g) >= 0 === front) { ctx.globalAlpha = a; drawJet(ctx, lead, p[0], p[1], Math.atan2(q[1] - p[1], q[0] - p[0]), jetScale(lead, 96 + 16 * Math.sin(g)), live, true); }
    ctx.restore();
  }
  // out to the Moon and home, as far as the year's distance goes: moonTrips 1 = there, 2 = there and back
  const tripFar = moonTrips < 1 ? moonTrips * TRIP.turn : TRIP.turn + Math.min(1, moonTrips - 1) * (1 - TRIP.turn);
  const flownTo = () => tripFar * inOut(clamp(since("distance", 4.6) / 6));
  const shuttleNow = () => { const to = flownTo(), p = TRIP.at(to), n = TRIP.at(Math.min(1, to + 0.004)), q = TRIP.at(Math.max(0, to - 0.004)); return [p[0], p[1], Math.atan2(n[1] - q[1], n[0] - q[0])]; };
  function moonTrip(ctx, u) {
    const a = seg(u, 4, 5); if (a <= 0) return;
    const m = TRIP.m, e = [EARTH.x, EARTH.y], came = inOut(seg(u, 4, 5.2));
    faded(ctx, a, () => drawGlobe(ctx, "moon", { v: view(6, -8 + (u - 4) * 0.9, 8), cx: m[0] + (1 - came) * 300, cy: m[1] - (1 - came) * 160, R: MOON, sun: SUN }));
    const to = flownTo(), [sx, sy, angle] = shuttleNow();
    faded(ctx, a, () => {
      ctx.beginPath(); for (let i = 0; i <= 120; i++) { const p = TRIP.at(to * i / 120); if (i) ctx.lineTo(...p); else ctx.moveTo(...p); }
      ctx.lineCap = "round"; ctx.strokeStyle = brandGrad(ctx, e[0], e[1], m[0], m[1]); ctx.globalAlpha *= 0.25; ctx.lineWidth = 20; ctx.stroke(); ctx.globalAlpha *= 4; ctx.lineWidth = 6; ctx.stroke();
      shuttle(ctx, sx, sy, angle, 128, to < tripFar - 0.002 ? 1 : 0.35, live);
    });
  }
  const distanceBack = ctx => { sky(ctx, "#03061a", "#0a1038", -live * 6); blob(ctx, 960, 350, 700, INDIGO, 0.45); blob(ctx, 100, 1900, 800, MINT, 0.25); };   // brand-ok: space
  const earthAt = u => { const m = inOut(seg(u, 4, 5.4)), grow = back(seg(u, -0.6, 1)); return { cx: mix(540, EARTH.x, m), cy: mix(1280, EARTH.y, m), R: Math.max(1, mix(330, EARTH.R, m) * grow) }; };
  function distanceLayer(ctx, u) {
    const E = earthAt(u), v = view(CLAT + 10, CLON + 8 + u * 5, -12);
    rings(ctx, u, E, false);
    drawGlobe(ctx, "earth", { v, ...E, sun: SUN, cloudTurn: live * 0.002 });
    rings(ctx, u, E, true); moonTrip(ctx, u);
    faded(ctx, 1 - seg(u, 3.5, 4), () => {
      const p = inOut(seg(u, 0.5, 2.2));
      slam(ctx, 540, 420, seg(u, 0.4, 1.4), 2.4, () => hero(ctx, laps >= 1 ? (laps * p).toFixed(1) : pct(laps * p), 520, 300));
      rise(ctx, laps >= 1 ? "times round the Earth" : "of the way round the Earth", 660, 72, MINT, seg(u, 1.4, 2.8));
    });
    lift(ctx, inOut(seg(u, 7.4, 8.6)), () => {
      const w = u - 4;
      slam(ctx, 540, 400, seg(w, 0, 0.9), 2.4, () => hero(ctx, `${nf(outCubic(seg(w, 0, 1.8)) * st.km)} km`, 470, 190));
      const lines = moonTrips < 1 ? [`That's ${pct(moonTrips)} of the way`, "to the Moon"] : moonTrips < 2 ? ["To the Moon", `and ${pct(moonTrips - 1)} of the way back`] : ["To the Moon and back,", `${(moonTrips / 2).toFixed(1)} times`];
      lines.forEach((s, i) => rise(ctx, s, 580 + i * 80, 64, WHITE, seg(w, 0.8 + i * 0.5, 2 + i * 0.5)));
    });
  }
  const distance = (ctx, u) => { distanceBack(ctx); distanceLayer(ctx, u); };
  // the lead jet takes off, and its path becomes laps round the Earth
  function intoDistance(ctx, d, prev) {
    fleetBack(ctx);
    faded(ctx, inOut(seg(d, -0.8, 0.6)), () => distanceBack(ctx));
    lift(ctx, inOut(seg(d, -1, 0.4)), () => fleetLayer(ctx, d + prev.len, 0));
    distanceLayer(ctx, d);
    if (d >= 0.6) return;
    // one curve from the head of the formation that arrives heading the way of the first lap, at the speed of the lap
    const E = earthAt(d), end = ringAt(E, 0), next = ringAt(E, 0.02), long = Math.hypot(next[0] - end[0], next[1] - end[1]), way = [0, 1].map(i => (next[i] - end[i]) / long);
    const reach = long / 0.02 * LAP * 1.6 / 3, s = seg(d, -1, 0.6), p = s * s * (2 - s);   // 1.6: the beats the curve takes; from rest, ending at full speed
    const path = t => cubic([slot.x, slot.y], [slot.x, slot.y - 260], [end[0] - way[0] * reach, end[1] - way[1] * reach], end, t);
    const q = path(p), n = path(Math.min(1, p + 0.01)), o = path(Math.max(0, p - 0.01));
    faded(ctx, 1 - seg(d, 0.2, 0.6), () => { ctx.strokeStyle = brandGrad(ctx, slot.x, slot.y, end[0], end[1]); ctx.lineWidth = 8; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(...path(0)); for (let i = 1; i <= 40; i++) ctx.lineTo(...path(p * i / 40)); ctx.stroke(); });
    drawJet(ctx, lead, q[0], q[1], Math.atan2(n[1] - o[1], n[0] - o[0]), mix(slot.k, jetScale(lead, 96), p), live, p > 0.4);
  }

  // ── closing: a trail writes the year, then draws the logo ──
  const S = 1.5, logo = ([x, y]) => [540 + (x - 256) * S, 760 + (y - 256) * S];
  function revealBack(ctx, u) {
    ctx.fillStyle = NIGHT; ctx.fillRect(0, 0, W, H); stars(ctx, 0, u * -3, 1);
    blob(ctx, 540, 760, 900, INDIGO, 0.45); blob(ctx, 540, 2000, 900, MINT, 0.35);
    drawGlobe(ctx, "globe", { v: view(-22, 90 + live * 1.2, -8), cx: 540, cy: 2760, R: 1000 });
  }
  function revealFront(ctx, u) {
    // the year, written by a passing plane
    const w = inOut(seg(u, 0.4, 2.2)), totals = count(flown, "flight") + (hours ? `, ${count(hours, "hour")}` : "");
    if (w > 0) {
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w * W, 460); ctx.clip();
      text(ctx, year, 540, 300, { size: 200 }); text(ctx, totals, 540, 390, { size: fit(ctx, totals, WIDE, 56), color: MINT });
      ctx.restore();
      if (w < 1) { const g = ctx.createLinearGradient(w * W - 500, 0, w * W, 0); g.addColorStop(0, "rgba(91,107,255,0)"); g.addColorStop(1, MINT); ctx.fillStyle = g; ctx.fillRect(w * W - 500, 224, 500, 10); jet(ctx, w * W + 40, 229, 0, 110); }   // brand-ok: a trail on a canvas
    }
    const lines = FRAME.map(([lw, pts]) => [lw, pts.map(logo)]), start = lines[0][1][0];
    ctx.save(); ctx.strokeStyle = brandGrad(ctx, 230, 450, 850, 1070); ctx.lineJoin = "miter"; ctx.lineCap = "butt";
    // in from under the picture, arriving upwards, and straight on round the frame
    const go = seg(u, 0.5, 1.9) ** 1.6, curve = t => cubic([700, H + 140], [700, 1500], [start[0], start[1] + 420], start, t);
    if (go > 0 && u < 3.8) faded(ctx, 1 - seg(u, 2.2, 3.8), () => { ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(...curve(0)); for (let i = 1; i <= 40; i++) ctx.lineTo(...curve(go * i / 40)); ctx.stroke(); });
    ctx.strokeStyle = MINT;
    let tip = null;
    lines.forEach(([lw, pts], i) => {
      const p = (i ? inOut : outCubic)(seg(u, 1.9 + i * 0.4, 4.5 + i * 0.4)); if (p <= 0) return;   // the first keeps the plane's speed
      ctx.lineWidth = lw * S * 3; faded(ctx, 0.2, () => trace(ctx, pts, p)); ctx.lineWidth = lw * S; const t = trace(ctx, pts, p);
      if (!i && p < 1) tip = t;
    });
    ctx.restore();
    if (u < 1.9 && go > 0) { const p = curve(go), q = curve(Math.max(0, go - 0.02)); jet(ctx, p[0], p[1], Math.atan2(p[1] - q[1], p[0] - q[0]), 100); }
    else if (tip) jet(ctx, tip[0], tip[1], tip[2], 100);
    // the C sweeps round inside the frame
    const c = inOut(seg(u, 3.6, 5.4));
    if (c > 0) {
      ctx.save(); ctx.beginPath(); ctx.moveTo(540, 760); ctx.arc(540, 760, 500, -0.5, -0.5 - TAU * c, true); ctx.clip();
      ctx.translate(540, 760); ctx.scale(S, S); ctx.font = LOGO_FONT; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.lineWidth = 16; ctx.strokeStyle = MINT;
      const m = ctx.measureText("C"), y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; ctx.strokeText("C", 0, y);
      ctx.restore();
    }
    burst(ctx, 540, 760, u, 5.4, MINT);
    faded(ctx, seg(u, 5.4, 6.4), () => text(ctx, "CLAUDEBORNE eLOGBOOK", 540, 1230 + 30 * (1 - outExpo(seg(u, 5.4, 7))), { size: fit(ctx, "CLAUDEBORNE eLOGBOOK", 800, 56), track: 9 }));
    const url = "claudeborne.my", urlSize = 70; ctx.font = font(urlSize); const uw = ctx.measureText(url).width + 100;
    slam(ctx, 540, 1360, seg(u, 6.4, 7.4), 2, () => { box(ctx, 540 - uw / 2, 1300, uw, 124, brandGrad(ctx, 540 - uw / 2, 0, 540 + uw / 2, 0), 30); text(ctx, url, 540, 1386, { size: urlSize, color: DARK }); });
  }
  const closing = (ctx, u) => { revealBack(ctx, u); revealFront(ctx, u); };
  // the camera closes in on the shuttle's window, and the last picture is on the other side of it
  function intoClosing(ctx, d, prev) {
    const [sx, sy, angle] = shuttleNow(), x = sx + Math.cos(angle) * 43, y = sy + Math.sin(angle) * 43;   // the window, towards the nose
    const p = seg(d, -0.6, 0.8), k = Math.exp(p ** 1.4 * Math.log(16)), c = [mix(x, 540, inOut(p)), mix(y, 960, inOut(p))];
    ctx.save(); ctx.translate(...c); ctx.scale(k, k); ctx.translate(-x, -y); distance(ctx, d + prev.len); ctx.restore();
    const e = inOut(seg(d, 0.55, 1.4)); if (d < 0.4) return;
    const w = mix(110, 1700, e), h = mix(75, 2300, e), turn = Math.atan2(Math.sin(angle + Math.PI / 2), Math.cos(angle + Math.PI / 2)) * (1 - e);
    const hole = () => { ctx.save(); ctx.translate(...c); ctx.rotate(turn); ctx.beginPath(); chamfer(ctx, -w, -h, w * 2, h * 2, Math.min(w, h) * 0.3); ctx.restore(); };
    faded(ctx, seg(d, 0.4, 0.55), () => {
      ctx.save(); hole(); ctx.clip(); revealBack(ctx, d); revealFront(ctx, d); ctx.restore();
      hole(); ctx.strokeStyle = brandGrad(ctx, 0, 400, W, 1900); ctx.lineWidth = 30; ctx.stroke();
    });
  }

  // ── the timeline ──
  // len: picture beats. holds: [beat, beats to stay there]. stops: the finished pictures, for people who have animations off.
  // enter: { the chapter before: [from, to, draw] }, the special change from it. bar: starts on a new bar of music.
  const list = [
    { id: "opening", name: "Opening", len: 8, draw: opening, stops: [6] },
    { id: "flights", name: "Flights", len: 8, draw: flights, holds: [[6.4, 4]], stops: [6.4], enter: { opening: [-1.4, 1.3, intoFlights] } },
    { id: "routes", name: "Top routes", when: tops > 0 && (flown > 1 || !st.longest), len: routesLen, draw: routesScene, holds: routeHolds, stops: routeHolds.map(h => h[0]), enter: { flights: [-1.4, 1.7, intoRoutes] } },   // a single flight has its own chapter
    { id: "hours", name: "Hours", when: st.totalMins > 0, len: 8, draw: hoursScene, holds: [[6.9, 4]], stops: [6.9], enter: { routes: [-1, 1.2, intoHours] } },
    { id: "pf", name: "Pilot flying", len: 8, draw: pf, holds: [[6.9, 1]], stops: [6.9], enter: { hours: [-1, 1.4, intoPf] } },
    { id: "far", name: two ? "Longest and shortest" : "Your flight", when: !!long, len: two ? 8 : 5, draw: farScene, holds: two ? [[3.8, 4], [6.95, 4]] : [[3.8, 4]], stops: two ? [3.8, 6.95] : [3.8], enter: { pf: [-1, 2, intoFar] } },
    { id: "months", name: "Months", when: st.totalMins > 0, len: 8, bar: true, draw: months, holds: [[6.9, 5]], stops: [6.9], enter: { far: [-1, 1.8, intoMonths] } },
    { id: "away", name: "Away from home", when: lands.length > 0 || ports > 0, len: 12, draw: awayScene, holds: [[10.9, 9]], stops: [10.9], enter: { months: [-1, 2, intoAway] } },
    { id: "pax", name: "Passengers", when: st.pax.sectors > 0, len: SAFE + 18, draw: pax, holds: [[SAFE + 17, 3]], stops: [3, SAFE - 0.5, SAFE + 3, SAFE + 17], enter: { away: [-1, 1.8, intoPax] } },
    { id: "fleet", name: "Aircraft", when: types.length > 0, len: 8, draw: aircraftScene, holds: [[6.9, 3]], stops: [6.9], enter: { pax: [-1, 1.6, intoFleet] } },
    { id: "distance", name: "Distance", when: st.km > 0, len: 8, draw: distance, holds: [[3.45, 2], [7.35, 4]], stops: [3.45, 7.4], enter: { fleet: [-1, 1.4, intoDistance] } },
    { id: "closing", name: "Closing", len: 12, bar: true, draw: closing, stops: [11], enter: { distance: [-0.6, 1.4, intoClosing] } },   // starts after the distance hold, so the zoom never stops half way
  ].filter(c => c.when !== false);

  const holds = [];
  let total = 0, waited = 0;
  for (const c of list) {
    const over = c.bar ? (total + waited) % 4 : 0;
    if (over) { holds.at(-1)[1] += 4 - over; waited += 4 - over; }   // the chapter before waits a little longer
    c.from = total; holdsBefore[c.id] = waited;
    for (const [u, n] of c.holds || []) { holds.push([total + u, n]); waited += n; }
    total += c.len;
  }
  const later = b => holds.reduce((o, [u, n]) => (u < b ? o + n : o), b);   // when a picture beat is reached
  const pictureBeat = o => {
    let past = 0;
    for (const [u, n] of holds) { if (o < u + past) break; if (o < u + past + n) return u; past += n; }
    return o - past;
  };

  // two chapters with no special change between them: the next one opens from the middle
  function wipe(ctx, d, prev, next) {
    prev.draw(ctx, d + prev.len);
    const R = inOut(seg(d, -1, 1)) * 1500; if (R <= 0) return;
    const hole = () => { ctx.beginPath(); chamfer(ctx, 540 - R * 0.75, 960 - R, R * 1.5, R * 2, R * 0.1); };
    ctx.save(); hole(); ctx.clip(); next.draw(ctx, d); ctx.restore();
    hole(); ctx.strokeStyle = brandGrad(ctx, 0, 400, W, 1900); ctx.lineWidth = 34; ctx.stroke();
  }
  const changeInto = i => list[i].enter?.[list[i - 1].id] || [-1, 1, wipe];

  const beat = 60 / BPM, starts = list.map(c => c.from + holdsBefore[c.id]), dur = (total + waited) * beat;
  function draw(ctx, t) {
    live = t / beat;
    const b = pictureBeat(live); held = live - b;
    const i = list.findLastIndex(c => b >= c.from);
    const j = [i + 1, i].find(k => { if (k < 1 || k >= list.length) return false; const [from, to] = changeInto(k), d = b - list[k].from; return d >= from && d < to; });
    ctx.save(); ctx.globalAlpha = 1;
    if (j === undefined) list[i].draw(ctx, b - list[i].from);
    else changeInto(j)[2](ctx, b - list[j].from, list[j - 1], list[j]);
    ctx.restore();
  }
  const startOf = id => starts[list.findIndex(c => c.id === id)];
  const words = [...lands, ...st.types.map(t => t[0]), ...st.network.flatMap(r => [cityOf(r.a), cityOf(r.b)])];   // names the fonts must cover
  return {
    dur, words, draw,
    chapters: list.map((c, i) => ({ name: c.name, start: starts[i] * beat, end: i < list.length - 1 ? starts[i + 1] * beat : dur, stops: c.stops.map(u => later(c.from + u) * beat + 0.001) })),
    // for music.js, in beats: where each chapter changes, where the drums come back and where the logo begins
    music: { beats: total + waited, changes: starts.slice(1), back: startOf("months") ?? startOf("away") ?? startOf("closing"), reveal: startOf("closing") },
  };
}
