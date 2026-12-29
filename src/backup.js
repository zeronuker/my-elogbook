// The backup file, and the reminders that ask a guest to keep one.

export const REMIND_AFTER = 10;
const COUNT_KEY = "elb_guest_backup_count"; // flights the guest's last backup held

export const countFlights = (data) =>
  Object.values(data || {}).flat().filter((r) => r && (r.date || r.departure || r.arrival)).length;

// shortcut: compares counts, so deleted flights delay the next reminder; track row ids if that matters.
export const backedUpCount = () => {
  try { return Number(localStorage.getItem(COUNT_KEY)) || 0; } catch { return 0; }
};

export const markBackedUp = (uid, data) => {
  if (uid !== "guest") return;
  try { localStorage.setItem(COUNT_KEY, String(countFlights(data))); } catch { /* storage full — the reminder just stays */ }
};

// Which message the guest banner shows. On iPhone and iPad in a browser, adding to the Home Screen comes first.
export const guestReminder = (flights, backedUp, iosBrowser) => {
  if (iosBrowser) return flights ? "move" : "install";
  return flights - backedUp >= REMIND_AFTER ? "backup" : "device";
};

// iPadOS calls itself a Mac, so a Mac with a touch screen counts too.
export const isIosBrowser = () =>
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) &&
  !(navigator.standalone || window.matchMedia("(display-mode: standalone)").matches);

// Full app backup: the raw saved logbook and settings, for disaster recovery.
export const downloadBackup = (uid) => {
  const backup = {
    data: JSON.parse(localStorage.getItem(`elb_data_${uid}`) || "null"),
    settings: JSON.parse(localStorage.getItem(`elb_settings_${uid}`) || "null"),
  };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `elogbook-backup-${new Date().toISOString().split("T")[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
  markBackedUp(uid, backup.data);
};
