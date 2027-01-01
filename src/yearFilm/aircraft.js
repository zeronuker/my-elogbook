// Aircraft seen from above, drawn to scale in metres with the nose up, and the two chapters built on them:
// the passengers finding their seats, and the types flown with a departure board.
import { W, INK, MINT, TAU, clamp, mix, seg, inOut, outCubic, nf, text, fit, hash } from "./lib.js";

// [pattern, length, wing span, body width, engine kind, engines as shares of the half span]. The first match wins.
const TYPES = [
  [/^A318/, 31.4, 34.1, 3.95], [/^A319|^A19N/, 33.8, 35.8, 3.95], [/^A321|^A21N/, 44.5, 35.8, 3.95], [/^A32|^A20N/, 37.6, 35.8, 3.95],
  [/^A34\d?6|^A346/, 75.4, 63.5, 5.64, "jet", [0.32, 0.62]], [/^A34/, 63.7, 60.3, 5.64, "jet", [0.32, 0.62]],
  [/^A332|^A338|^A3302|^A3308/, 58.8, 60.3, 5.64], [/^A33/, 63.7, 60.3, 5.64], [/^A35K|^A3510/, 73.8, 64.8, 5.96], [/^A35/, 66.8, 64.8, 5.96],
  [/^A38/, 72.7, 79.8, 7.14, "jet", [0.34, 0.64]], [/^A22|^BCS|^CS[13]00/, 38.7, 35.1, 3.7], [/^A30|^A31/, 54.1, 44.8, 5.64],
  [/^B?73[67]|^B?7377|^B37M/, 33.6, 35.8, 3.76], [/^B?739|^B?7379|^B39M|^B3XM/, 42.1, 35.8, 3.76], [/^B?73|^B38M/, 39.5, 35.8, 3.76],
  [/^B?748|^B?7478/, 76.3, 68.4, 6.5, "jet", [0.36, 0.66]], [/^B?74/, 70.7, 64.4, 6.5, "jet", [0.36, 0.66]],
  [/^B?75/, 47.3, 38, 3.76], [/^B?76/, 54.9, 47.6, 5.03], [/^B?772|^B?77L|^B?7772/, 63.7, 62, 6.2], [/^B?77/, 73.9, 64.8, 6.2],
  [/^B?788|^B?7878/, 56.7, 60.1, 5.77], [/^B?78X|^B?78710/, 68.3, 60.1, 5.77], [/^B?78/, 62.8, 60.1, 5.77],
  [/^E?(ERJ|EMB)?-?(170|175|E75|E70)|^E7/, 31.7, 28.7, 3.0], [/^E?(ERJ|EMB)?(190|195)|^E29|^E19/, 37, 28.7, 3.0], [/^E1[34]|^E45|^ERJ|^E35/, 29.9, 20, 2.3, "rear"],
  [/^CRJ|^CL6|^BOMBARDIERCRJ/, 36.2, 24.9, 2.7, "rear"], [/^MD|^DC9|^B?717|^F(70|100)|^ARJ/, 38, 28.5, 3.3, "rear"],
  [/^GL|^G[2-7]|^C[56]\d|^C25|^LJ|^FA|^F2T|^CL|^H25|^PC24/, 25, 24, 2.3, "rear"], [/^C919/, 38.9, 35.8, 3.96],
  [/^ATR?4/, 22.7, 24.6, 2.8, "prop", [0.33]], [/^ATR?/, 27.2, 27.1, 2.8, "prop", [0.3]], [/^DH8D|^Q4|^DHC8?4|^DASH84/, 32.8, 28.4, 2.7, "prop", [0.31]], [/^DH|^Q[1-3]|^DASH|^SF3|^JS|^B190|^BE|^F50/, 24, 26, 2.6, "prop", [0.31]],
  [/^C1[0-9]|^C2[0-1]|^P28|^PA|^DA|^SR2|^BE3|^M20|^TB|^DV20|^P2\d/, 8.3, 11, 1.2, "light", []],
];
const shapeOf = type => { const t = String(type || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^AIRBUS|^BOEING|^EMBRAER/, ""), [, len, span, body, kind = "jet", eng = [0.33]] = TYPES.find(([re]) => re.test(t)) || TYPES[3]; return { len, span, body, kind, eng }; };   // an unknown type is drawn as an A320

