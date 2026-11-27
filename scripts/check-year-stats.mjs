// Checks the Year in Review's numbers and the Moon flight's timeline (the parts a typo would silently break).
// Run: npm run check:yearstats
import assert from "node:assert/strict";
import { computeYearStats, daysInYear, KM_PER_NM, EARTH_KM, MOON_KM, ROUND_KM } from "../src/yearStats.js";
import { greatCircleKm } from "../src/routeMapStats.js";
import { makeFlight, FLIGHT_MS } from "../src/moonFlight.js";
import { ORBIT, TAU, ringStep, orbitMs, orbitPoint, lapRings, orbitState } from "../src/earthOrbit.js";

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

console.log(`\n${passed} checks passed`);
