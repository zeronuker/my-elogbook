// Checks the Year in Review's numbers, the Moon flight's timeline and the story's helpers (the parts a typo would silently break).
// Run: npm run check:yearstats
import assert from "node:assert/strict";
import { computeYearStats, daysInYear, KM_PER_NM, EARTH_KM, MOON_KM, ROUND_KM, moonLines, nf, plural } from "../src/yearStats.js";
import { countryOf, isoOf, isoOfAirport } from "../src/icaoCountries.js";
import { makerOf } from "../src/aircraftMakers.js";
import { deal } from "../src/deal.js";
import { greatCircleKm } from "../src/routeMapStats.js";
import { makeFlight, FLIGHT_MS } from "../src/moonFlight.js";
import { ORBIT, TAU, ringStep, orbitMs, orbitPoint, lapRings, orbitState } from "../src/earthOrbit.js";
import { BODY, FLAT_TEXTURES, bodyRotation, makeGlobe, makeMilkyWay, makeStars, mips, starLook } from "../src/planets.js";

let passed = 0;
const check = (name, fn) => {
  fn();
  passed++;
  console.log("ok  ", name);
};

const P = {
  WMKK: { lat: 2.7456, lon: 101.7099 }, WSSS: { lat: 1.3502, lon: 103.9944 }, WMKP: { lat: 5.2971, lon: 100.277 },
  RJAA: { lat: 35.7647, lon: 140.3864 },
};
const getCoords = c => P[String(c || "").toUpperCase().trim()] || null;
const getMinutes = r => ({ day: r._d || 0, night: r._n || 0 });
const row = (date, dep, arr, o = {}) => ({ date, departure: dep, arrival: arr, type: o.type ?? "B737-800", pilotFlying: o.pf ? "YES" : "", _d: o.d || 0, _n: o.n || 0 });

const data = {
  "0-2025": [
    row("2", "WMKK", "WSSS", { pf: 1, d: 40, n: 10 }),
    row("2", "WSSS", "WMKK", { d: 30, n: 25 }),
    row("5", "WMKK", "WMKP", { pf: 1, d: 45 }),
    row("5", "WMKP", "WMKK", { n: 50 }),
    row("9", "WMKK", "RJAA", { pf: 1, type: "B737-8", d: 200, n: 150 }),
    row("9", "WMKK", "XXXX", { type: "B737-8", d: 60 }),          // airport not in the coordinates list
    { date: "", type: "", departure: "", arrival: "", pilotFlying: "", _d: 10 },   // hours but no sector
    row("12", "WMKK", "WMKK", { d: 20 }),                           // a circuit
  ],
  "1-2025": [row("3", "WSSS", "WMKK", { pf: 1, d: 30 })],
  "0-2024": [row("1", "WMKK", "WSSS", { d: 99 })],
};

check("years: leap years have 366 days", () => {
  assert.equal(daysInYear(2024), 366);
  assert.equal(daysInYear(2025), 365);
  assert.equal(daysInYear(2100), 365);
  assert.equal(daysInYear(2000), 366);
});

const s = computeYearStats(data, 2025, getMinutes, getCoords);

check("hours count every row; sectors use the monthly table's rule; other years are left out", () => {
  assert.equal(s.sectors, 8);
  assert.equal(s.dayMins, 435);
  assert.equal(s.nightMins, 235);
  assert.equal(s.totalMins, 670);
  assert.deepEqual(s.months.slice(0, 3), [640, 30, 0]);
  assert.equal(s.months.reduce((a, b) => a + b, 0), s.totalMins);
  assert.equal(computeYearStats(data, 2024, getMinutes, getCoords).totalMins, 99);
});

check("Pilot Flying counts YES, every other sector is Pilot Monitoring", () => {
  assert.equal(s.pf, 4);
  assert.equal(s.pm, 4);
  assert.equal(s.pf + s.pm, s.sectors);
});