const paths = new Map();
function pathsOf(s) {
  const key = JSON.stringify(s); if (paths.has(key)) return paths.get(key);
  const h = s.len / 2, f = s.body / 2, b = s.span / 2, straight = s.kind === "prop" || s.kind === "light", P = () => new Path2D();
  const lead = -s.len * (s.kind === "rear" ? -0.02 : straight ? 0.1 : 0.15), root = straight ? s.span * 0.095 : s.span * 0.19, tip = straight ? root * 0.6 : s.span * 0.042, back = straight ? root * 0.14 : (b - f) * 0.56;
  const both = (p, pts) => { for (const d of [-1, 1]) { pts.forEach(([x, y], i) => (i ? p.lineTo(d * x, y) : p.moveTo(d * x, y))); p.closePath(); } };
  const wing = P(), kink = f + (b - f) * 0.32;
  both(wing, straight ? [[0, lead], [b * 0.4, lead], [b - 0.3, lead + back], [b, lead + back + tip * 0.3], [b - 0.2, lead + back + tip], [0, lead + root]]
    : [[0, lead - f * 0.5], [f, lead], [b - 0.8, lead + back - 0.3], [b, lead + back + tip * 0.5], [b, lead + back + tip * 1.15], [kink, lead + root * 1.02], [0, lead + root * 1.06]]);
  const flaps = P(); if (!straight) for (const d of [-1, 1]) { flaps.moveTo(d * f, lead + root * 0.86); flaps.lineTo(d * kink, lead + root * 0.86); flaps.lineTo(d * (b - 1), lead + back + tip * 0.55); }
  const tail = P(), t = s.span * (straight ? 0.15 : 0.18), ty = h - s.len * 0.13; both(tail, [[0, ty], [f * 0.4, ty], [t, ty + (straight ? 0.4 : t * 0.62)], [t, ty + (straight ? s.len * 0.07 : t * 0.62 + s.span * 0.032)], [f * 0.3, h - s.len * 0.035], [0, h - s.len * 0.03]]);
  const hull = P(), nose = Math.min(s.body * 1.7, s.len * 0.2), cone = h - s.len * 0.27;
  hull.moveTo(0, -h); hull.bezierCurveTo(f * 0.62, -h, f, -h + nose * 0.5, f, -h + nose); hull.lineTo(f, cone); hull.bezierCurveTo(f, cone + s.len * 0.1, f * 0.3, h - s.len * 0.03, f * 0.14, h); hull.lineTo(-f * 0.14, h); hull.bezierCurveTo(-f * 0.3, h - s.len * 0.03, -f, cone + s.len * 0.1, -f, cone); hull.lineTo(-f, -h + nose); hull.bezierCurveTo(-f, -h + nose * 0.5, -f * 0.62, -h, 0, -h); hull.closePath();
  const pods = P(), discs = [];
  const pod = (x, y, w, l) => pods.roundRect(x - w / 2, y, w, l, [w * 0.45, w * 0.45, w * 0.28, w * 0.28]);
  if (s.kind === "rear") for (const d of [-1, 1]) pod(d * (f + s.body * 0.3), h - s.len * 0.3, s.body * 0.5, s.body * 1.5);
  else for (const e of s.eng) for (const d of [-1, 1]) { const x = e * b, w = s.kind === "prop" ? 1.1 : s.body > 4.5 ? s.body * (s.eng.length > 1 ? 0.46 : 0.6) : 2.3, y = lead + (straight ? 0 : (x - f) * 0.56) - (s.kind === "prop" ? 2.6 : w * 1.05); pod(d * x, y, w, s.kind === "prop" ? 5.4 : w * 1.75); if (s.kind === "prop") discs.push([d * x, y, 1.95]); }
  if (s.kind === "light") discs.push([0, -h, 0.95]);
  const out = { wing, flaps, tail, hull, pods, discs, cabin: { top: -h + nose * 1.02, end: cone + s.len * 0.03, nose } };
  paths.set(key, out); return out;
}
const LOOK = { top: ["#d6fff6", "#3FE0C5", "#17917f"], rest: ["#dbe6ff", "#86a8f5", "#3f5da6"] };   // brand-ok: aircraft paint on a canvas: lit, body, shade
// The context is already moved and scaled, so one unit is one metre.
function aircraft(ctx, s, [lit, body, shade], spin = 0) {
  const p = pathsOf(s), f = s.body / 2, across = (r, a, b, c) => { const g = ctx.createLinearGradient(-r, 0, r, 0); g.addColorStop(0, c); g.addColorStop(0.42, b); g.addColorStop(0.52, a); g.addColorStop(0.7, b); g.addColorStop(1, c); return g; };
  ctx.lineJoin = "round"; ctx.lineWidth = s.len * 0.0028; ctx.strokeStyle = "rgba(5,9,20,.75)";   // brand-ok: thin joins on a canvas
  ctx.fillStyle = shade; ctx.fill(p.pods); ctx.stroke(p.pods);
  ctx.fillStyle = across(s.span / 2, body, body, shade); ctx.fill(p.wing); ctx.stroke(p.wing); ctx.fill(p.tail); ctx.stroke(p.tail);
  ctx.globalAlpha *= 0.45; ctx.stroke(p.flaps); ctx.globalAlpha /= 0.45;
  ctx.fillStyle = across(f, lit, body, shade); ctx.fill(p.hull); ctx.stroke(p.hull);
  const h = s.len / 2, y = -h + p.cabin.nose * 0.36, w = f * 0.62; ctx.fillStyle = "#0a1328"; ctx.beginPath(); ctx.moveTo(-w, y + w * 0.75); ctx.quadraticCurveTo(0, y - w * 0.55, w, y + w * 0.75); ctx.lineTo(w * 0.72, y + w * 1.15); ctx.quadraticCurveTo(0, y + w * 0.2, -w * 0.72, y + w * 1.15); ctx.fill();   // brand-ok: cockpit glass
  ctx.fillStyle = shade; ctx.beginPath(); ctx.moveTo(0, h - s.len * 0.2); ctx.lineTo(f * 0.13, h - s.len * 0.05); ctx.lineTo(f * 0.08, h); ctx.lineTo(-f * 0.08, h); ctx.lineTo(-f * 0.13, h - s.len * 0.05); ctx.fill();   // the fin, edge on
  for (const [x, y0, r] of p.discs) { const a = ctx.globalAlpha; ctx.globalAlpha = a * 0.18; ctx.fillStyle = "white"; ctx.beginPath(); ctx.ellipse(x, y0, r, r * 0.16, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = a * 0.8; ctx.strokeStyle = "white"; ctx.lineWidth = 0.12; ctx.beginPath(); ctx.moveTo(x - r * Math.cos(spin), y0); ctx.lineTo(x + r * Math.cos(spin), y0); ctx.stroke(); ctx.globalAlpha = a; }   // brand-ok: a turning propeller
}

// An airliner flying over a map or the globe: `size` pixels long or wide, nose in the canvas direction `angle`.
const WHITE_PAINT = ["#ffffff", "#e3e9f6", "#93a5cc"];   // brand-ok: aircraft paint on a canvas
export function airliner(ctx, type, x, y, angle, size, spin) {
  const s = shapeOf(type), p = pathsOf(s), k = size / Math.max(s.len, s.span);
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle + Math.PI / 2); ctx.scale(k, k);
  ctx.lineJoin = "round"; ctx.lineWidth = Math.max(3, size * 0.04) / k; ctx.strokeStyle = "rgba(6,10,20,.7)"; for (const part of [p.pods, p.wing, p.tail, p.hull]) ctx.stroke(part);   // brand-ok: an edge, to stand out from the map
  aircraft(ctx, s, WHITE_PAINT, spin); ctx.restore();
}

