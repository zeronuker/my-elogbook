// Small rules with no imports, so scripts/check-logbook-rules.mjs can run them in Node.

const noon = (y, m, d) => new Date(y, m, d, 12); // sector dates are at noon

// Is the logbook too short for a limit? `earliest` is the first logged sector's date, or null.
// The last `days` days, today included:
export const shortOfDays = (earliest, today, days) =>
  !earliest || earliest > noon(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1));

// The 12 months ending with last month: complete once a sector exists in the first of them or earlier.
export const shortOfYear = (earliest, today) =>
  !earliest || earliest > noon(today.getFullYear(), today.getMonth() - 11, 0);

// The whole logbook becomes `next`. Months that only `current` has are blanked, not dropped:
// the cloud save merges month by month, so a dropped month would survive there.
export const replaceLogbook = (current, next, blankMonth) => ({
  ...Object.fromEntries(Object.keys(current).map(key => [key, blankMonth(key)])),
  ...next,
});

// The flights in a logbook object, and the first and last dates among them.
export const logbookFlights = (data) => {
  const flights = [];
  let from = null, to = null;
  Object.entries(data || {}).forEach(([key, rows]) => {
    if (!Array.isArray(rows)) return;
    const [monthIdx, year] = key.split("-").map(Number);
    rows.forEach(row => {
      if (!row || !(row.date || row.departure || row.arrival)) return;
      flights.push({ row, year, monthIdx });
      const day = parseInt(row.date);
      if (!day) return;
      const date = noon(year, monthIdx, day);
      if (!from || date < from) from = date;
      if (!to || date > to) to = date;
    });
  });
  return { flights, from, to };
};