check("days flown and the busiest day (ties go to the longer day)", () => {
  assert.equal(s.daysFlown, 5);
  assert.deepEqual({ m: s.busiestDay.m, d: s.busiestDay.d, n: s.busiestDay.n, mins: s.busiestDay.mins }, { m: 0, d: 9, n: 2, mins: 410 });
});

check("distance: unknown airports are counted, not measured; a circuit adds nothing", () => {
  const km = (a, b) => greatCircleKm(P[a], P[b]);
  const expected = 2 * km("WMKK", "WSSS") + 2 * km("WMKK", "WMKP") + km("WMKK", "RJAA") + km("WSSS", "WMKK");
  assert.ok(Math.abs(s.km - expected) < 1e-6);
  assert.equal(s.notCounted, 1);
});

check("records: longest, shortest (never a circuit) and longest by time", () => {
  assert.equal(s.longest.a + s.longest.b, "WMKKRJAA");
  assert.ok(s.longest.km > 5350 && s.longest.km < 5450);
  assert.deepEqual([s.shortest.a, s.shortest.b].sort(), ["WMKK", "WSSS"]);
  assert.ok(s.shortest.km > 280 && s.shortest.km < 320);
  assert.deepEqual(s.longestTime, { a: "WMKK", b: "RJAA", mins: 350, day: 9, month: 0 });
});

check("most flown sectors count both directions together", () => {
  assert.deepEqual(s.routes.map(r => [r.a, r.b, r.n]), [["WMKK", "WSSS", 3], ["WMKK", "WMKP", 2], ["RJAA", "WMKK", 1], ["WMKK", "XXXX", 1]]);
});

check("airports, most visited, countries and aircraft hours", () => {
  assert.equal(s.airports, 5);
  assert.deepEqual(s.busiest, { icao: "WMKK", n: 9 });
  assert.deepEqual(s.countries, ["Japan", "Malaysia", "Singapore"]);
  assert.deepEqual(s.types, [["B737-8", 410], ["B737-800", 250]]);
});

check("comparisons: nautical miles, laps, Moon and the share of the year", () => {
  assert.ok(Math.abs(s.facts.nm - s.km / KM_PER_NM) < 1e-9);
  assert.ok(Math.abs(s.facts.laps - s.km / EARTH_KM) < 1e-9);
  assert.ok(Math.abs(s.facts.moonTrips - s.km / MOON_KM) < 1e-9);
  assert.ok(Math.abs(s.facts.roundShare - s.km / ROUND_KM) < 1e-9);
  assert.ok(Math.abs(s.facts.yearShare - 670 / 1440 / 365) < 1e-12);
  assert.equal(computeYearStats(data, 2024, getMinutes, getCoords).facts.daysInYear, 366);
});

check("an empty year has nothing to show", () => {
  const e = computeYearStats(data, 2030, getMinutes, getCoords);
  assert.equal(e.sectors, 0);
  assert.equal(e.km, 0);
  assert.equal(e.longest, null);
  assert.equal(e.busiestDay, null);
  assert.deepEqual(e.routes, []);
});

// ── Moon flight ──
const Lo = 270, La = 63, Lb = 270, KM = 584310;
const frames = fl => [...Array.from({ length: Math.floor(FLIGHT_MS / 16) + 1 }, (_, i) => fl(i * 16)), fl(FLIGHT_MS)];   // one every 16 ms, then the exact finish

check("flight: starts at launch, ends at the year's distance", () => {
  const fl = makeFlight(Lo, La, Lb, KM);
  const a = fl(0), z = fl(FLIGHT_MS);
  assert.equal(a.s, 0);
  assert.equal(a.km, 0);
  assert.equal(a.stat, "LAUNCH");
  assert.equal(a.flame, true);
  assert.ok(Math.abs(z.km - KM) < 1e-6);
  assert.equal(z.k, "b");
  assert.equal(z.stat, "YEAR END · 52% OF THE WAY HOME");
  assert.equal(z.done, true);
  assert.equal(fl(-500).s, 0);          // the first animation frame can arrive with a slightly negative time
});