// the scale that makes a type `px` pixels long or wide
export const jetScale = (type, px) => { const s = shapeOf(type); return px / Math.max(s.len, s.span); };

// A space shuttle orbiter seen from above, `size` pixels long, nose in the canvas direction `angle`; flame 0 to 1.
export function shuttle(ctx, x, y, angle, size, flame, flicker) {
  const shape = (color, pts) => { ctx.fillStyle = color; ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath(); ctx.fill(); ctx.stroke(); };
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle + Math.PI / 2); ctx.scale(size / 100, size / 100);
  ctx.lineJoin = "round"; ctx.lineWidth = 1.6; ctx.strokeStyle = "rgba(6,10,20,.75)";   // brand-ok: thin joins on a canvas
  const long = flame * (38 + 10 * Math.sin(flicker * 19));
  for (const [nx, w] of [[-7, 4], [0, 5], [7, 4]]) for (const [color, k] of [["rgba(234,179,8,.85)", 1], ["rgba(255,255,255,.95)", 0.5]]) { ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(nx - w * k, 46); ctx.quadraticCurveTo(nx, 46 + long * k * 1.5, nx + w * k, 46); ctx.fill(); }   // brand-ok: engine flames
  for (const nx of [-7, 0, 7]) shape("#3b4260", [[nx - 3, 40], [nx + 3, 40], [nx + 4, 48], [nx - 4, 48]]);   // brand-ok: engine nozzles
  for (const d of [-1, 1]) { shape("#e8ecf5", [[d * 9, -10], [d * 14, 11], [d * 39, 33], [d * 39, 41], [d * 9, 42]]); shape("#1b2238", [[d * 14, 11], [d * 39, 33], [d * 39, 36], [d * 14, 17]]); }   // brand-ok: wings with dark leading edges
  ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.moveTo(0, -50); ctx.bezierCurveTo(8, -48, 10, -36, 10, -26); ctx.lineTo(10, 42); ctx.lineTo(-10, 42); ctx.lineTo(-10, -26); ctx.bezierCurveTo(-10, -36, -8, -48, 0, -50); ctx.closePath(); ctx.fill(); ctx.stroke();   // brand-ok: the orbiter's body
  shape("#1b2238", [[0, -50], [5, -44], [-5, -44]]); shape("#1b2238", [[-6, -36], [0, -39], [6, -36], [6, -31], [0, -34], [-6, -31]]);   // brand-ok: nose cap and windows
  ctx.strokeStyle = "#8b93b0"; ctx.lineWidth = 1; for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * 4, -22); ctx.lineTo(d * 4, 18); ctx.stroke(); }   // brand-ok: cargo doors
  shape("#c3cbe0", [[-1.6, 18], [1.6, 18], [2.4, 44], [-2.4, 44]]);   // brand-ok: the tail fin, edge on
  ctx.restore();
}

