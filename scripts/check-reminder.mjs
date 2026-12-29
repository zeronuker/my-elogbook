// Run with: node scripts/check-reminder.mjs
import assert from "node:assert/strict";
import { countFlights, guestReminder, REMIND_AFTER } from "../src/backup.js";

const blank = { date: "", departure: "", arrival: "" };
assert.equal(countFlights(null), 0);
assert.equal(countFlights({ "0-2026": [blank, { ...blank, date: "3" }], "1-2026": [{ ...blank, departure: "WMKK" }] }), 2);

assert.equal(guestReminder(0, 0, false), "device");
assert.equal(guestReminder(REMIND_AFTER - 1, 0, false), "device");
assert.equal(guestReminder(REMIND_AFTER, 0, false), "backup");
assert.equal(guestReminder(25, 16, false), "device"); // 9 new since the last backup
assert.equal(guestReminder(26, 16, false), "backup");
assert.equal(guestReminder(0, 0, true), "install");
assert.equal(guestReminder(1, 1, true), "move"); // Home Screen comes before the backup count

console.log("check-reminder: ok");