check("flight: out, round the Moon, then home, never going back", () => {
  const order = frames(makeFlight(Lo, La, Lb, KM)).map(f => f.k).join("").replace(/(.)\1+/g, "$1");
  assert.equal(order, "oab");
});

check("flight: smooth, with no bump where the legs meet and a slower pass by the Moon", () => {
  const f = frames(makeFlight(Lo, La, Lb, KM)).slice(0, -1);   // steady 16 ms frames, without the short last one
  const steps = f.slice(1).map((x, i) => x.s - f[i].s);
  assert.ok(steps.every(v => v >= 0), "never goes backwards");
  const maxStep = Math.max(...steps);
  const maxJerk = Math.max(...steps.slice(1).map((v, i) => Math.abs(v - steps[i])));
  assert.ok(maxJerk < 0.04 * maxStep, `speed changes by ${(maxJerk / maxStep * 100).toFixed(1)}% in one frame`);
  const moonStep = steps[f.findIndex(x => x.k === "a" && x.u > 0.5) - 1];
  assert.ok(moonStep < 0.7 * maxStep, "slows down round the Moon");
});

check("flight: short of the Moon it stops on the way out", () => {
  const f = frames(makeFlight(Lo, La, Lb, 200000));
  assert.ok(f.every(x => x.k === "o"));
  const z = f[f.length - 1];
  assert.ok(Math.abs(z.km - 200000) < 1e-6);
  assert.equal(z.stat, "YEAR END · 52% OF THE WAY TO THE MOON");
});

check("flight: more than one round trip ends back home with the real total", () => {
  const z = makeFlight(Lo, La, Lb, 1000000)(FLIGHT_MS);
  assert.equal(z.k, "b");
  assert.ok(Math.abs(z.u - 1) < 1e-9);
  assert.ok(Math.abs(z.km - 1000000) < 1e-6);
  assert.equal(z.stat, "YEAR END · BACK HOME");
});

// ── Around the Earth orbit ──
const dist = p => Math.hypot(p[0] - ORBIT.cx, p[1] - ORBIT.cy);

check("orbit: starts clear of the Earth and each lap sits one ring further out", () => {
  assert.ok(dist(orbitPoint(0, 4.6)) >= 40, "clear of the globe");
  assert.ok(Math.abs(dist(orbitPoint(TAU, 4.6)) - dist(orbitPoint(0, 4.6)) - ringStep(4.6)) < 1e-9);
  assert.ok(ringStep(23.2) < ringStep(4.6) && ringStep(1) === 8, "a big year gets thinner rings");
});

check("orbit: in front of the Earth for half of each lap, behind for the other half", () => {
  assert.ok(orbitPoint(Math.PI / 2, 4.6)[2] > 0);
  assert.ok(orbitPoint(3 * Math.PI / 2, 4.6)[2] < 0);
  assert.ok(orbitPoint(TAU + Math.PI / 2, 4.6)[2] > 0);
});

check("orbit: one ring per lap, the last one partial, and the rings join up", () => {
  const r = lapRings(4.6);
  assert.equal(r.length, 5);
  assert.deepEqual(r.map(x => x.a0), [0, 1, 2, 3, 4].map(i => i * TAU));
  assert.ok(Math.abs(r[4].a1 - 4.6 * TAU) < 1e-9);
  const full = lapRings(3), p = orbitPoint(TAU, 3);
  assert.ok(full[0].d.startsWith("M") && full[0].d.endsWith(`L${p[0].toFixed(1)} ${p[1].toFixed(1)}`));
  assert.ok(full[1].d.startsWith(`M${p[0].toFixed(1)} ${p[1].toFixed(1)}`));
  assert.equal(lapRings(0.4).length, 1);
});

