// Numbers for the Year in Review. Pure: takes plain data and two helpers so Node can test it.
//   data        the logbook: rows keyed "month-year" (month 0-11)
//   getMinutes  (row, monthIdx) => { day, night } block minutes (the app passes its own day/night calculation)
//   getCoords   (icao) => { lat, lon } | null
//   homeBase    the Settings "Home base" text (optional), used to leave home out of the "away" figures
import { greatCircleKm } from "./routeMapStats.js";
import { countryOf, isoOf } from "./icaoCountries.js";

export const KM_PER_NM = 1.852;
export const EARTH_KM = 40075;        // one lap round the equator
export const MOON_KM = 384400;        // the Moon's average distance
export const ROUND_KM = MOON_KM * 2;  // to the Moon and back

export const daysInYear = y => ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365);
const code = v => String(v || "").toUpperCase().trim();
const top = (map, by) => [...map.entries()].sort((a, b) => by(b) - by(a) || String(a[0]).localeCompare(String(b[0])));

export function computeYearStats(data, year, getMinutes, getCoords, homeBase = "") {
  const s = {
    year, sectors: 0, dayMins: 0, nightMins: 0, totalMins: 0, daysFlown: 0, pf: 0, pm: 0,
    km: 0, notCounted: 0, longest: null, shortest: null, longestTime: null, busiestDay: null,
    routes: [], airports: 0, busiest: null, countries: [], types: [], months: Array(12).fill(0),
    away: { base: null, airports: 0, busiest: null, countries: [] },
  };
  const days = new Map(), routes = new Map(), moves = new Map(), types = new Map(), countries = new Set(), landings = new Map();

  for (let m = 0; m < 12; m++) {
    for (const row of data[`${m}-${year}`] || []) {
      if (!row) continue;
      const { day, night } = getMinutes(row, m);
      const mins = day + night;
      // Hours count every row, like the monthly table's totals.
      s.dayMins += day; s.nightMins += night; s.months[m] += mins;
      // A sector is counted by the same rule as the table's SECTORS column.
      if (!row.date && !row.type) continue;
      s.sectors++;
      if (row.pilotFlying === "YES") s.pf++; else s.pm++;

      const d = parseInt(String(row.date || "").split("/")[0], 10) || 0;
      if (d) {
        const k = `${m}-${d}`, v = days.get(k) || { m, d, n: 0, mins: 0 };
        v.n++; v.mins += mins; days.set(k, v);
      }
      const t = String(row.type || "").trim().toUpperCase();
      if (t) types.set(t, (types.get(t) || 0) + mins);

      const dep = code(row.departure), arr = code(row.arrival);
      for (const c of [dep, arr]) {
        if (!c) continue;
        moves.set(c, (moves.get(c) || 0) + 1);
        const country = countryOf(c);
        if (country) countries.add(country);
      }
      const landed = countryOf(arr);
      if (landed) landings.set(landed, (landings.get(landed) || 0) + 1);
      if (!dep || !arr) continue;

      if (dep !== arr) {
        const key = dep < arr ? `${dep}-${arr}` : `${arr}-${dep}`;
        routes.set(key, (routes.get(key) || 0) + 1);
      }
      if (mins > 0 && dep !== arr && (!s.longestTime || mins > s.longestTime.mins)) s.longestTime = { a: dep, b: arr, mins, day: d, month: m };

      const from = getCoords(dep), to = getCoords(arr);
      if (!from || !to) { s.notCounted++; continue; }
      const km = greatCircleKm(from, to);
      s.km += km;
      if (km > 0) {   // a circuit (same airport) has no distance, so it cannot be the shortest
        if (!s.longest || km > s.longest.km) s.longest = { a: dep, b: arr, km };
        if (!s.shortest || km < s.shortest.km) s.shortest = { a: dep, b: arr, km };
      }
    }
  }

  s.totalMins = s.dayMins + s.nightMins;
  s.daysFlown = days.size;
  const best = [...days.values()].sort((a, b) => b.n - a.n || b.mins - a.mins || a.m - b.m || a.d - b.d)[0];
  if (best) s.busiestDay = best;
  s.routes = top(routes, e => e[1]).slice(0, 5).map(([key, n]) => { const [a, b] = key.split("-"); return { a, b, n }; });
  s.airports = moves.size;
  const busiest = top(moves, e => e[1])[0];
  if (busiest) s.busiest = { icao: busiest[0], n: busiest[1] };
  s.countries = [...countries].sort();
  s.types = top(types, e => e[1]).filter(([, mins]) => mins > 0);

  // Away from home: the home base and its country are left out, since most flying starts or ends there.
  // Home is the ICAO code in the Settings text ("WMKK · Kuala Lumpur"), else the airport used most this year.
  const base = (String(homeBase).toUpperCase().match(/\b[A-Z]{4}\b/g) || []).find(c => countryOf(c)) || s.busiest?.icao || null;
  const baseCountry = base ? countryOf(base) : null;
  const awayAirports = top(new Map([...moves].filter(([c]) => c !== base)), e => e[1]);
  s.away = {
    base,
    airports: awayAirports.length,
    busiest: awayAirports[0] ? { icao: awayAirports[0][0], n: awayAirports[0][1] } : null,
    countries: top(new Map([...landings].filter(([c]) => c !== baseCountry)), e => e[1]).map(([name, n]) => ({ name, iso: isoOf(name), n })),
  };

  const blockDays = s.totalMins / 1440, dy = daysInYear(year);
  s.facts = {
    nm: s.km / KM_PER_NM, laps: s.km / EARTH_KM, moonTrips: s.km / MOON_KM, roundShare: s.km / ROUND_KM,
    blockDays, daysInYear: dy, yearShare: Math.min(1, blockDays / dy),
  };
  return s;
}

// ── wording shared by the Year in Review card and the story ──
export const nf = n => Math.round(n).toLocaleString("en-US");
export const plural = (n, word) => `${nf(n)} ${word}${n === 1 ? "" : "s"}`;

// The lines under the Moon flight, for a year that stops short of the Moon, on the way home, or beyond a full round trip.
export function moonLines(km) {
  const P = km / ROUND_KM;
  if (P < 0.5) return [["OUT →", `${nf(km)} of ${nf(MOON_KM)} km · ${Math.round(P / 0.5 * 100)}% of the way to the Moon`], [null, `${Math.round(P * 100)}% of the full ${nf(ROUND_KM)} km round trip`]];
  if (P < 1) return [["OUT →", `${nf(MOON_KM)} km · reached the Moon`], ["← BACK", `${nf(km - MOON_KM)} of ${nf(MOON_KM)} km · ${Math.round((P - 0.5) / 0.5 * 100)}% of the way home`], [null, `${Math.round(P * 100)}% of the full ${nf(ROUND_KM)} km round trip`]];
  return [["OUT →", `${nf(MOON_KM)} km · reached the Moon`], ["← BACK", `${nf(MOON_KM)} km · home again`], [null, `${P.toFixed(1)} × the full ${nf(ROUND_KM)} km round trip`]];
}