// ── passengers ──
const JUMBO = shapeOf("B744"), JUMBO_SEATS = 416;   // a typical 747-400 in three classes
const icons = new Map();
const jumboIcon = px => { if (!icons.has(px)) { const cv = document.createElement("canvas"), c = cv.getContext("2d"); cv.width = cv.height = px; c.translate(px / 2, px / 2); c.scale(px / 76, px / 76); aircraft(c, JUMBO, LOOK.top); icons.set(px, cv); } return icons.get(px); };
// Where the seats are: rows across the cabin with one or two aisles. At least as many seats as the average load.
function seatsOf(s, load) {
  const c = pathsOf(s).cabin, groups = s.body < 1.5 ? [1, 1] : s.body < 2.5 ? [1, 2] : s.body < 3.3 ? [2, 2] : s.body < 3.75 && s.span < 35.5 ? [2, 3] : s.body < 4.5 ? [3, 3] : s.body < 5.2 ? [2, 3, 2] : s.body < 5.7 ? [2, 4, 2] : s.body < 6 ? [3, 3, 3] : [3, 4, 3];
  const n = groups.reduce((a, b) => a + b), long = c.end - c.top, rows = Math.max(s.kind === "light" ? 2 : Math.floor(long / (groups.length > 2 ? 1.15 : 0.86)), Math.ceil(load / n)), pitch = long / rows, aisle = s.body * 0.115, w = (s.body * 0.88 - aisle * (groups.length - 1)) / n, seats = [];
  for (let r = 0; r < rows; r++) { let x = -s.body * 0.44, k = 0; for (const g of groups) { for (let i = 0; i < g; i++) { seats.push([x + w / 2, c.top + pitch * (r + 0.5), (r + hash(r * 17 + k++) * 1.8) * 1]); x += w; } x += aisle; } }
  const turn = seats.map((q, i) => [q[2], i]).sort((a, b) => a[0] - b[0]); turn.forEach(([, i], place) => { seats[i][2] = place; });   // they sit down from the front, a little out of order
  return { seats, w: w * 0.86, d: Math.min(pitch * 0.72, w * 1.15), top: c.top, end: c.end };
}
const SHIRTS = [MINT, "#6f9dff", "#e8ecf5", "#ffd98a", "#b6a4ff", "#ff9f8a"], HAIR = ["#1b1512", "#3a271b", "#6b4a2f", "#101014", "#8f8f96"];   // brand-ok: people, painted on a canvas

