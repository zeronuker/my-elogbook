// Run: node scripts/check-logbook-rules.mjs
import assert from "node:assert/strict";
import { shortOfDays, shortOfYear, replaceLogbook, logbookFlights } from "../src/logbookRules.js";

const d = (y, m, day) => new Date(y, m, day, 12);

// 7 days up to 20 Oct start on 14 Oct
assert(!shortOfDays(d(2026, 9, 14), d(2026, 9, 20), 7));
assert(shortOfDays(d(2026, 9, 15), d(2026, 9, 20), 7));
assert(shortOfDays(null, d(2026, 9, 20), 7));
// in January 2027 the 12 months are January to December 2026
assert(!shortOfYear(d(2026, 0, 31), d(2027, 0, 2)));
assert(shortOfYear(d(2026, 1, 1), d(2027, 0, 2)));

// a replaced logbook keeps every old month key, blanked, and takes the new rows
const out = replaceLogbook({ "0-2026": [{ date: "5" }], "1-2026": [{ date: "6" }] }, { "1-2026": [{ date: "7" }], "0-2027": [{ date: "1" }] }, () => []);
assert.deepEqual(out, { "0-2026": [], "1-2026": [{ date: "7" }], "0-2027": [{ date: "1" }] });

const { flights, from, to } = logbookFlights({ "0-2027": [{ date: "05/01/2027" }, { date: "" }], "11-2026": [{ date: "3", departure: "WMKK" }] });
assert.equal(flights.length, 2);
assert.deepEqual([from, to], [d(2026, 11, 3), d(2027, 0, 5)]);

console.log("logbook rules ok");
