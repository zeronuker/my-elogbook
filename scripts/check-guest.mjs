// Checks guest mode's rules: what counts as a flight, and what moves to an account on sign-in.
// Run: npm run check:guest
import assert from "node:assert/strict";
import { GUEST, clearGuestStorage, isFlightRow, totals, splitByYear, sanitizeForFirestore, changedSettings, mergeSettings, handoverPlan } from "../src/guestData.js";

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log("ok  ", name); };

const blank = { id: 1, date: "", departure: "", autoland: false };
const flown = { id: 2, date: "5", departure: "WMKK", autoland: false };
const defaults = { fullName: "", theme: "dark", fontMigrated: 1, carryForward: [{ type: "", dayP1: "" }] };

check("a blank row is not a flight, a typed one is", () => {
  assert.equal(isFlightRow(blank), false);
  assert.equal(isFlightRow(flown), true);
  assert.equal(isFlightRow({ id: 3, autoland: true }), true);
});

check("totals skip blank rows and add up the rest", () => {
  const seen = [];
  const t = totals({ "11-2026": [blank, flown], "0-2027": [flown], junk: null }, (row, year, month) => { seen.push(`${month}-${year}`); return 65; });
  assert.deepEqual(t, { flights: 2, mins: 130 });
  assert.deepEqual(seen, ["11-2026", "0-2027"]);
  assert.deepEqual(totals(null, () => 1), { flights: 0, mins: 0 });
});

check("the logbook splits into one entry per year", () => {
  assert.deepEqual(splitByYear({ "0-2026": [flown], "11-2026": [], "1-2027": [blank] }),
    { 2026: { 0: [flown], 11: [] }, 2027: { 1: [blank] } });
});

check("values Firestore rejects are cleaned", () => {
  assert.deepEqual(sanitizeForFirestore({ a: NaN, b: undefined, c: [Infinity, 2] }), { a: 0, c: [0, 2] });
});

check("only settings the guest set count as changed", () => {
  assert.deepEqual(changedSettings(defaults, { ...defaults }), {});
  assert.deepEqual(changedSettings(defaults, { ...defaults, theme: "light" }), { theme: "light" });
  assert.deepEqual(changedSettings(defaults, null), {});
});

check("merging never blanks what the account already had", () => {
  const account = { fullName: "Account Pilot", carryForward: [{ type: "A320", dayP1: "100:00" }] };
  const merged = mergeSettings(defaults, account, { ...defaults, theme: "light" });
  assert.equal(merged.fullName, "Account Pilot");
  assert.deepEqual(merged.carryForward, account.carryForward);
  assert.equal(merged.theme, "light");
  assert.equal(mergeSettings(defaults, account, { fullName: "Guest Pilot" }).fullName, "Guest Pilot");
});

check("sign-in moves, asks or leaves", () => {
  assert.equal(handoverPlan(14, 0), "move");
  assert.equal(handoverPlan(0, 0), "move");
  assert.equal(handoverPlan(14, 212), "ask");
  assert.equal(handoverPlan(0, 212), "leave");
});

check("clearing the guest leaves account keys alone", () => {
  const store = new Map([["elb_data_guest", "1"], ["elb_settings_guest", "1"], ["elb_data_abc", "1"], ["elb_guest", "1"]]);
  clearGuestStorage({ removeItem: k => store.delete(k) });
  assert.deepEqual([...store.keys()], ["elb_data_abc", "elb_guest"]);
  assert.equal(GUEST.uid, "guest");
});

console.log(`\n${passed} checks passed`);