check("orbit: takes longer for more laps, up to 9 s, and stops on the year's last lap", () => {
  assert.ok(orbitMs(2.3) < orbitMs(4.6) && orbitMs(4.6) < orbitMs(13.9));
  assert.equal(orbitMs(100), 9000);
  const a = orbitState(0, 4.6), z = orbitState(orbitMs(4.6), 4.6);
  assert.deepEqual([a.angle, a.lap, a.done], [0, 1, false]);
  assert.ok(Math.abs(z.angle - 4.6 * TAU) < 1e-9);
  assert.deepEqual([z.lap, z.done], [5, true]);
  assert.equal(orbitState(Infinity, 0.4).lap, 1);
  assert.equal(orbitState(-300, 4.6).angle, 0);
});

check("orbit: smooth, never going backwards", () => {
  const ms = orbitMs(4.6), s = Array.from({ length: Math.floor(ms / 16) }, (_, i) => orbitState(i * 16, 4.6).angle);
  const steps = s.slice(1).map((x, i) => x - s[i]);
  assert.ok(steps.every(d => d >= 0));
  const maxStep = Math.max(...steps), maxJerk = Math.max(...steps.slice(1).map((d, i) => Math.abs(d - steps[i])));
  assert.ok(maxJerk < 0.04 * maxStep, `speed changes by ${(maxJerk / maxStep * 100).toFixed(1)}% in one frame`);
});

// ── Earth, Moon and stars ──
const paint = (R, cfg) => { const g = makeGlobe(R, cfg), out = new Uint8ClampedArray(g.S * g.S * 4); g.draw(out, 0, 0); return { S: g.S, out }; };
const px = (p, x, y) => { const o = (y * p.S + x) * 4; return { r: p.out[o], g: p.out[o + 1], b: p.out[o + 2], a: p.out[o + 3] }; };

check("globe: a round disc with a soft edge and clear space around it", () => {
  const p = paint(40, { ...BODY.moon, tex: FLAT_TEXTURES.moon });
  assert.equal(px(p, 0, 0).a, 0);
  assert.equal(px(p, p.S / 2, p.S / 2).a, 255);
  assert.ok(px(p, p.S - 1, p.S / 2).a === 0);
});

check("globe: the Sun is on the upper left, so the left is lit and the right is in shadow", () => {
  const p = paint(40, { ...BODY.moon, tex: FLAT_TEXTURES.moon }), y = p.S / 2;
  assert.ok(px(p, p.S / 2 - 25, y).r > px(p, p.S / 2 + 25, y).r + 40, "left brighter than right");
  assert.ok(px(p, p.S / 2 - 15, p.S / 2 - 15).r > px(p, p.S / 2 + 15, p.S / 2 + 15).r, "upper left brighter than lower right");
});

check("globe: turning it carries the surface from left to right", () => {
  const W = 64, H = 32, d = new Uint8ClampedArray(W * H * 4).fill(0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; d[o + 3] = 255; if (x === 32 || x === 31) d[o] = d[o + 1] = d[o + 2] = 255; }   // one bright line down the middle of the map
  const g = makeGlobe(40, { roll: 0, pitch: 0, ambient: 1, atmosphere: false, tex: { tex: mips(d, W, H, 4, 1) } });
  const brightest = turn => { const out = new Uint8ClampedArray(g.S * g.S * 4); g.draw(out, turn, 0); let best = 0, at = 0; for (let x = 0; x < g.S; x++) { const v = out[((g.S >> 1) * g.S + x) * 4]; if (v > best) { best = v; at = x; } } return at; };
  assert.ok(Math.abs(brightest(0) - g.S / 2) <= 2, "the line starts in the middle");
  assert.ok(brightest(0.05) > brightest(0) + 5, "then moves right");
});

