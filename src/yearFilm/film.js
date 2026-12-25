// The Year in Review film. makeFilm() turns a year's numbers (src/yearStats.js) into chapters and one draw(ctx, t) function.
// The same time always gives the same picture, so the player and the shared video use the same code.
// Places are shown on the globe, numbers in type. The globe never leaves: behind numbers it sinks to a horizon.
import { greatCirclePoints } from "../routeMapScene.js";
import { W, H, INK, MINT, TAU, clamp, mix, seg, keys, outExpo, outCubic, inOut, nf, text, fit, font, grad, plane, setFace, signOff, hash } from "./lib.js";
import { fleet, passengers } from "./aircraft.js";
import { drawGlobe, project, stars, unit, view } from "./gl.js";

const M = 90, WIDE = W - 2 * M;   // every line of text starts on one left margin
const SOFT = "#b8c0d4", NIGHT = "#8db4ff", PM = "#6f9dff";   // brand-ok: shades of the brand's dark look, painted on a canvas
const N = 72;                    // points along a route line
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DEG = 180 / Math.PI;
const count = (n, word) => `${nf(n)} ${word}${Math.round(n) === 1 ? "" : "s"}`;
const HEAT = [[0, 15, 27, 61], [0.35, 58, 44, 122], [0.6, 176, 58, 96], [0.8, 243, 124, 42], [1, 255, 224, 92]];   // dark blue, violet, red, orange, yellow
const heat = v => `rgb(${[1, 2, 3].map(i => Math.round(keys(v, HEAT.map(k => [k[0], k[i]]), x => x)))})`;   // brand-ok: heat colours on a canvas
const pct = x => (x < 0.01 ? `${(x * 100).toFixed(1)}%` : `${Math.round(x * 100)}%`);
const hm = mins => (mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")} min`);

// ── type ──
const say = (ctx, s, y, size = 60, color = INK, x = M, align = "left", width = align === "left" ? W - M - x : WIDE) => text(ctx, s, x, y, { size: fit(ctx, s, width, size), color, align });
const tint = (ctx, y, size) => grad(ctx, M, y - size * 0.8, M + 760, y);
// The main line of a chapter: large, in the brand gradient, smaller when it would not fit.
function big(ctx, s, y, max, width = WIDE) { const size = fit(ctx, s, width, max); return M + text(ctx, s, M - size * 0.03, y, { size, align: "left", color: tint(ctx, y, size) }); }
// A number whose digits roll up and settle, one after another. Returns where it ends.
function roll(ctx, value, y, max, p, color, width = WIDE) {
  const s = nf(value); if (s.includes(",")) y -= 24;   // the comma hangs down towards the next line
  const n = s.replace(/\D/g, "").length, size = fit(ctx, s, width, s.includes(",") ? max * 0.8 : max);
  color ||= tint(ctx, y, size); ctx.font = font(size); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = color;
  let cx = M - size * 0.04, k = 0;
  for (const c of s) {
    const w = ctx.measureText(c).width;
    if (c === ",") { ctx.fillText(c, cx + w / 2, y); cx += w; continue; }
    const e = outExpo(clamp(p * (1 + n * 0.12) - k++ * 0.12)), pos = e * (Number(c) + 10), i0 = Math.floor(pos);
    ctx.save(); ctx.beginPath(); ctx.rect(cx - size * 0.08, y - size * 0.79, w + size * 0.16, size * 0.86); ctx.clip();
    for (const i of [i0, i0 + 1]) ctx.fillText(String(i % 10), cx + w / 2, y + (i - pos) * size * 0.95);
    ctx.restore(); cx += w;
  }
  return cx;
}
const bar = (ctx, x, y, w, h, color) => { if (w <= 0 || h <= 0) return; ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(4, w / 2, h / 2)); ctx.fill(); };
// One mark for every flight of the year, sized so that all of them fit in `height`.
function flightDots(ctx, y, height, n, color) {
  const s = Math.min(56, Math.sqrt(WIDE * height / n) * 0.97), cols = Math.floor(WIDE / s), step = WIDE / cols, base = ctx.globalAlpha;
  for (let i = 0; i < n; i++) { const [fill, a] = color(i); ctx.globalAlpha = base * a; ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(M + step * (i % cols + 0.5), y + step * Math.floor(i / cols), step * 0.31, 0, 7); ctx.fill(); }
  ctx.globalAlpha = base;
}