// u: 0 to 10 seconds. Jumbo jets enough for everyone, then one aircraft: empty, its cabin filling from the front, and whole again.
// pose(k): where the cabin plane is instead of the middle, as { x, y, turn, k, words }; k is its own size.
export function passengers(ctx, u, total, avg, type, say, full, pose) {
  const s = shapeOf(type), a = ctx.globalAlpha, jumbos = Math.max(1, Math.round(total / JUMBO_SEATS)), top = 880, H1 = 820, gone = seg(u, 2.2, 2.55);
  if (u > 0 && gone < 1) {
    const cell = jumbos === 1 ? 900 : Math.min(230, Math.sqrt(900 * H1 / jumbos) * 0.97), cols = Math.floor(900 / cell), step = 900 / cols, img = jumboIcon(jumbos === 1 ? 880 : 230), rows = Math.ceil(jumbos / cols), meet = inOut(seg(u, 2.05, 2.55)), size = Math.min(step, H1 / rows) * 0.98;
    const out = outCubic(seg(u, 0, 0.9)), one = jumboIcon(600), wide = mix(600, size, out);   // they all come out of one big jet
    for (let i = 0; i < jumbos; i++) {
      const x = 90 + step * (i % cols + 0.5), y = top + size * (Math.floor(i / cols) + 0.5); ctx.globalAlpha = a * (1 - gone);
      ctx.drawImage(out < 0.3 ? one : img, mix(W / 2, mix(x, W / 2, meet), out) - wide / 2, mix(1235, mix(y, 960, meet), out) - wide / 2, wide, wide);
    }
    ctx.globalAlpha = a * seg(u, 0.9, 1.3) * (1 - seg(u, 1.95, 2.2)); full(total < JUMBO_SEATS ? `Enough to fill ${Math.max(1, Math.round(total / JUMBO_SEATS * 100))}% of a jumbo jet` : `Enough to fill ${jumbos === 1 ? "a jumbo jet" : `${nf(jumbos)} jumbo jets`}`);
  }
  const show = seg(u, 2.55, 2.7); if (!show) { ctx.globalAlpha = a; return; }
  const cab = seatsOf(s, avg), whole = 1860 / s.len,   // nose to tail fills the picture; the wingtips run off the sides
    close = Math.max(whole, 560 / s.body), z = inOut(seg(u, 3.5, 4.6)) - inOut(seg(u, 7.2, 8.3)), k = whole * (close / whole) ** z;
  const f = inOut(seg(u, 4.3, 7.3)) * 0.35 + seg(u, 4.3, 7.3) * 0.65, sat = f * avg, last = cab.seats.reduce((m, q) => (q[2] < avg ? Math.max(m, q[1]) : m), cab.top), front = mix(cab.top, last, f), half = 800 / close;   // the camera stays with the row that is filling
  const y0 = cab.end - cab.top < half * 2 ? (cab.top + cab.end) / 2 : clamp(front, cab.top + half * 0.55, cab.end - half * 0.55), look = z ? y0 * z ** 0.5 : 0;
  const place = pose ? pose(k) : { x: W / 2, y: 960, turn: 0, k, words: 1 };
  ctx.save(); ctx.globalAlpha = a * show;
  ctx.translate(place.x, place.y); ctx.rotate(place.turn); ctx.scale(place.k, place.k); ctx.translate(0, -look);
  aircraft(ctx, s, LOOK.rest, u * 40);
  const f1 = s.body / 2; ctx.fillStyle = "#0d1730"; ctx.beginPath(); ctx.roundRect(-f1 * 0.92, cab.top - s.body * 0.12, f1 * 1.84, cab.end - cab.top + s.body * 0.2, [f1 * 0.7, f1 * 0.7, f1 * 0.4, f1 * 0.4]); ctx.fill();   // brand-ok: the cabin floor
  const near = z > 0.12, y1 = look - 1000 / k, y2 = look + 1000 / k;
  if (near) { ctx.fillStyle = "#bfe0ff"; ctx.globalAlpha = a * z * 0.8; for (let y = cab.top + 0.4; y < cab.end; y += 0.55) if (y > y1 && y < y2) for (const d of [-1, 1]) ctx.fillRect(d * f1 * 0.955 - 0.03, y, 0.06, 0.26); ctx.globalAlpha = a * show; }   // brand-ok: windows
  const { w, d } = cab;
  cab.seats.forEach(([x, y, place], i) => {
    if (y < y1 || y > y2) return;
    const on = clamp((sat - place) * 1.2);
    ctx.fillStyle = "#24324f"; ctx.beginPath(); ctx.roundRect(x - w / 2, y - d / 2, w, d, w * 0.2); ctx.fill();   // brand-ok: an empty seat
    if (near) { ctx.fillStyle = "#3a4d78"; ctx.beginPath(); ctx.roundRect(x - w / 2, y + d * 0.24, w, d * 0.27, w * 0.12); ctx.fill(); }   // brand-ok: the back of the seat
    if (!on) return;
    const grow = near ? 0.6 + 0.4 * outCubic(on) : 1, b = ctx.globalAlpha; ctx.globalAlpha = b * on;
    const shirt = SHIRTS[Math.floor(hash(i + 5) * SHIRTS.length)];
    if (near) { ctx.fillStyle = "#56648a"; ctx.beginPath(); ctx.roundRect(x - w * 0.3, y - d * 0.46, w * 0.6, d * 0.4, w * 0.12); ctx.fill(); ctx.fillStyle = "#24324f"; ctx.fillRect(x - w * 0.02, y - d * 0.46, w * 0.04, d * 0.3); }   // brand-ok: knees, towards the nose
    ctx.fillStyle = shirt; ctx.beginPath(); ctx.roundRect(x - w * 0.44 * grow, y - d * 0.14 * grow, w * 0.88 * grow, d * 0.42 * grow, w * 0.2); ctx.fill();
    if (near) { ctx.fillStyle = HAIR[Math.floor(hash(i + 77) * HAIR.length)]; ctx.beginPath(); ctx.arc(x, y + d * 0.08, w * 0.24 * grow, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = b;
  });
  ctx.restore();
  ctx.globalAlpha = a * seg(u, 8, 8.4) * place.words;
  const g = ctx.createLinearGradient(0, 1540, 0, 1920); g.addColorStop(0, "rgba(5,9,20,0)"); g.addColorStop(0.55, "rgba(5,9,20,.92)"); g.addColorStop(1, "rgba(5,9,20,.92)"); ctx.fillStyle = g; ctx.fillRect(0, 1540, W, 380);   // brand-ok: shade behind the words, over the tail
  say(`That's about ${nf(avg)}`, 1780, 60); say(`${avg === 1 ? "passenger" : "passengers"} per flight`, 1856, 60); ctx.globalAlpha = a;
}

// ── the types flown, u: 0 to 6 seconds. The aircraft fly in from below, then the board flips to each name and its hours. ──
const ABC = " 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-/.";
function flap(ctx, char, x, y, w, h, p, color) {   // one letter of the board, turning through the alphabet until it is right
  if (p <= 0) return;
  const at = Math.max(1, ABC.indexOf(char)), k = Math.min(at, Math.floor(outCubic(p) * (at + 1))), a = ctx.globalAlpha; ctx.globalAlpha = a * clamp(p * 8);
  ctx.fillStyle = "#161f36"; ctx.beginPath(); ctx.roundRect(x, y, w, h, 4); ctx.fill(); ctx.fillStyle = "#1d2844"; ctx.beginPath(); ctx.roundRect(x, y, w, h / 2, 4); ctx.fill();   // brand-ok: board flaps on a canvas
  const size = Math.min(h * 0.74, w * 1.25); text(ctx, p >= 1 ? char : ABC[k], x + w / 2, y + h / 2 + size * 0.35, { size, color: p >= 1 ? color : INK });
  ctx.fillStyle = "#050914"; ctx.fillRect(x, y + h / 2 - 1.5, w, 3); ctx.globalAlpha = a;   // brand-ok: the hinge
}
const fleetLayout = types => {
  const shapes = types.map(([n]) => shapeOf(n)), room = Math.min(560, 1370 / types.length), y0 = 430 + (1370 - room * types.length) / 2;
  return { shapes, room, y0, k: Math.min(room * 0.94 / Math.max(...shapes.map(s => s.len)), 430 / Math.max(...shapes.map(s => s.span))) };
};
// where the first jet of the fleet parks
export const fleetSlot = types => { const { room, y0, k } = fleetLayout(types); return { x: 300, y: y0 + room / 2, k }; };
// one jet, heading in the canvas direction `angle`
export function drawJet(ctx, type, x, y, angle, k, spin, edge) {
  const s = shapeOf(type); ctx.save(); ctx.translate(x, y); ctx.rotate(angle + Math.PI / 2); ctx.scale(k, k);
  if (edge) { const p = pathsOf(s); ctx.lineJoin = "round"; ctx.lineWidth = s.len * 0.09; ctx.strokeStyle = "rgba(6,10,20,.8)"; for (const part of [p.pods, p.wing, p.tail, p.hull]) ctx.stroke(part); }   // brand-ok: an edge, to stand out
  aircraft(ctx, s, LOOK.top, spin); ctx.restore();
}
// parked: the first jet already stands in its place, this visible; left out, it flies in with the others
export function fleet(ctx, u, types, say, parked) {
  const a = ctx.globalAlpha, { shapes, room, y0, k } = fleetLayout(types);
  say("Your aircraft", 350, 72);
  types.forEach(([name, mins], i) => {
    const s = shapes[i], p = outCubic(seg(u, 0.15 + i * 0.28, 1.75 + i * 0.28)), cy = y0 + room * (i + 0.5), y = mix(2300, cy, p);
    const first = !i && parked !== undefined;
    ctx.save(); ctx.translate(300, first ? cy : y);
    // the trail stays: they are all still flying
    const wake = first ? 220 * parked : 220 + (1 - p) * 900; if (wake > 20) { const g = ctx.createLinearGradient(0, 0, 0, wake); g.addColorStop(0, "rgba(63,224,197,.35)"); g.addColorStop(1, "rgba(63,224,197,0)"); ctx.fillStyle = g; for (const d of [-1, 1]) ctx.fillRect(d * s.span * k * 0.17 - 5, s.len * k * 0.2, 10, wake); }   // brand-ok: a trail on a canvas
    ctx.scale(k, k); if (first) ctx.globalAlpha *= parked; if (!first || parked > 0) aircraft(ctx, s, i ? LOOK.rest : LOOK.top, u * 40 + i); ctx.restore();
    const hours = nf(Math.max(1, mins / 60)), t0 = 1.75 + i * 0.28, x0 = 560, wide = 430, h = Math.min(112, room * 0.3), letters = [...name.slice(0, 12)], cw = Math.min(82, wide / letters.length), hw = Math.min(82, 290 / Math.max(3, hours.length)), done = j => seg(u, t0 + j * 0.06, t0 + 0.9 + j * 0.06);
    letters.forEach((c, j) => { if (c !== " ") flap(ctx, c, x0 + j * cw, cy - h - 7, cw - 6, h, done(j), "white"); });
    let x = x0; [...hours].forEach((c, j) => { if (c === ",") { ctx.globalAlpha = a * done(j); text(ctx, c, x + 8, cy + 7 + h * 0.78, { size: h * 0.6, color: i ? INK : MINT }); ctx.globalAlpha = a; x += 20; return; } flap(ctx, c, x, cy + 7, hw - 6, h, done(j + 2), i ? "#ffd98a" : MINT); x += hw; });   // brand-ok: board amber on a canvas
    ctx.globalAlpha = a * seg(u, t0 + 0.9, t0 + 1.2); const word = hours === "1" ? "hour" : "hours"; text(ctx, word, x + 12, cy + 7 + h * 0.66, { size: fit(ctx, word, 990 - x - 12, 44), align: "left", color: INK }); ctx.globalAlpha = a;
  });
}
