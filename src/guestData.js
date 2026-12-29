// Guest mode (using the app without an account): the rules for what a guest has on this device and what moves to an
// account on sign-in. Pure, with no imports, so `npm run check:guest` can run it in plain node.

// Stands in for the signed-in user. Its uid gives the guest its own localStorage keys (elb_data_guest, ...).
export const GUEST = { uid: "guest", isGuest: true, providerData: [] };

const GUEST_STORAGE_KEYS = [
  "elb_data_", "elb_settings_", "elb_unsynced_", "elb_last_local_save_", "elb_last_sync_display_",
  "elb_last_dutylog_check_", "elb_last_dutylog_data_",
].map(k => k + GUEST.uid);

export const clearGuestStorage = (storage) => GUEST_STORAGE_KEYS.forEach(k => storage.removeItem(k));

// A row counts as a flight once anything is typed in it (`id` is only its position).
export const isFlightRow = (row) => Object.entries(row || {}).some(([k, v]) => k !== "id" && !!v);

// Flights and minutes in a { "monthIdx-year": rows[] } logbook.
export function totals(data, rowMins) {
  let flights = 0, mins = 0;
  Object.entries(data || {}).forEach(([key, rows]) => {
    if (!Array.isArray(rows)) return;
    const [monthIdx, year] = key.split("-").map(Number);
    rows.filter(isFlightRow).forEach(row => { flights++; mins += rowMins(row, year, monthIdx); });
  });
  return { flights, mins };
}

// The cloud keeps one document per year: { year: { monthIdx: rows[] } }.
export function splitByYear(data) {
  const byYear = {};
  Object.entries(data || {}).forEach(([key, rows]) => {
    if (!Array.isArray(rows)) return;
    const [monthIdx, year] = key.split("-");
    (byYear[year] ||= {})[monthIdx] = rows;
  });
  return byYear;
}

// Strip NaN, Infinity, and undefined — Firestore rejects all three
export function sanitizeForFirestore(val) {
  if (Array.isArray(val)) return val.map(sanitizeForFirestore);
  if (val !== null && typeof val === "object") {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (v === undefined) continue;
      out[k] = sanitizeForFirestore(v);
    }
    return out;
  }
  if (typeof val === "number" && !isFinite(val)) return 0; // NaN / Infinity → 0
  return val;
}

// The settings the guest really set: anything that differs from a fresh app.
export function changedSettings(defaults, settings) {
  return Object.fromEntries(Object.entries(settings || {}).filter(([k, v]) => {
    if (k === "carryForward") return Array.isArray(v) && v.some(r => r.type);
    return JSON.stringify(v) !== JSON.stringify(defaults[k]);
  }));
}

// What the guest set wins; everything else stays as the account had it, so nothing in the account is blanked.
export const mergeSettings = (defaults, account, guest) =>
  ({ ...defaults, ...account, ...changedSettings(defaults, guest), fontMigrated: 1 });

// On sign-in: "move" the guest logbook into an account with no flights, "ask" when both have flights,
// "leave" both alone when only the account has them.
export function handoverPlan(guestFlights, accountFlights) {
  if (accountFlights === 0) return "move";
  return guestFlights === 0 ? "leave" : "ask";
}