// ── route lines ──
const lineOf = (A, B) => {
  const u = unit(A.lat, A.lon), v = unit(B.lat, B.lon), turn = Math.acos(clamp(u[0] * v[0] + u[1] * v[1] + u[2] * v[2], -1, 1)) / Math.PI, lift = 0.02 + turn * 0.5;
  return greatCirclePoints(A.lat, A.lon, B.lat, B.lon, N).map(([la, lo], i) => unit(la, lo).map(c => c * (1 + lift * Math.sin(Math.PI * i / N))));
};
function arc(ctx, scr, to, width, alpha) {
  const end = to * N;
  if (end <= 0 || alpha <= 0) return;
  ctx.beginPath();
  let up = true;
  for (let i = 0; ; i = Math.min(end, Math.floor(i) + 1)) {
    const j = Math.min(N - 1, Math.floor(i)), k = i - j, p = scr[j], q = scr[j + 1], x = mix(p[0], q[0], k), y = mix(p[1], q[1], k);
    if (p[2] && q[2]) up = true; else { if (up) ctx.moveTo(x, y); else ctx.lineTo(x, y); up = false; }
    if (i >= end) break;
  }
  const g = ctx.createLinearGradient(scr[0][0], scr[0][1], scr[N][0] + 0.01, scr[N][1]); g.addColorStop(0, MINT); g.addColorStop(1, NIGHT);
  ctx.lineCap = ctx.lineJoin = "round"; ctx.strokeStyle = g;
  ctx.globalAlpha = alpha * 0.2; ctx.lineWidth = width * 4; ctx.stroke(); ctx.globalAlpha = alpha; ctx.lineWidth = width; ctx.stroke(); ctx.globalAlpha = 1;
}
const dot = (ctx, p, r, a = 1, color = "white") => { if (p[2] || a <= 0) return; ctx.globalAlpha = a; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.fill(); ctx.globalAlpha = 1; };
const onLine = (scr, f) => { const g = f * N, j = Math.min(N - 1, Math.floor(g)), p = scr[j], q = scr[j + 1]; return { x: mix(p[0], q[0], g - j), y: mix(p[1], q[1], g - j), angle: Math.atan2(q[1] - p[1], q[0] - p[0]), hidden: p[2] }; };
// One flight, drawn as it is flown, with its two airport codes.
function fly(ctx, P, r, f, a) {
  if (a <= 0 || !r.line) return;
  const scr = r.line.map(P), A = scr[0], B = scr[N], e = onLine(scr, f);
  arc(ctx, scr, f, 6, a); dot(ctx, A, 11, a, MINT); dot(ctx, B, 11, a);
  const flat = Math.abs(B[0] - A[0]) < Math.min(170, Math.abs(B[1] - A[1])), tag = (c, s, right, gap) => text(ctx, c, s[0] + (right ? gap : 12 - gap), s[1] + 20, { size: 56, align: right ? "left" : "right" });
  ctx.globalAlpha = a; tag(r.a, A, flat || A[0] > B[0], 54); tag(r.b, B, flat || B[0] >= A[0], 88);   // room for the plane where it lands
  plane(ctx, e.x, e.y, e.angle, 6);
  ctx.globalAlpha = 1;
}
// The camera that fits a route in the lower part of the picture: [lat, lon, R, cx, cy, roll]
function frame(line, centre) {
  if (!line) return [...centre, 900, 540, 1190, 0];
  const m = line[N / 2], len = Math.hypot(...m), lat = Math.asin(m[1] / len) * DEG, lon = Math.atan2(m[0], m[2]) * DEG, v = view(lat, lon);
  let dx = 0.01, dy = 0.01;
  for (const p of line) { const q = project(v, p, 0, 0, 1); dx = Math.max(dx, Math.abs(q[0])); dy = Math.max(dy, Math.abs(q[1])); }
  return [lat, lon, clamp(Math.min(270 / dx, 330 / dy), 300, 4200), 540, 1190, 0];
}
const near = f => [f[0], f[1], f[2] * 1.025, ...f.slice(3)];   // a slow push in while a picture holds