check("rotation: the Earth opens over Southeast Asia, the Moon turns 4 times slower, clouds drift ahead", () => {
  assert.ok(Math.abs(-bodyRotation("earth", 0).ground * 360 - 105) < 1e-9);
  assert.equal(bodyRotation("moon", 0).ground, 0);
  assert.ok(Math.abs(bodyRotation("earth", 24).ground - bodyRotation("earth", 0).ground - 1) < 1e-9, "one Earth turn in 24 s");
  assert.ok(Math.abs(bodyRotation("moon", 96).ground - 1) < 1e-9, "one Moon turn in 96 s");
  const e0 = bodyRotation("earth", 0), e1 = bodyRotation("earth", 10);
  assert.ok(Math.abs((e1.clouds - e0.clouds) / (e1.ground - e0.ground) - 1.16) < 1e-9);
});

check("globe: the plain Earth shown before the textures arrive is blue with a lit atmosphere", () => {
  const p = paint(40, { ...BODY.earth, tex: FLAT_TEXTURES.earth }), m = px(p, p.S / 2 - 10, p.S / 2);
  assert.ok(m.b > m.r + 30 && m.a === 255);
  assert.ok(px(p, p.S / 2 - 38, p.S / 2).b > 150, "blue air at the edge");
});

check("stars: repeatable, inside the sky, and they twinkle within bounds", () => {
  const a = makeStars(340, 160, 7), b = makeStars(340, 160, 7);
  assert.deepEqual(a, b);
  assert.equal(a.length, 340);
  assert.ok(a.every(s => s.x >= 0 && s.x <= 340 && s.y >= 0 && s.y <= 160));
  let moved = 0;
  for (const s of a) {
    let lo = 1, hi = 0;
    for (let t = 0; t < 12; t += 0.05) { const l = starLook(s, t); assert.ok(l.tw >= 0 && l.tw <= 1 && l.a >= 0 && l.a <= 0.9); lo = Math.min(lo, l.tw); hi = Math.max(hi, l.tw); }
    if (hi - lo > 0.5) moved++;
  }
  assert.ok(moved > a.length * 0.8, "most stars visibly twinkle");
});

check("sky: the Milky Way is faint, and mip levels halve", () => {
  const m = makeMilkyWay(170, 80);
  assert.equal(m.data.length, 170 * 80 * 4);
  let top = 0; for (let i = 3; i < m.data.length; i += 4) top = Math.max(top, m.data[i]);
  assert.ok(top > 5 && top <= 60);
  assert.deepEqual(mips(new Uint8ClampedArray(8 * 4), 8, 4, 1, 3).map(l => [l.w, l.h]), [[8, 4], [4, 2], [2, 1]]);
});

// ── the story: away from home, photo deal, flags, manufacturers ──
const awayOf = home => computeYearStats(data, 2025, getMinutes, getCoords, home).away;

check("away: the home base from Settings and its country are left out", () => {
  const a = awayOf("WMKK · Kuala Lumpur");
  assert.equal(a.base, "WMKK");
  assert.equal(a.airports, 4);                       // WSSS, WMKP, RJAA and the unlisted XXXX
  assert.deepEqual(a.busiest, { icao: "WSSS", n: 3 });
  assert.deepEqual(a.countries, [{ name: "Japan", iso: "JP", n: 1 }, { name: "Singapore", iso: "SG", n: 1 }]);   // landings; Malaysia is home
});

check("away: with no usable Settings text, home is the most visited airport; an ICAO code is found anywhere in the text", () => {
  assert.equal(awayOf("").base, "WMKK");
  assert.equal(awayOf("Kuala Lumpur").base, "WMKK");
  assert.equal(awayOf("HOME WSSS").base, "WSSS");   // HOME is four capitals but not an airport
  const a = awayOf("WSSS");
  assert.deepEqual(a.busiest, { icao: "WMKK", n: 9 });
  assert.deepEqual(a.countries.map(c => [c.name, c.n]), [["Malaysia", 5], ["Japan", 1]]);
});

