// Checks the Year in Review's numbers and the film's chapters (the parts a typo would silently break).
// Run: npm run check:yearstats
import assert from "node:assert/strict";
import { computeYearStats, daysInYear, KM_PER_NM, EARTH_KM, MOON_KM, ROUND_KM } from "../src/yearStats.js";
import { countryOf, isoOf } from "../src/icaoCountries.js";
import { greatCircleKm } from "../src/routeMapStats.js";
import { makeFilm } from "../src/yearFilm/film.js";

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

// ── away from home ──
const awayOf = home => computeYearStats(data, 2025, getMinutes, getCoords, home).away;

check("away: the home base from Settings and its country are left out", () => {
  const a = awayOf("WMKK · Kuala Lumpur");
  assert.equal(a.base, "WMKK");
  assert.equal(a.airports, 4);                       // WSSS, WMKP, RJAA and the unlisted XXXX
  assert.deepEqual(a.busiest, { icao: "WSSS", n: 3 });
  assert.deepEqual(a.countries, [{ name: "Japan", n: 1 }, { name: "Singapore", n: 1 }]);   // landings; Malaysia is home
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

// ── the film ──
const cityOf = c => ({ WMKK: "Kuala Lumpur", WSSS: "Singapore", WMKP: "Penang", RJAA: "Tokyo" })[c] || c;
const filmOf = (d, o = {}) => makeFilm(computeYearStats(d, 2025, getMinutes, getCoords, "WMKK", o.pax), { getCoords, cityOf });
const names = f => f.chapters.map(c => c.name);
const year = { "0-2025": [["WMKK", "WSSS"], ["WMKK", "WMKP"], ["WMKK", "RJAA"], ["WSSS", "RJAA"], ["WMKP", "WSSS"]].map(([a, b], i) => row(String(i + 1), a, b, { d: 60, n: 30, pf: 1 })) };

check("network: every pair flown once, busiest first; longest and shortest carry their block time", () => {
  assert.deepEqual(s.network.slice(0, s.routes.length), s.routes);
  assert.equal(new Set(s.network.map(r => r.a + r.b)).size, s.network.length);
  assert.equal(s.longest.mins, 350);
});

// chapters run end to end, stops sit inside them, and the music's two big hits land on a new bar
const sound = f => {
  f.chapters.forEach((c, i) => {
    assert.equal(c.start, i ? f.chapters[i - 1].end : 0);
    assert.ok(c.end > c.start && c.stops.length && c.stops.every(t => t > c.start && t <= c.end), c.name);
  });
  assert.equal(f.chapters.at(-1).end, f.dur);
  assert.equal(f.music.back % 4, 0);
  assert.equal(f.music.reveal % 4, 0);
  assert.equal(f.music.changes.length, f.chapters.length - 1);
};

check("film: a full year has 12 chapters in 82 seconds", () => {
  const f = filmOf(year, { pax: () => 150 });
  assert.deepEqual(names(f), ["Opening", "Flights", "Top routes", "Hours", "Pilot flying", "Longest and shortest", "Months", "Away from home", "Passengers", "Aircraft", "Distance", "Closing"]);
  assert.equal(f.dur, 82);
  sound(f);
});

check("film: chapters with nothing to show are left out", () => {
  assert.ok(!names(filmOf(year)).includes("Passengers"));
  for (const d of [year, { "0-2025": [row("1", "WMKK", "WSSS", { d: 60 })] }, { "0-2025": [row("1", "XXXX", "YYYY", { d: 60 })] }, { "0-2025": [row("1", "", "")] }]) sound(filmOf(d));
  const one = names(filmOf({ "0-2025": [row("1", "WMKK", "WSSS", { d: 60 })] }));
  assert.ok(one.includes("Your flight") && !one.includes("Top routes"));   // the same flight is not shown twice
  assert.ok(one.includes("Your flight") && !one.includes("Longest and shortest"));
  const lost = names(filmOf({ "0-2025": [row("1", "XXXX", "YYYY", { d: 60 })] }));   // airports with no known position
  assert.ok(!lost.includes("Distance") && !lost.includes("Your flight") && lost.includes("Top routes"));
  assert.deepEqual(names(filmOf({ "0-2025": [row("1", "", "")] })), ["Opening", "Flights", "Pilot flying", "Closing"]);   // no times, places or distance
});

check("every country the logbook can name has a flag code", () => {
  const L = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"], missing = [];
  for (const a of L) for (const b of L) { const name = countryOf(a + b + "AA"); if (name && !isoOf(name)) missing.push(name); }
  assert.deepEqual(missing, []);
});

console.log(`\n${passed} checks passed`);