// st: computeYearStats(). getCoords(icao) gives { lat, lon } or null, cityOf(icao) a name, flags a Map of country name to picture.
// face: the CSS font family chosen in Settings.
export function makeFilm(st, { getCoords, cityOf, flags = new Map(), face = "sans-serif" }) {
  setFace(face);
  const year = String(st.year), base = st.away.base, hours = Math.round(st.totalMins / 60);
  const place = r => {   // home first when the route touches it, and codes when both ends are the same city
    const [a, b] = r.b === base ? [r.b, r.a] : [r.a, r.b], A = getCoords(a), B = getCoords(b), same = cityOf(a) === cityOf(b);
    return { ...r, a, b, from: same ? a : cityOf(a), to: same ? b : cityOf(b), line: A && B && a !== b ? lineOf(A, B) : null };
  };
  const net = st.network.map(place).filter(r => r.line).slice(0, 60);   // shortcut: 60 route lines, the busiest; more would blur together
  const spots = [...new Map(net.flatMap(r => [[r.a, r.line[0]], [r.b, r.line[N]]]))].filter(([c]) => c !== base).map(([, p]) => p);
  const homeAt = base && getCoords(base), home = homeAt ? unit(homeAt.lat, homeAt.lon) : null;
  // the middle of everywhere flown, home counted like half of it
  const sum = [0, 1, 2].map(i => spots.reduce((s, p) => s + p[i], 0) + (home ? home[i] * Math.max(1, spots.length) : 0)), size = Math.hypot(...sum);
  const CLAT = size > 0.01 ? clamp(Math.asin(sum[1] / size) * DEG, -45, 45) : 5, CLON = size > 0.01 ? Math.atan2(sum[0], sum[2]) * DEG : 105;
  const horizon = d => [CLAT < -10 ? -40 : -22, CLON + d, 1000, 540, 2640, -8];

  // ── chapters. draw(ctx, u, P): u is seconds into the chapter, P turns a place into a screen point. cam: [seconds, ...camera]. ──
  const all = [];
  // stops: the finished pictures, for people who have animations off
  const add = (name, look, len, draw, cam, { net = 0, stops = [len - 0.4] } = {}) => all.push({ name, look, len, draw, cam, net, stops });
  const type = (name, len, draw, d, stops) => add(name, "type", len, draw, [[0.7, ...horizon(d)], [len - 0.4, ...horizon(d + 10)]], { stops });

  add("Opening", "globe", 3, ctx => { say(ctx, "Your", 340, 72); big(ctx, year, 590, 300); say(ctx, "in the air", 690, 72); },
    [[0, CLAT + 3, CLON - 42, 450, 540, 1210, -14], [2.7, CLAT + 2, CLON - 8, 470, 540, 1210, -12]], { net: 0.85 });

  type("Flights", 3, (ctx, u) => {
    say(ctx, "You flew", 330, 72); roll(ctx, st.sectors, 660, 380, seg(u, 0.1, 1.3)); say(ctx, st.sectors === 1 ? "time" : "times", 780, 84);
    const shown = inOut(seg(u, 0.3, 1.7)) * st.sectors;
    flightDots(ctx, 960, 420, st.sectors, i => [MINT, 0.12 + 0.88 * clamp(shown - i)]);
    const week = Math.round(st.sectors / (st.facts.daysInYear / 7));
    if (week > 1) { ctx.globalAlpha *= seg(u, 1, 1.4); say(ctx, `About ${week} flights a week`, 1470, 54, SOFT); }
  }, 0);

  if (st.routes.length && (st.sectors > 1 || !st.longest)) {   // a single flight has its own chapter
    const top = st.routes.map(place).reverse(), n = top.length, len = n + 2, slot = (len - 1) / n, t0 = k => 0.4 + k * slot;   // the busiest comes last
    add("Top routes", "globe", len, (ctx, u, P) => {
      const k = clamp(Math.floor((u - 0.4) / slot), 0, n - 1), r = top[k], v = u - t0(k), a = ctx.globalAlpha, last = k === n - 1;
      say(ctx, n > 1 ? "Where you flew most" : "Your route", 330, 50, SOFT);
      ctx.globalAlpha = a * (k ? seg(v, 0, 0.25) : seg(u, 0.2, 0.5));
      if (n > 1) text(ctx, String(n - k), M - 6, 560, { size: 200, align: "left", color: tint(ctx, 560, 200) });
      const x = n > 1 ? 260 : M, w = W - M - x;
      say(ctx, `${r.from} to`, 440, 54, INK, x, "left", w); say(ctx, r.to, 512, 70, "white", x, "left", w); say(ctx, count(r.n, "flight"), 582, 54, MINT, x);
      ctx.globalAlpha = a;
      fly(ctx, P, r, inOut(seg(v, 0.3, last ? 1.6 : slot - 0.1)), seg(v, 0.12, 0.35) * (last ? 1 : 1 - seg(v, slot - 0.12, slot)) * a);
    }, top.flatMap((r, k) => { const f = frame(r.line, [CLAT, CLON]); return [[t0(k) + (k ? 0.5 : 0.3), ...f], [k === n - 1 ? len - 0.4 : t0(k + 1) - 0.1, ...near(f)]]; }),
    { net: 0.13, stops: top.map((_, k) => (k === n - 1 ? len - 0.4 : t0(k + 1) - 0.13)) });
  }

  if (st.totalMins > 0) type("Hours", 5, (ctx, u) => {
    roll(ctx, hours, 660, 430, seg(u, 0.1, 1.6)); say(ctx, `${hours === 1 ? "hour" : "hours"} in the air`, 780, 84);
    const a = ctx.globalAlpha, grow = inOut(seg(u, 1.8, 3)), day = Math.round(st.dayMins / 60), d = WIDE * st.dayMins / st.totalMins;
    ctx.globalAlpha = a * seg(u, 1.7, 2.1); bar(ctx, M, 960, WIDE * grow, 74, "#24386e"); bar(ctx, M, 960, Math.min(d - (st.nightMins ? 6 : 0), WIDE * grow), 74, MINT);   // brand-ok: night blue on a canvas
    say(ctx, nf(day * grow), 1160, 110, MINT); say(ctx, "day", 1224, 52, SOFT); say(ctx, nf((hours - day) * grow), 1160, 110, NIGHT, M + WIDE, "right"); say(ctx, "night", 1224, 52, SOFT, M + WIDE, "right");
    if (st.facts.blockDays >= 1) { const d = Math.round(st.facts.blockDays); ctx.globalAlpha = a * seg(u, 2.8, 3.2); say(ctx, `That's ${d === 1 ? "a full day" : `${nf(d)} days`} without landing`, 1420, 54, SOFT); }
  }, 0);

  type("Pilot flying", 3, (ctx, u) => {
    const split = inOut(seg(u, 0.5, 1.7)) * st.sectors;
    roll(ctx, st.pf, 480, 230, seg(u, 0.1, 1.3), MINT); say(ctx, `${st.pf === 1 ? "flight" : "flights"} as pilot flying`, 562, 60);
    roll(ctx, st.pm, 800, 230, seg(u, 0.4, 1.6), PM); say(ctx, "as pilot monitoring", 882, 60);
    flightDots(ctx, 1030, 400, st.sectors, i => (i < split ? [i < st.pf ? MINT : PM, 1] : [SOFT, 0.2]));
  }, 20);

  if (st.longest) {
    const Q = 1.2, two = st.shortest.km < st.longest.km - 1, len = two ? 5 : 4;   // Q: this chapter is planned in 6 seconds and played in 5
    const list = [["Your longest flight", st.longest], ...(two ? [["Your shortest flight", st.shortest]] : [])].map(([title, r]) => {
      const A = getCoords(r.a), B = getCoords(r.b), same = cityOf(r.a) === cityOf(r.b);   // kept in the direction it was flown
      return { ...r, title, line: lineOf(A, B), words: `${same ? r.a : cityOf(r.a)} to ${same ? r.b : cityOf(r.b)}` };
    });
    if (!two) list[0].title = "Your flight";
    add(two ? "Longest and shortest" : "Your flight", "globe", len, (ctx, sec, P) => {
      const u = two ? sec * Q : sec, late = two && u >= 2.9, v = late ? u - 2.9 : u, r = list[late ? 1 : 0], a = ctx.globalAlpha, out = two && !late;
      ctx.globalAlpha = a * seg(v, 0.1, 0.5) * (out ? 1 - seg(u, 2.65, 2.9) : 1);
      say(ctx, r.title, 330, 50, SOFT); say(ctx, r.words, 412, 62, "white");
      big(ctx, r.mins ? hm(r.mins) : `${nf(r.km)} km`, 550, 130); if (r.mins) say(ctx, `${nf(r.km)} km`, 624, 50, SOFT);
      ctx.globalAlpha = 1;
      fly(ctx, P, r, inOut(seg(v, late ? 1 : 0.6, 2.6)), a * (late ? seg(v, 0.7, 1) : seg(u, 0.4, 0.8) * (out ? 1 - seg(u, 2.55, 2.8) : 1)));
    }, list.flatMap((r, k) => { const f = frame(r.line, [CLAT, CLON]); return k ? [[3.8 / Q, ...f], [5.6 / Q, ...near(f)]] : [[0.8, ...f], [two ? 2.7 / Q : len - 0.4, ...near(f)]]; }),
    { net: 0.1, stops: two ? [2.5 / Q, len - 0.3] : [len - 0.4] });
  }

  if (st.totalMins > 0) type("Months", 5, (ctx, u) => {   // a heat map: the more hours, the hotter
    const hrs = st.months.map(m => m / 60), top = Math.max(...hrs), best = hrs.indexOf(top), a = ctx.globalAlpha, gap = 14, w = (WIDE - gap * 2) / 3, h = 236;
    say(ctx, "Your busiest month", 330, 54, SOFT); big(ctx, MONTHS[best], 530, 210); ctx.globalAlpha = a * seg(u, 0.6, 1); say(ctx, count(top, "hour"), 624, 64);
    hrs.forEach((n, i) => {
      const p = outCubic(seg(u, 0.3 + i * 0.09, 0.8 + i * 0.09)), hot = inOut(seg(u, 0.6 + i * 0.09, 2 + i * 0.09)) * n / top, x = M + (i % 3) * (w + gap), y = 720 + Math.floor(i / 3) * (h + gap) + 30 * (1 - p);
      const dark = hot > 0.7 ? "#1a0b05" : "white";   // brand-ok: words on a hot or a cool tile
      ctx.globalAlpha = a * p; bar(ctx, x, y, w, h, heat(hot));
      if (i === best) { ctx.globalAlpha = a * seg(u, 2.8, 3.2) * (0.75 + 0.25 * Math.sin(u * 5)); ctx.strokeStyle = "white"; ctx.lineWidth = 6; ctx.beginPath(); ctx.roundRect(x - 3, y - 3, w + 6, h + 6, 6); ctx.stroke(); ctx.globalAlpha = a * p; }   // brand-ok: the hottest month
      say(ctx, MONTHS[i], y + 58, 42, dark, x + 22, "left", w - 44); say(ctx, nf(n * inOut(seg(u, 0.5 + i * 0.09, 1.7 + i * 0.09))), y + 190, 116, dark, x + 20, "left", w - 40);
    });
    ctx.globalAlpha = a;
  }, 0);

  const lands = st.away.countries.map(c => c.name), ports = st.away.airports;
  if (lands.length || ports) add("Away from home", "globe", 5, (ctx, u, P) => {
    const a = ctx.globalAlpha, shown = seg(u, 0.6, 2.6), first = ports || lands.length, word = ports ? "airport" : lands.length === 1 ? "country" : "countrie", x = roll(ctx, first, 500, 200, seg(u, 0.1, 1.3));
    say(ctx, "You landed at", 320, 60); say(ctx, first === 1 ? word : `${word}s`, 500, 64, INK, x + 30);
    ctx.globalAlpha = a * seg(u, 0.5, 0.9); say(ctx, ports && lands.length ? (lands.length === 1 ? "in 1 country" : `in ${Math.max(1, Math.ceil(shown * lands.length))} countries`) : "away from home", 596, 64, MINT); ctx.globalAlpha = a;
    spots.forEach((s, i) => {
      const p = P(s), n = shown * spots.length - i, ring = clamp(n / Math.max(1, spots.length / 4)); dot(ctx, p, 9, clamp(n) * a, MINT);
      if (!p[2] && ring > 0 && ring < 1) { ctx.globalAlpha = a * (1 - ring); ctx.strokeStyle = MINT; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p[0], p[1], 9 + ring * 46, 0, 7); ctx.stroke(); }
    });
    names(ctx).forEach(([s, nx, ny, sz, flag], i) => { ctx.globalAlpha = a * clamp(shown * lands.length - i); if (flag) ctx.drawImage(flag, nx, ny - sz * 0.8, sz * 1.38, sz * 0.92); text(ctx, s, nx + (flag ? sz * 1.7 : 0), ny, { size: sz, align: "left" }); });
    ctx.globalAlpha = a;
  }, [[0.9, CLAT + 6, CLON - 3, 370, 540, 1040, -10], [4.6, CLAT + 5, CLON + 5, 380, 540, 1040, -10]], { net: 0.4 });
  // the countries with their flags, in two or three columns under the globe
  let laid = null;
  function names(ctx) {
    if (laid) return laid;
    const tight = lands.length > 16, cols = tight ? 3 : lands.length > 7 ? 2 : 1, rows = tight ? 9 : 8, y0 = 1478, step = Math.min(66, 400 / Math.ceil(Math.min(lands.length, cols * rows) / cols)), wide = (WIDE - 30 * (cols - 1)) / cols;
    const over = lands.length > cols * rows, list = over ? lands.slice(0, cols * rows - 1) : lands, most = Math.min(tight ? 34 : 44, step * 0.8);
    laid = list.map((s, i) => { const flag = flags.get(s), f = fit(ctx, s, wide, 100), sz = Math.min(most, wide / (wide / f + (flag ? 1.7 : 0))); return [s, M + (i % cols) * (wide + 30), y0 + Math.floor(i / cols) * step, sz, flag]; });
    if (over) laid.push([`and ${lands.length - list.length} more`, M + (cols - 1) * (wide + 30), y0 + (rows - 1) * step, Math.min(most, fit(ctx, "and 99 more", wide, most))]);
    return laid;
  }

  if (st.pax.sectors) type("Passengers", 10, (ctx, u) => {
    roll(ctx, st.pax.total, 500, 300, seg(u, 0.1, 1.7)); say(ctx, `${st.pax.total === 1 ? "person" : "people"} flew with you`, 620, 72);
    passengers(ctx, u, st.pax.total, Math.round(st.pax.avgSector), st.types[0]?.[0], (s, y, size) => say(ctx, s, y, size, INK, W / 2, "center"));
  }, 5, [1.8, 6, 9.4]);

  const types = st.types.slice(0, 4);
  if (types.length) type("Aircraft", 6, (ctx, u) => fleet(ctx, u, types, (s, y, size) => say(ctx, s, y, size)), 25);

  const { laps, moonTrips } = st.facts, SPEED = 1.2, sky = [];   // Distance is planned in 6 seconds and played in 5.
    // sky: things drawn round the globe, behind and in front
  if (st.km > 0) {
    add("Distance", "globe", 5, (ctx, sec) => {
      const u = sec * SPEED, late = u >= 3, a = ctx.globalAlpha, p = inOut(seg(u, 0.4, 2.3));
      ctx.globalAlpha = a * (late ? seg(u, 3.05, 3.4) : 1 - seg(u, 2.75, 3));
      if (!late) { big(ctx, laps >= 1 ? (laps * p).toFixed(1) : pct(laps * p), 540, 270); say(ctx, laps >= 1 ? "times round the Earth" : "of the way round the Earth", 640, 72); return; }
      const x = big(ctx, nf(st.km), 470, 190, 780); say(ctx, "km", 470, 72, INK, x + 20);
      const lines = moonTrips < 1 ? [`That's ${pct(moonTrips)} of the way`, "to the Moon"] : moonTrips < 2 ? ["To the Moon", `and ${Math.round((moonTrips - 1) * 100)}% of the way back`] : ["To the Moon and back,", `${(moonTrips / 2).toFixed(1)} times`];
      say(ctx, lines[0], 580, 64); say(ctx, lines[1], 660, 64);
    }, [[0.8, CLAT + 10, CLON + 8, 320, 540, 1150, -12], [3 / SPEED, CLAT + 10, CLON + 46, 320, 540, 1150, -12], [3.9 / SPEED, CLAT + 10, CLON + 24, EARTH.R, EARTH.x, EARTH.y, -12], [4.7, CLAT + 10, CLON + 38, EARTH.R, EARTH.x, EARTH.y, -12]], { stops: [2.6 / SPEED, 4.7] });
    sky.push(all.at(-1));
  }

  add("Closing", "globe", 3, (ctx, u) => { big(ctx, year, 480, 220); say(ctx, count(st.sectors, "flight") + (hours ? `, ${count(hours, "hour")}` : ""), 576, 64); signOff(ctx, 1600, outCubic(seg(u, 0.7, 1.2))); },
    [[0.8, CLAT + 5, CLON + 4, 450, 540, 1080, -12], [3, CLAT + 5, CLON + 10, 455, 540, 1080, -12]], { net: 0.85, stops: [3] });

  // ── the timeline ──
  let t0 = 0, lon = null; const camera = [], glow = [];
  for (const c of all) {
    c.start = t0; t0 += c.len; c.end = t0; c.stops = c.stops.map(s => c.start + s);
    for (const [s, ...k] of c.cam) { if (lon !== null) while (Math.abs(k[1] - lon) > 180) k[1] += k[1] < lon ? 360 : -360; lon = k[1]; camera.push([c.start + s, ...k]); }   // turn the short way round
    glow.push([c.start, c.start ? 0 : c.net], [c.start + 0.6, c.net], [c.end - 0.4, c.net], [c.end, t0 && c === all.at(-1) ? c.net : 0]);
  }
  const dur = t0, hoursAt = all.find(c => c.name === "Hours")?.start ?? -99;

  function draw(ctx, t) {
    const c = all.findLast(x => t >= x.start) || all[0], u = t - c.start, last = c === all.at(-1);
    const [lat, clon, R, cx, cy, tip] = [1, 2, 3, 4, 5, 6].map(i => keys(t, camera.map(k => [k[0], k[i]]))), v = view(lat, clon, tip), P = p => project(v, p, cx, cy, R);
    ctx.globalAlpha = 1; ctx.fillStyle = "#050914"; ctx.fillRect(0, 0, W, H);   // brand-ok: the night sky
    stars(ctx, clamp((clon - CLON) * -1.4, -90, 90), clamp((1190 - cy) * 0.05, -90, 90), 0.8);
    const day = seg(t, hoursAt + 0.5, hoursAt + 4.8), turn = day * TAU, E = { cx, cy, R }, su = sky.length ? (t - sky[0].start) * SPEED : -1;   // in Hours, daylight crosses the horizon once
    rings(ctx, su, laps, E, false);
    drawGlobe(ctx, "globe", { v, ...E, night: 1 - Math.sin(Math.PI * day), sun: [Math.sin(turn - 2.2), 0.5, Math.cos(turn - 2.2)] });
    const real = seg(su, 3.1, 3.7) * (1 - seg(su, 5.75, 6)); if (real) { ctx.globalAlpha = real; drawGlobe(ctx, "earth", { v, ...E, sun: SUN, cloudTurn: su * 0.004 }); ctx.globalAlpha = 1; }   // the Earth as it looks from space
    rings(ctx, su, laps, E, true); moonTrip(ctx, su, moonTrips);

    // the whole network: bright when it is the subject, faint behind one route
    const a = keys(t, glow);
    if (a > 0.01) net.forEach((r, n) => {
      const late = 1.3 * n / net.length, grow = t < 4 ? outCubic(seg(t, 0.2 + late, 1.4 + late)) : 1; if (!grow) return;
      const scr = r.line.map(P); arc(ctx, scr, grow, 3.2, a);
      if (grow < 0.98) return;
      dot(ctx, scr[N], 6, a);
      if (a > 0.5 && n < 16) { const f = (t * (0.16 + hash(n) * 0.09) + hash(n + 40)) % 2, e = onLine(scr, f > 1 ? 2 - f : f); if (!e.hidden) plane(ctx, e.x, e.y, e.angle + (f > 1 ? Math.PI : 0), 2.1); }
    });
    if (a > 0.3 && home) dot(ctx, P(home), 9, 1, MINT);

    if (c.look === "globe") { const g = ctx.createLinearGradient(0, 0, 0, 860); g.addColorStop(0, "rgba(5,9,20,.94)"); g.addColorStop(0.68, "rgba(5,9,20,.72)"); g.addColorStop(1, "rgba(5,9,20,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, 860); }   // brand-ok: shade behind the words
    ctx.save(); ctx.globalAlpha = (c.start ? outCubic(seg(u, 0, 0.35)) : 1) * (last ? 1 : 1 - seg(t, c.end - 0.25, c.end)); c.draw(ctx, u, P); ctx.restore();
  }
  const words = [...lands, ...st.types.map(t => t[0]), ...st.network.flatMap(r => [cityOf(r.a), cityOf(r.b)])];   // names the fonts must cover
  return { dur, words, chapters: all.map(({ name, look, start, end, stops }) => ({ name, look, start, end, stops })), draw };
}

// Laps round the Earth: far half behind it, near half in front. u is seconds into Distance.
function rings(ctx, u, laps, E, front) {
  const a = seg(u, 0.7, 1) * (1 - seg(u, 2.8, 3.2)), turns = laps * inOut(seg(u, 0.8, 2.5)), tilt = -0.32, step = Math.min(0.022, 0.36 / laps);
  if (a <= 0) return;
  const pt = g => { const r = E.R * (1.17 + step * g / TAU), x = r * Math.cos(g), y = r * 0.3 * Math.sin(g); return [E.cx + x * Math.cos(tilt) - y * Math.sin(tilt), E.cy + x * Math.sin(tilt) + y * Math.cos(tilt)]; };
  ctx.lineWidth = 3.5; ctx.lineCap = "round";
  for (let i = 0; i < Math.ceil(turns); i++) {
    const s = i * TAU + (front ? 0 : Math.PI), e = Math.min(s + Math.PI, turns * TAU);
    if (e <= s) continue;
    ctx.beginPath(); for (let j = 0; j <= 40; j++) { const p = pt(mix(s, e, j / 40)); if (j) ctx.lineTo(...p); else ctx.moveTo(...p); }
    ctx.strokeStyle = `hsl(${mix(168, 222, i / laps)} 80% 66%)`; ctx.globalAlpha = a * (front ? 0.95 : 0.4); ctx.stroke();   // brand-ok: mint to blue, lap by lap
  }
  const g = turns * TAU, p = pt(g), q = pt(g + 0.02);
  if (Math.sin(g) >= 0 === front) { ctx.globalAlpha = a; plane(ctx, p[0], p[1], Math.atan2(q[1] - p[1], q[0] - p[0]), front ? 5 : 3.4); }
  ctx.globalAlpha = 1;
}
const EARTH = { x: 270, y: 1500, R: 190 }, SUN = [-0.55, 0.42, 0.72];
// Out to the Moon, round the back of it and home, as far as the year's distance goes. trips: 1 = there, 2 = there and back.
function moonTrip(ctx, u, trips) {
  const a = seg(u, 3.1, 3.8) * (1 - seg(u, 5.75, 6)); if (a <= 0) return;
  const m = [735, 1060], e = [EARTH.x, EARTH.y], r = 320, back = inOut(seg(u, 3.1, 3.9));
  ctx.globalAlpha = a; drawGlobe(ctx, "moon", { v: view(6, -8 + (u - 3) * 1.5, 8), cx: m[0] + (1 - back) * 300, cy: m[1] - (1 - back) * 160, R: 235, sun: SUN }); ctx.globalAlpha = 1;
  const q = (s, A, B, C) => [0, 1].map(i => (1 - s) ** 2 * A[i] + 2 * s * (1 - s) * B[i] + s * s * C[i]);
  const path = x => {
    if (x < 0.5) return q(x / 0.5, [e[0], e[1] - EARTH.R], [230, m[1] - r], [m[0], m[1] - r]);
    if (x < 0.8) { const g = -Math.PI / 2 + (x - 0.5) / 0.3 * Math.PI; return [m[0] + r * 0.86 * Math.cos(g), m[1] + r * Math.sin(g)]; }
    return q((x - 0.8) / 0.2, [m[0], m[1] + r], [m[0] - 120, m[1] + r], [e[0] + EARTH.R, e[1] - 20]);
  };
  const far = trips < 1 ? trips * 0.65 : 0.65 + Math.min(1, trips - 1) * 0.35, to = far * inOut(seg(u, 3.7, 5.4));   // 0.65 is behind the Moon
  ctx.beginPath(); for (let i = 0; i <= 120; i++) { const p = path(to * i / 120); if (i) ctx.lineTo(...p); else ctx.moveTo(...p); }
  ctx.lineCap = "round"; ctx.strokeStyle = MINT; ctx.globalAlpha = a * 0.2; ctx.lineWidth = 18; ctx.stroke(); ctx.globalAlpha = a; ctx.lineWidth = 4.5; ctx.stroke();
  const p = path(to), n = path(Math.min(1, to + 0.004)), b = path(Math.max(0, to - 0.004)); plane(ctx, p[0], p[1], Math.atan2(n[1] - b[1], n[0] - b[0]), 5); ctx.globalAlpha = 1;
}