check("passengers: totals and averages count only sectors with a passenger count", () => {
  const D = { "0-2025": [row("2", "WMKK", "WSSS"), row("3", "WSSS", "WMKK"), row("4", "WMKK", "WSSS")], "2-2025": [row("1", "WMKK", "WSSS")] };
  const known = new Map([[D["0-2025"][0], 140], [D["0-2025"][1], 100], [D["0-2025"][2], null], [D["2-2025"][0], 60]]);
  const p = computeYearStats(D, 2025, getMinutes, getCoords, "", r => known.get(r)).pax;
  assert.equal(p.total, 300);
  assert.equal(p.sectors, 3);                              // the sector with no count is left out
  assert.equal(p.avgSector, 100);
  assert.deepEqual([p.months[0], p.months[1], p.months[2]], [240, 0, 60]);
  assert.equal(p.avgMonth, 150);                           // two months have passenger counts
  const none = computeYearStats(D, 2025, getMinutes, getCoords).pax;   // no passenger lookup at all
  assert.deepEqual([none.total, none.sectors, none.avgSector, none.avgMonth], [0, 0, 0, 0]);
});

check("away: an empty year has no away figures", () => {
  const e = computeYearStats(data, 2030, getMinutes, getCoords, "WMKK").away;
  assert.deepEqual([e.airports, e.busiest, e.countries], [0, null, []]);
});

check("deal: n different photos in a random order, the same for the same random source, and the list is left alone", () => {
  const list = Array.from({ length: 15 }, (_, i) => i), seeded = seed => { let x = seed; return () => (x = (x * 16807) % 2147483647) / 2147483647; };
  const a = deal(list, 13, seeded(7)), b = deal(list, 13, seeded(7)), c = deal(list, 13, seeded(8));
  assert.equal(a.length, 13);
  assert.equal(new Set(a).size, 13);
  assert.ok(a.every(v => list.includes(v)));
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.deepEqual(list, Array.from({ length: 15 }, (_, i) => i));
  assert.equal(deal(list, 20).length, 15);
});

check("flags: every country the airport codes can give has a flag code", () => {
  assert.equal(isoOf("Malaysia"), "MY");
  assert.equal(isoOfAirport("WSSS"), "SG");
  assert.equal(isoOfAirport("OMDB"), "AE");
  assert.equal(isoOfAirport("XXXX"), null);
  const L = "ABCDEFGHIJKLMNOPQRSTUVWXYZ", missing = [];
  for (const a of L) for (const b of L) { const name = countryOf(a + b + "AA"); if (name && !isoOf(name)) missing.push(name); }
  assert.deepEqual([...new Set(missing)], []);
});

check("aircraft makers: common types are recognised, odd ones are left blank", () => {
  const cases = { A320: "AIRBUS", A20N: "AIRBUS", "A330-300": "AIRBUS", B738: "BOEING", "B737-800": "BOEING", B38M: "BOEING", B77W: "BOEING", "B787-9": "BOEING",
    E190: "EMBRAER", "ATR 72": "ATR", AT76: "ATR", DH8D: "DE HAVILLAND", Q400: "DE HAVILLAND", CRJ9: "BOMBARDIER", C919: "COMAC" };
  for (const [t, m] of Object.entries(cases)) assert.equal(makerOf(t), m, t);
  for (const t of ["", null, "XYZ", "A109", "C172"]) assert.equal(makerOf(t), null, String(t));
});

check("wording: thousands separators, plurals and the Moon captions", () => {
  assert.equal(nf(1234567.4), "1,234,567");
  assert.equal(plural(1, "sector"), "1 sector");
  assert.equal(plural(2, "sector"), "2 sectors");
  assert.equal(moonLines(MOON_KM / 2)[0][1], "You covered 192,200 km this year, about 50% of the way to the Moon.");
  assert.equal(moonLines(MOON_KM * 1.5).at(-1)[1], "That's 75% of the full 768,800 km round trip.");
  assert.equal(moonLines(ROUND_KM * 2)[0][1], "That's 2.0 round trips to the Moon.");
});

console.log(`\n${passed} checks passed`);
