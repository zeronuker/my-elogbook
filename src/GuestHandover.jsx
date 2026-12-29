// What happens to a logbook made without an account when its owner signs in. App.jsx shows this instead of the
// signed-in logbook until it is settled, so the two never mix. The rules are in guestData.js.
import { useEffect, useRef, useState } from "react";
import { collection, doc, getDocsFromServer, runTransaction } from "firebase/firestore";
import { db } from "./firebase";
import ChamferFrame from "@brand/ChamferFrame";
import DrawnLoader from "@brand/DrawnLoader";
import { DEFAULT_SETTINGS } from "./SettingsModal";
import { calcFlightTimes, parseHHMM, toHHMM } from "./logbookCalculations";
import { makeThemeCss } from "./theme";
import { useExitAnim } from "./useExitAnim";
import { GUEST, clearGuestStorage, totals, splitByYear, sanitizeForFirestore, changedSettings, mergeSettings, handoverPlan } from "./guestData";

const TIMEOUT_MS = 15000;
const withTimeout = (promise) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("Timed out")), TIMEOUT_MS))]);

const readJson = (key) => {
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
};

const rowMins = (settings) => (row, year, monthIdx) => {
  const times = calcFlightTimes(row, settings?.dayNightMethod || DEFAULT_SETTINGS.dayNightMethod, year, monthIdx);
  return ["dayP1", "dayP1US", "dayP2", "nightP1", "nightP1US", "nightP2"].reduce((sum, k) => sum + parseHHMM(times[k]), 0);
};

// The guest logbook waiting on this device: flights, or settings the guest filled in. Null when there is neither.
// eslint-disable-next-line react-refresh/only-export-components
export function readGuestLogbook() {
  const data = readJson(`elb_data_${GUEST.uid}`) || {};
  const settings = readJson(`elb_settings_${GUEST.uid}`) || {};
  const sum = totals(data, rowMins(settings));
  if (!sum.flights && !Object.keys(changedSettings(DEFAULT_SETTINGS, settings)).length) return null;
  return { data, settings, ...sum };
}

// The account as the server has it, plus edits made on this device that were never uploaded.
async function readAccount(uid) {
  const snap = await withTimeout(getDocsFromServer(collection(db, "users", uid, "logbook")));
  let data = {}, settings = {}, legacy = null;
  const years = [];
  snap.forEach((d) => {
    if (d.id === "data") { settings = d.data().settings || {}; legacy = d.data().logbookData || null; return; }
    years.push(d.id);
    Object.entries(d.data().months || {}).forEach(([monthIdx, rows]) => { data[`${monthIdx}-${d.id}`] = rows; });
  });
  if (!years.length && legacy) data = legacy;

  const unsynced = localStorage.getItem(`elb_unsynced_${uid}`) === "1";
  if (unsynced || !totals(data, () => 0).flights) data = { ...data, ...readJson(`elb_data_${uid}`) };
  if (unsynced) settings = { ...settings, ...readJson(`elb_settings_${uid}`) };
  return { data, settings, years, ...totals(data, rowMins(settings)) };
}

// Replaces the account's logbook with `data` in one all-or-nothing write, then makes this device agree with it.
async function writeAccount(uid, data, settings, oldYears) {
  const byYear = splitByYear(data);
  const now = new Date();
  // A transaction, not a batch: a batch made offline is queued and could land after we said nothing changed.
  // It takes no timeout for the same reason; Firestore gives up on its own when it can't reach the server.
  await runTransaction(db, async (tx) => {
    oldYears.filter((year) => !byYear[year]).forEach((year) => tx.delete(doc(db, "users", uid, "logbook", year)));
    Object.entries(byYear).forEach(([year, months]) => tx.set(doc(db, "users", uid, "logbook", year), { months: sanitizeForFirestore(months) }));
    tx.set(doc(db, "users", uid, "logbook", "data"), { settings: sanitizeForFirestore(settings), updatedAt: now.toISOString() });
  });

  clearGuestStorage(localStorage); // only now: the account holds it (and this frees the space for the copy below)
  localStorage.removeItem(`elb_unsynced_${uid}`);
  localStorage.setItem(`elb_data_${uid}`, JSON.stringify(data));
  localStorage.setItem(`elb_settings_${uid}`, JSON.stringify(settings));
  localStorage.setItem(`elb_last_local_save_${uid}`, now.toISOString());
  localStorage.setItem(`elb_last_sync_display_${uid}`,
    `${now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} · ${now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`);
}

// Same shape as Export / Import → Backup, so it can be restored from there.
function downloadBackup({ data, settings }, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ data, settings }, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `elogbook-backup-${name}-${new Date().toISOString().split("T")[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

const plural = (n) => `${n} flight${n === 1 ? "" : "s"}`;
const label = { fontFamily: "var(--cb-font-mono)", textTransform: "uppercase" };

export default function GuestHandover({ uid, guestLogbook, onDone }) {
  const [account, setAccount] = useState(null); // set once there is a choice to make
  const [backup, setBackup] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const run = async () => {
      // Nothing to bring, and this device already knows the account has flights: no need to ask the server.
      if (!guestLogbook.flights && totals(readJson(`elb_data_${uid}`), () => 0).flights) return onDone();
      try {
        const found = await readAccount(uid);
        const plan = handoverPlan(guestLogbook.flights, found.flights);
        if (plan === "ask") return setAccount(found);
        if (plan === "leave") return onDone();
        await writeAccount(uid, guestLogbook.data, mergeSettings(DEFAULT_SETTINGS, found.settings, guestLogbook.settings), found.years);
        onDone(guestLogbook.flights ? `${plural(guestLogbook.flights)} moved to your account` : null);
      } catch (err) {
        console.error("Moving the guest logbook failed:", err);
        // Nothing was lost: the guest logbook stays on the device and is offered again next time.
        onDone(guestLogbook.flights ? "Couldn't reach your account. Device flights are kept" : null);
      }
    };
    run();
  }, [uid, guestLogbook, onDone]);

  const keepAccount = () => {
    if (backup) downloadBackup(guestLogbook, "device");
    clearGuestStorage(localStorage);
    onDone(backup ? "Flights kept. Backup saved" : "Flights kept");
  };

  const keepDevice = async () => {
    setBusy(true);
    setFailed(false);
    try {
      if (backup) downloadBackup(account, "account");
      await writeAccount(uid, guestLogbook.data, mergeSettings(DEFAULT_SETTINGS, account.settings, guestLogbook.settings), account.years);
      onDone(backup ? "Flights kept. Backup saved" : "Flights kept");
    } catch (err) {
      console.error("Keeping the device logbook failed:", err);
      setFailed(true);
      setBusy(false);
    }
  };

  const keyStyle = {
    ...label, flex: 1, borderRadius: 4, boxShadow: "var(--elb-key)", fontSize: 10, fontWeight: 700,
    letterSpacing: "0.08em", padding: "10px 0", cursor: busy ? "wait" : "pointer",
  };

  return (
    <>
      <style>{makeThemeCss({ ...DEFAULT_SETTINGS, ...guestLogbook.settings })}</style>
      <div className="elb-fade" style={{ position: "fixed", inset: 0, zIndex: 4000, background: "var(--cb-surface-0)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, overflow: "auto" }}>
        {!account ? <DrawnLoader art="sync" message="Checking your account" /> : (
          <ChamferFrame className="elb-pop" color="var(--cb-warn)" pad="18px 18px 16px" style={{ width: "min(360px, 100%)", margin: "auto" }}
            role="dialog" aria-modal="true" aria-label="Which flights to keep">
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <span style={{ width: 7, height: 7, borderRadius: "50%", flexShrink: 0, background: "var(--cb-warn)", boxShadow: "0 0 0 3px color-mix(in srgb, var(--cb-warn) 20%, transparent)" }} />
              <span style={{ ...label, fontSize: 10, letterSpacing: "0.14em", color: "var(--cb-warn)" }}>Sign-in conflict</span>
            </div>
            <div style={{ fontFamily: "var(--cb-font-mono)", fontSize: 13, fontWeight: 700, color: "var(--cb-ink)", letterSpacing: "0.02em", marginBottom: 10 }}>
              Which flights to keep?
            </div>
            <div style={{ fontSize: 12.5, color: "var(--cb-ink-2)", lineHeight: 1.6, marginBottom: 14 }}>
              This device and your account both have flights. Choose which to keep. The other one will be overwritten.
            </div>
            <label style={{ display: "flex", gap: 9, alignItems: "center", marginBottom: 16, fontSize: 12.5, color: "var(--cb-ink)", cursor: "pointer" }}>
              <input type="checkbox" className="cbchk" checked={backup} disabled={busy} onChange={(e) => setBackup(e.target.checked)} />
              Save a backup file of the other one first
            </label>
            {failed && (
              <div className="elb-fade" role="alert" style={{ fontSize: 12, color: "var(--cb-danger)", lineHeight: 1.5, marginBottom: 12 }}>
                Your account wasn't changed. Check your connection and try again, or{" "}
                <button type="button" onClick={() => onDone()} style={{ background: "none", border: 0, padding: 0, font: "inherit", color: "var(--cb-accent)", textDecoration: "underline", cursor: "pointer" }}>decide later</button>.
              </div>
            )}
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" onClick={keepDevice} disabled={busy} style={{ ...keyStyle, background: "var(--cb-surface-2)", border: "1px solid var(--cb-line-2)", color: "var(--cb-ink-dim)", opacity: 0.7 }}>
                {busy ? "Saving…" : "Keep device"}
              </button>
              {/* the sync conflict window's dark ink on amber, the same in both themes */}
              <button type="button" onClick={keepAccount} disabled={busy} style={{ ...keyStyle, background: "var(--cb-warn)", border: "none", color: "#241a03" /* brand-ok */ }}>
                Keep account
              </button>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", fontFamily: "var(--cb-font-mono)", fontSize: 9.5, color: "var(--cb-ink-dim)", marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--cb-line)" }}>
              <span>DEVICE · {plural(guestLogbook.flights).toUpperCase()} · {toHHMM(guestLogbook.mins)}</span>
              <span>ACCOUNT · {plural(account.flights).toUpperCase()} · {toHHMM(account.mins)}</span>
            </div>
          </ChamferFrame>
        )}
      </div>
    </>
  );
}

// The brand's LiveAlert pill: says what happened to the flights, then leaves on its own.
export function GuestToast({ message, onDone }) {
  const [open, setOpen] = useState(true);
  const exit = useExitAnim(open);
  useEffect(() => {
    const t = setTimeout(() => setOpen(false), 4000);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => { if (!exit.mounted) onDone(); }, [exit.mounted, onDone]);
  if (!exit.mounted) return null;
  return (
    <>
      <style>{TOAST_CSS}</style>
      <div className={"elb-toast" + (exit.closing ? " elb-closing" : "")} role="status"><i aria-hidden="true" />{message}</div>
    </>
  );
}

const TOAST_CSS = `
  .elb-toast { position: fixed; z-index: 4100; left: 12px; right: 12px; bottom: calc(20px + env(safe-area-inset-bottom)); width: fit-content; margin: 0 auto;
    display: flex; align-items: center; gap: 9px; padding: 10px 18px; border-radius: 999px; background: var(--cb-surface-2); border: 1px solid var(--cb-line-2);
    box-shadow: var(--cb-sh2); color: var(--cb-ink); font-family: var(--cb-font-mono); font-size: 12px; letter-spacing: 0.08em;
    animation: cb-pop-in calc(var(--elb-dur, 260ms) * 2) var(--cb-spring) both; }
  .elb-toast i { width: 7px; height: 7px; border-radius: 50%; flex: none; background: var(--cb-ok); }
  .elb-toast.elb-closing { animation: cb-fade-out var(--elb-dur, 260ms) var(--cb-ease-in) forwards; }
`;
