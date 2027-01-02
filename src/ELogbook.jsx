import { useState, useEffect, useLayoutEffect, useRef, useCallback, useSyncExternalStore } from "react";
import DOMPurify from "dompurify";
import { db } from "./firebase";
import { doc, setDoc, getDoc, getDocsFromServer, collection } from "firebase/firestore";
import OfflineMapNotice from "./OfflineMapNotice";
import { useMapUpdate } from "./useMapUpdate";
import SettingsModal, { DEFAULT_SETTINGS, ACCENT_MIGRATION } from "./SettingsModal";
import ExportImportModal from "./ExportImportModal";
import { backedUpCount, countFlights, downloadBackup, guestReminder, isIosBrowser } from "./backup";
import SearchModal from "./SearchModal";
import HowToGuideModal from "./HowToGuideModal";
import DrawnLoader from "@brand/DrawnLoader";
import ChamferFrame from "@brand/ChamferFrame";
import { useScrollLock } from "./useScrollLock";
import FeedbackModal from "./FeedbackModal";
import BrandBanner from "@brand/BrandBanner";
import UpdatePrompt from "@brand/UpdatePrompt";
import { CHANGELOG } from "./changelog";
import { currentVersion } from "@brand/Changelog";
import {
  MONTHS, EMPTY_ROW, YEARS,
  getDaysInMonth, makeMonthRows, normalizeMonthRows, initialData,
  calcFlightTimes, parseHHMM, dutySectorDates,
} from "./logbookCalculations";
import {
  DUTY_LOG_SYNC_URL, DUTY_LOG_CODE_RE, timeCols,
  FTL_POPUPS, pageSeed,
} from "./logbookConstants";
import { SyncChip, TabLogbookIcon, TabSummaryIcon, TabLimitsIcon } from "./ELogbookIcons";
import { makeThemeCss, accentId } from "./theme";
import PageSwitch from "./PageSwitch";
import { showInner, hideInner } from "@brand/motion";
import { pageMs } from "./pageMs";
import { useExitAnim } from "./useExitAnim";
import { useEscClose } from "./useEscClose";
import { PaidPlanContext, LockTag } from "./PaidPlan";

const TAB_IDS = ["logbook", "summary", "ftl"];
// Chronological order of every month key — lets the month transition slide forward/back.
const MONTH_KEYS = YEARS.flatMap(y => Array.from({ length: 12 }, (_, m) => `${m}-${y}`));
// One transition order for the content area: every logbook month in sequence, then the other tabs.
// Order for the page-heading transition: year-only headings (Annual Overview), then every month heading.
const TITLE_ORDER = [...YEARS.map(y => `y:${y}`), ...MONTH_KEYS.map(k => `m:${k}`)];
const VIEW_ORDER = ["list", "calendar", "map"].flatMap(v => MONTH_KEYS.map(k => `${v}:${k}`));
const closingCls = (exit) => (exit.closing ? " elb-closing" : "");
import FlightSummaryTab from "./FlightSummaryTab";
import LogbookTab from "./LogbookTab";
import MainTabs from "./MainTabs";
import { pruneVideos } from "./yearFilm/store.js";
import CalendarView from "./CalendarView";
import { SectorsIcon, CalendarIcon, MapIcon } from "./SubTabIcons";
import MapView from "./MapView";
import Select from "@brand/Select";
import LimitsRecencyTab from "./LimitsRecencyTab";

// Single source of truth: the app's displayed version is always the newest
// changelog entry, so it can never drift out of sync with the changelog.
const APP_VERSION = currentVersion(CHANGELOG);

let guestBannerClosed = false; // closed for this visit only: the reminder returns the next time the app opens

const PLAN_NOTICE_KEY = "elb_plan_notice_seen"; // the paid-plan line shows until a guest closes it once

const GUEST_REMINDERS = {
  plan: "Guest mode is free. A paid plan unlocks all.",
  device: "Your flights are saved to this device only.",
  backup: "Online Sync features coming soon. Back up now to keep your flights secure.",
  install: "Add this app to your Home Screen before you start. Your browser may delete your flights to free up space, or if the app is left unused. Tap Share, then Add to Home Screen.",
  move: "Your browser may delete your flights to free up space, or if the app is left unused. Back up first, add the app to your Home Screen, then restore the file there.",
};

const dlNorm = (s) => (s || "").trim().toUpperCase();

// Extracts just the "HH:MM" portion from a "DD Mon YYYY · HH:MM" display string.
const timeOnly = (full) => (full ? full.split(" · ").pop() : "—");

// ─── Main component ────────────────────────────────────────────────────────────

export default function ELogbook2026({ user, onSignIn: signInNow, onLogout: logoutNow, onDeleteAccount, onReauthAndDelete, onReauthAndDeleteGoogle, onReauthAndDeleteGooglePopup, userProvider, update, updateReady }) {
  // Without an account: everything stays on this device. No cloud, no Duty Log link, no offline maps.
  const isGuest = !!user?.isGuest;
  const narrowTabs = useSyncExternalStore(onNarrowChange, isNarrow);
  useEffect(() => { pruneVideos().catch(() => {}); }, []);   // saved Year in Review videos go after 30 days
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [data, setData] = useState(initialData);
  const [editingCell, setEditingCell] = useState(null);
  const [activeTab, setActiveTab] = useState("logbook");
  const [leaving, setLeaving] = useState(false); // signing out or in: the logbook leaves like a page first
  // If nothing replaces the logbook (sign-out in the dev preview), it comes back instead of staying blank.
  const leaveThen = (go) => go && (() => { setLeaving(true); setTimeout(() => { go(); setTimeout(() => setLeaving(false), 1500); }, pageMs()); });
  const onSignIn = leaveThen(signInNow);
  const onLogout = leaveThen(logoutNow);
  const [summarySubTab, setSummarySubTab] = useState("annual"); // "annual" | "grand" — kept here so it survives switching main tabs
  const [saveStatus, setSaveStatus] = useState("idle");
  const [saveError, setSaveError] = useState(""); // stores last error message for display
  const [lastSaveTime, setLastSaveTime] = useState(""); // Format: "DD MMM YYYY · HH:MM"
  const [refreshStatus] = useState("idle");
  const [syncStatus, setSyncStatus] = useState("idle"); // idle | syncing | synced | error
  const [unsynced, setUnsynced] = useState(false); // saved on this device but not yet uploaded to the cloud (kept across reloads) — the chip's PENDING
  const [syncBoth, setSyncBoth] = useState(false); // the sync icon was tapped: cloud upload and Duty Log check run together
  const [lastSyncTime, setLastSyncTime] = useState("");
  const [syncConflict, setSyncConflict] = useState(null); // { cloudData } when conflict detected
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  // ── NEW ──
  const [activePopup, setActivePopup] = useState(null); // popup id string or null
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const settingsRef = useRef(DEFAULT_SETTINGS); // always mirrors latest settings for use in async closures
  const dataRef = useRef(initialData()); // initialised to match data state — prevents {} being written if a save fires before first effect run
  const dataLoadedRef = useRef(false); // true only after a successful loadData — prevents saving initialData() over real data
  const [dataLoaded, setDataLoaded] = useState(false);
  const localDirtyRef = useRef(false); // true if local data changed since last cloud sync — used for conflict detection
  const saveChipDebounceRef = useRef(null); // debounce: saving → saved (1 s after last keystroke)
  const saveChipFadeRef     = useRef(null); // saved → fading (after 2 s display)
  const saveChipIdleRef     = useRef(null); // fading → idle (after 0.5 s fade)
  const [migrating, setMigrating] = useState(false); // true while pulling existing data from Firestore on first load
  const [migStep, setMigStep] = useState(0); // 0 profile, 1 logbook download, 2 saving locally, 3 done
  const [migYears, setMigYears] = useState(0); // year docs found in the cloud
  const [loadFailed, setLoadFailed] = useState(false); // that first pull got no answer: offer to try again
  const mapUpdate = useMapUpdate() && !isGuest;   // a newer offline map is on offer: dot on the Settings button
  const [paidOpen, setPaidOpen] = useState(false); // a guest tapped something locked
  const openPaid = useCallback(() => setPaidOpen(true), []);
  const [bannerOpen, setBannerOpen] = useState(!guestBannerClosed);
  const [planSeen, setPlanSeen] = useState(() => { try { return localStorage.getItem(PLAN_NOTICE_KEY) === "1"; } catch { return false; } });
  const reminder = !isGuest ? "device" : !planSeen ? "plan" : guestReminder(countFlights(data), backedUpCount(), isIosBrowser());
  const bannerExit = useExitAnim(isGuest && dataLoaded && bannerOpen, reminder); // not before loading: an empty logbook would pick the wrong message
  const bannerHasButton = bannerExit.payload === "backup" || bannerExit.payload === "move";
  const closeBanner = () => {
    if (reminder === "plan") {
      try { localStorage.setItem(PLAN_NOTICE_KEY, "1"); } catch { /* storage unavailable: it shows again next time */ }
      setPlanSeen(true);
    }
    guestBannerClosed = true;
    setBannerOpen(false);
  };
  const backUpFromBanner = () => {
    downloadBackup(user.uid);
    if (reminder === "backup") closeBanner(); // on iPhone and iPad the message stays: there are steps left to follow
  };
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState(null); // null → SettingsModal defaults to "profile"
  const [previewSettings, setPreviewSettings] = useState(null); // live preview while settings modal is open
  const [exportImportOpen, setExportImportOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [pulseRowIds, setPulseRowIds] = useState(null); // ids of the rows briefly highlighted after a search / calendar jump
  const [newRowId, setNewRowId] = useState(null); // row just added via "+ add sector" — plays its enter animation
  // Logbook tab: row list (default, the place to enter data), the view-only month calendar, or the map of where you flew. Remembered per device.
  const [logbookView, setLogbookView] = useState(() => {
    try { const v = localStorage.getItem("elb_logbook_view"); return v === "calendar" || v === "map" ? v : "list"; } catch { return "list"; }
  });
  const changeLogbookView = (v) => {
    setLogbookView(v);
    try { localStorage.setItem("elb_logbook_view", v); } catch { /* storage unavailable — view just isn't remembered */ }
  };
  const pulseTimerRef = useRef(null);
  const jumpTimersRef = useRef([]); // pending steps of a search jump (tab → year + month → pulse)
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [dutyLogEntries, setDutyLogEntries] = useState([]); // flat [{ isoDate, sector, log }] fetched from linked Duty Log
  const [dutyLogStatus, setDutyLogStatus] = useState({ state: "idle" }); // idle | loading | connected | invalid | not-found | error
  const dutyLogRemarkAppliedRef = useRef(new Set()); // row ids already auto-filled/appended this session — avoids re-appending on every render
  const [lastDutyLogCheckTime, setLastDutyLogCheckTime] = useState(""); // "DD Mon YYYY · HH:MM" of last successful Duty Log check
  const dutyLogFetchingRef = useRef(false); // guards against overlapping fetches when refocus/reconnect fire close together
  const [dutyLogFlash, setDutyLogFlash] = useState(false); // brief bold ✓/✗ flash right after a check completes
  const dutyLogFlashTimerRef = useRef(null);
  const [expandedRowIdx, setExpandedRowIdx] = useState(null); // accordion — one row's detail panel open at a time
  const [confirmDeleteRowIdx, setConfirmDeleteRowIdx] = useState(null); // inline two-step delete confirm
  // Branded confirmation modal (replaces window.confirm)
  const [confirmDialog, setConfirmDialog] = useState(null); // { title, body, resolve }
  const confirmResolveRef = useRef(null);

  // Exit animations for the inline dialogs below — each keeps its dialog
  // mounted (with the last payload) while the close animation plays.
  const popupExit = useExitAnim(!!activePopup, activePopup);
  const saveErrorExit = useExitAnim(saveStatus === "error", saveError);
  const confirmExit = useExitAnim(!!confirmDialog, confirmDialog);
  const syncConflictExit = useExitAnim(!!syncConflict, syncConflict);
  const migratingExit = useExitAnim(migrating);
  const paidExit = useExitAnim(paidOpen);
  useScrollLock(popupExit.mounted || saveErrorExit.mounted || confirmExit.mounted || syncConflictExit.mounted || migratingExit.mounted || paidExit.mounted);

  // Show a branded confirm dialog; returns Promise<boolean>
  const showConfirm = (title, body) => new Promise(resolve => {
    confirmResolveRef.current = resolve;
    setConfirmDialog({ title, body });
  });
  const handleConfirmYes = () => {
    setConfirmDialog(null);
    confirmResolveRef.current?.(true);
  };
  const handleConfirmNo = () => {
    setConfirmDialog(null);
    confirmResolveRef.current?.(false);
  };

  // Esc closes only the top dialog (see useEscClose). The sync-conflict modal passes
  // null: it's deliberately undismissable, but still shields dialogs behind it from Esc.
  useEscClose(!!activePopup, () => setActivePopup(null));
  useEscClose(saveStatus === "error", () => { setSaveStatus("idle"); setSaveError(""); });
  useEscClose(!!confirmDialog, handleConfirmNo);
  useEscClose(!!syncConflict, null);
  useEscClose(paidOpen, () => setPaidOpen(false));

  // ── Data loading — triggered by user prop from App.jsx ──
  // useEffect on user prop replaces onAuthStateChanged listener — App.jsx owns auth state.
  // dataLoadedRef guards against re-loading on token-refresh re-renders (user ref changes hourly).
  useEffect(() => {
    if (user) {
      if (!dataLoadedRef.current) {
        loadData(user.uid);
        if (!isGuest) loadProfile(user.uid);
      }
    } else {
      dataLoadedRef.current = false;
      // Cancel any pending confirmation dialog so stale resolve refs don't linger
      if (confirmResolveRef.current) {
        confirmResolveRef.current(false);
        confirmResolveRef.current = null;
      }
      setConfirmDialog(null);
    }
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps


  // ── Handle import — called directly by ExportImportModal ──
  // Returns true on success. Throws on save failure so the modal can show a specific error.
  const handleImport = async (importedData) => {
    dataLoadedRef.current = true; // import replaces data — treat as loaded
    setData(importedData);
    const ok = saveData(importedData);
    if (!ok) throw new Error("Saving to this device failed. Your data is still open in the app.");
  };

  // ── Per-year logbook storage ──────────────────────────────────────────────
  // Flight rows live in one Firestore doc per year (users/{uid}/logbook/{year})
  // instead of embedded in the single logbook/data doc, so no document can grow
  // unbounded over a multi-decade career. The logbook/data doc keeps only
  // settings + updatedAt and still gates sync/conflict detection with one
  // timestamp — the per-year split is a storage-layer change only, the existing
  // whole-logbook sync/conflict control flow is unchanged.

  // Fetch every year doc and merge into a flat `data`-shaped object (monthIdx-year keys).
  const fetchAllYearsData = async (uid) => {
    // From the server only: offline, getDocs "succeeds" with no documents, which reads as an empty logbook.
    const snap = await getDocsFromServer(collection(db, "users", uid, "logbook"));
    const merged = {};
    snap.forEach(docSnap => {
      if (docSnap.id === "data") return; // the settings/pointer doc, not a year
      const months = docSnap.data().months || {};
      Object.entries(months).forEach(([monthIdx, rows]) => {
        merged[`${monthIdx}-${docSnap.id}`] = rows;
      });
    });
    return merged;
  };

  // Write a `data`-shaped object out to its per-year docs. Only touches years
  // present in dataToSave — other years already in Firestore are left alone.
  const pushYearsData = async (uid, dataToSave) => {
    const byYear = {};
    Object.keys(dataToSave).forEach(monthKey => {
      const rows = dataToSave[monthKey];
      if (!Array.isArray(rows)) return;
      const [monthIdx, year] = monthKey.split("-");
      if (!byYear[year]) byYear[year] = {};
      byYear[year][monthIdx] = rows;
    });
    await Promise.all(Object.entries(byYear).map(([year, months]) =>
      setDoc(doc(db, "users", uid, "logbook", year), { months }, { merge: true })
    ));
  };

  // ── Helper: apply a Firestore docData snapshot to React state ──
  // `yearsData`, when provided, is the already-fetched per-year merge and takes
  // priority. Falls back to docData.logbookData for not-yet-migrated legacy docs.
  const applyDocData = (docData, yearsData) => {
    const raw = (yearsData && Object.keys(yearsData).length > 0) ? yearsData : docData.logbookData;
    // Guard: {} is truthy in JS — never overwrite local state with an empty map
    if (raw && Object.keys(raw).length > 0) {
      const normalized = {};
      Object.keys(raw).forEach(key => {
        const [mIdx] = key.split("-").map(Number);
        normalized[key] = normalizeMonthRows(raw[key], mIdx, null);
      });
      setData(normalized);
    }
    if (docData.settings) {
      const merged = { ...DEFAULT_SETTINGS, ...pageSeed(docData.settings), ...docData.settings };
      // One-time move to the brand font (JetBrains Mono). Saves made since carry fontMigrated (it is in
      // DEFAULT_SETTINGS), so a font picked afterwards, Courier included, is kept. The device remembers it too,
      // so a save from an older copy of the app (no fontMigrated) can't undo a font picked here.
      let moved = false
      try { moved = localStorage.getItem("elb_font_migrated") === "1" } catch { /* storage unavailable */ }
      if (!docData.settings.fontMigrated && !moved) {
        merged.fontType = "jetbrains"; merged.fontMigrated = 1;
        try { localStorage.setItem("elb_font_migrated", "1") } catch { /* storage unavailable */ }
      }
      if (!Array.isArray(merged.carryForward) || !merged.carryForward.some(r => r.type)) {
        merged.carryForward = DEFAULT_SETTINGS.carryForward;
      }
      settingsRef.current = merged;
      setSettings(merged);
    }
  };

  // ── localStorage helpers ──
  const lsKey            = (uid) => `elb_data_${uid}`;
  const lsSettingsKey    = (uid) => `elb_settings_${uid}`;
  const lsSaveKey        = (uid) => `elb_last_local_save_${uid}`;
  const lsSyncDisplayKey = (uid) => `elb_last_sync_display_${uid}`;
  const lsDutyLogCheckKey = (uid) => `elb_last_dutylog_check_${uid}`;
  const lsUnsyncedKey    = (uid) => `elb_unsynced_${uid}`;
  // The chip's PENDING: edits saved on this device that the cloud has not seen yet. `baselineRef` is the logbook as it stood
  // when it last agreed with the cloud. Loading and pulling re-save the data in a few steps without the user editing anything,
  // so saves inside the short `quietUntilRef` window after them only update the baseline and stay silent.
  const baselineRef = useRef(null);
  const quietUntilRef = useRef(0);
  const goQuiet = () => { quietUntilRef.current = Date.now() + 2000; };
  const setUnsyncedFlag = (v) => {
    setUnsynced(v);
    try { if (user?.uid) { if (v) localStorage.setItem(lsUnsyncedKey(user.uid), "1"); else localStorage.removeItem(lsUnsyncedKey(user.uid)); } } catch { /* storage unavailable — PENDING just is not remembered */ }
  };
  // Regenerate IDs sequentially for each month to prevent duplicates
  const cleanLogbook = (d) => {
    const out = {};
    Object.keys(d).forEach(monthKey => {
      const rows = d[monthKey];
      if (!Array.isArray(rows)) return;
      out[monthKey] = rows.map((row, idx) => ({ ...row, id: idx + 1 }));
    });
    return out;
  };
  // Called wherever the cloud and this device now agree. `pushed`: we just uploaded what is on screen; otherwise we pulled,
  // and the saves that follow re-write the pulled data (quiet window) and set the new baseline.
  const markSynced = (pushed) => {
    localDirtyRef.current = false;
    if (pushed) baselineRef.current = JSON.stringify(cleanLogbook(dataRef.current)); else goQuiet();
    setUnsyncedFlag(false);
  };
  const lsDutyLogDataKey  = (uid) => `elb_last_dutylog_data_${uid}`;

  // ── Background cloud check ──
  // Silently fetches Firestore updatedAt and compares to local lastSyncedAt.
  // If cloud is newer and this device has unsynced local edits, opens the sync
  // conflict modal so the user can choose. If local has no unsynced edits, pulls
  // the cloud data in automatically — nothing to lose, nothing to ask about.
  const checkCloudSync = async (uid) => {
    if (!navigator.onLine) return;
    try {
      const ref  = doc(db, "users", uid, "logbook", "data");
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const cloudData      = snap.data();
      const cloudUpdatedAt = cloudData.updatedAt ? new Date(cloudData.updatedAt).getTime() : 0;
      const lastSyncedAt   = localStorage.getItem(lsSaveKey(uid));
      const lastSyncedMs   = lastSyncedAt ? new Date(lastSyncedAt).getTime() : 0;
      if (!(cloudUpdatedAt > lastSyncedMs && cloudUpdatedAt > 0 && lastSyncedMs > 0)) return;

      if (localDirtyRef.current) {
        // Cloud is newer AND local has unsaved changes — genuine conflict, let user decide.
        const cloudYearsData = await fetchAllYearsData(uid);
        setSyncConflict({ cloudData: { ...cloudData, logbookData: cloudYearsData } });
        return;
      }

      // Cloud is newer but local has no changes since last sync — silent pull
      const cloudYearsData = await fetchAllYearsData(uid);
      applyDocData(cloudData, cloudYearsData);
      if (Object.keys(cloudYearsData).length > 0) localStorage.setItem(lsKey(uid), JSON.stringify(cloudYearsData));
      if (cloudData.settings)    localStorage.setItem(lsSettingsKey(uid), JSON.stringify(cloudData.settings));
      const now = new Date();
      const dateStr = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
      const timeStr = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
      const displayStr = `${dateStr} · ${timeStr}`;
      localStorage.setItem(lsSaveKey(uid), now.toISOString());
      localStorage.setItem(lsSyncDisplayKey(uid), displayStr);
      setLastSyncTime(displayStr);
      markSynced(false);
      setSyncStatus("synced");
      setTimeout(() => setSyncStatus("idle"), 3000);
    } catch (err) {
      console.warn("Background cloud check failed:", err);
    }
  };

  // ── Load data — localStorage first, Firestore fallback (migration) ──
  const loadData = async (uid) => {
    try {
      const localRaw      = localStorage.getItem(lsKey(uid));
      const localSettings = localStorage.getItem(lsSettingsKey(uid));

      // A damaged saved copy is treated as missing and loaded from the cloud instead: falling into
      // the error handler below would leave an empty logbook that a later Sync pushes over the cloud.
      let parsed = null;
      try { parsed = localRaw ? JSON.parse(localRaw) : null; }
      catch (e) { console.error("Saved logbook copy is damaged — loading from cloud:", e); }

      if ((parsed && typeof parsed === "object") || isGuest) {
        // Local data exists — use it directly (instant, no network). A guest has nothing else, saved logbook or not.
        let parsedSettings = null;
        try { parsedSettings = localSettings ? JSON.parse(localSettings) : null; }
        catch { /* damaged settings — the profile/cloud load fills them in */ }
        applyDocData({ logbookData: parsed, settings: parsedSettings });
        goQuiet();
        dataLoadedRef.current = true;
        setDataLoaded(true);
        if (isGuest) return;

        // Restore last sync display timestamp so toolbar shows it even offline
        const storedSyncDisplay = localStorage.getItem(lsSyncDisplayKey(uid));
        if (storedSyncDisplay) setLastSyncTime(storedSyncDisplay);

        // Restore whether edits were still waiting to upload when the app was last closed (the chip's PENDING).
        // Only the chip reads this: the conflict check above still starts from "no local edits", as before.
        setUnsynced(localStorage.getItem(lsUnsyncedKey(uid)) === "1");

        // Restore last Duty Log check timestamp so its toolbar chip isn't blank on load
        const storedDutyLogCheck = localStorage.getItem(lsDutyLogCheckKey(uid));
        if (storedDutyLogCheck) setLastDutyLogCheckTime(storedDutyLogCheck);

        // Restore last-fetched Duty Log entries so crew/remarks/badge still show offline
        const storedDutyLogData = localStorage.getItem(lsDutyLogDataKey(uid));
        if (storedDutyLogData) {
          try { setDutyLogEntries(JSON.parse(storedDutyLogData)); } catch { /* corrupt cache — ignore */ }
        }

        // Background cloud check — runs silently, opens conflict modal if cloud is newer
        checkCloudSync(uid);
        return;
      }

      // No local data — first load or new device — pull from Firestore
      setMigrating(true);
      setLoadFailed(false);
      setMigStep(0);
      // Nothing counts as loaded until the server has answered: a blank logbook taken for the real one
      // gets saved on this device and can be synced over the cloud.
      let docData = null, yearsData = {};
      try {
        const snap = await getDoc(doc(db, "users", uid, "logbook", "data"));
        setMigStep(1);
        if (snap.exists()) {
          docData = snap.data();
          yearsData = await fetchAllYearsData(uid);
        }
      } catch (err) {
        console.error("Load error:", err);
        setLoadFailed(true); // stays behind the loading overlay
        return;
      }
      if (docData && Object.keys(yearsData).length === 0 && docData.logbookData && Object.keys(docData.logbookData).length > 0) {
        // Legacy doc, never split into per-year docs yet — one-time additive
        // migration. The legacy logbookData field is left untouched either way,
        // so this is safe to retry if it fails partway.
        await pushYearsData(uid, docData.logbookData).catch(err => console.error("Year-split migration failed:", err));
        yearsData = docData.logbookData;
      }
      // No await between these and applyDocData: the first save must see the loaded logbook, not the blank one.
      goQuiet();
      dataLoadedRef.current = true;
      setDataLoaded(true);
      if (docData) {
        setMigYears(new Set(Object.keys(yearsData).map(k => k.split("-")[1])).size);
        setMigStep(2);
        applyDocData(docData, yearsData);
        // Persist to localStorage so future loads are instant
        if (Object.keys(yearsData).length > 0) localStorage.setItem(lsKey(uid), JSON.stringify(yearsData));
        if (docData.settings)    localStorage.setItem(lsSettingsKey(uid), JSON.stringify(docData.settings));
        const now = new Date();
        const syncIso = now.toISOString();
        const dateStr = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
        const timeStr = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
        const displayStr = `${dateStr} · ${timeStr}`;
        localStorage.setItem(lsSaveKey(uid), syncIso);
        localStorage.setItem(lsSyncDisplayKey(uid), displayStr);
        setLastSyncTime(displayStr);
        markSynced(false);
        setMigStep(3);
        await new Promise(r => setTimeout(r, 600)); // let "all set" show before the overlay leaves
      }
      setMigrating(false);
    } catch (err) {
      console.error("Load error:", err);
      dataLoadedRef.current = true;
      setDataLoaded(true);
      setMigrating(false);
    }
  };

  // ── Load profile data and merge into settings (migration fallback) ──
  const loadProfile = async (uid) => {
    try {
      const profileRef = doc(db, "users", uid, "profile", "data");
      const profileSnap = await getDoc(profileRef);
      if (profileSnap.exists()) {
        const profileData = profileSnap.data();
        const updated = {
          ...settingsRef.current,
          // logbook/data settings take priority; profile/data is migration fallback only
          fullName: settingsRef.current.fullName || profileData.fullName || "",
          airline: settingsRef.current.airline || profileData.airline || profileData.organization || "",
          licenceNumber: settingsRef.current.licenceNumber || profileData.licenceNumber || "",
          licenceType: settingsRef.current.licenceType || profileData.licenceType || "ATPL(A)",
          homeBase: settingsRef.current.homeBase || profileData.homeBase || "",
        };
        settingsRef.current = updated;
        setSettings(updated);
      }
    } catch (profileErr) {
      console.error("Profile load error:", profileErr);
    }
  };

  // ── Warn before tab close if localStorage save errored ──
  useEffect(() => {
    const handler = (e) => {
      if (saveStatus === "error") {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [saveStatus]);

  // ── Track online/offline status + cloud check on reconnect ──
  useEffect(() => {
    const goOnline = () => {
      setIsOnline(true);
      // Run cloud check when connection is restored — conflict modal opens if cloud is ahead
      if (user?.uid && !isGuest) checkCloudSync(user.uid);
      fetchDutyLog();
    };
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online",  goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online",  goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Cloud check on app resume (tab/PWA comes back to foreground) ──
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && user?.uid && !isGuest && navigator.onLine) {
        checkCloudSync(user.uid);
        fetchDutyLog();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Keep settingsRef in sync so saveData never reads a stale closure ──
  useEffect(() => { settingsRef.current = settings; }, [settings]);

  // ── Keep dataRef in sync ──
  useEffect(() => { dataRef.current = data; }, [data]);

  // ── Save-on-change: write to localStorage on every data update ──
  // localStorage is synchronous and instant — no network, no interval needed.
  // Skip until dataLoadedRef is true to avoid overwriting real data with empty initialData().
  useEffect(() => {
    // dataLoaded as well as the ref: in the pass that loads a saved copy, `data` is still the blank logbook.
    if (!dataLoadedRef.current || !dataLoaded) return;
    saveData(data);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Sync data-theme / data-accent / data-reduce-motion on <html> for brand.css and motion.css ──
  // Follows the live preview while Settings is open. "auto" follows the device's light/dark.
  // The theme is also mirrored to a global localStorage key (not user-scoped) so index.html's
  // pre-paint script can restore the right theme before settings load.
  const [systemDark, setSystemDark] = useState(() => !window.matchMedia?.("(prefers-color-scheme: light)").matches);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: light)");
    if (!mq) return undefined;
    const onChange = (e) => setSystemDark(!e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const look = previewSettings || settings;
  const resolvedTheme = look.theme === "auto" ? (systemDark ? "dark" : "light") : look.theme || "dark";
  const lookAccent = accentId(look);
  const lookAnimOff = look.animEnabled === false;
  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    try { localStorage.setItem("cb-theme", resolvedTheme); } catch { /* storage blocked or full — the theme just isn't remembered for the pre-paint script */ }
  }, [resolvedTheme]);
  useEffect(() => {
    document.documentElement.dataset.accent = lookAccent;
  }, [lookAccent]);
  useEffect(() => {
    document.documentElement.dataset.reduceMotion = String(lookAnimOff); // the brand kit's off switch (motion.css)
  }, [lookAnimOff]);
  const innerStyle = { rise: "rise", stagger: "cascade" }[look.animStyle] || "slide";
  useEffect(() => {
    document.documentElement.dataset.inner = innerStyle; // how things inside a page move (motion.js)
  }, [innerStyle]);

  // ── One-time accent migration: legacy hex → preset id ──
  useEffect(() => {
    if (!settings.accentPreset && settings.accentColor) {
      const migrated = ACCENT_MIGRATION[settings.accentColor] || "gradient";
      const next = { ...settings, accentPreset: migrated };
      settingsRef.current = next;
      setSettings(next);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── On-load cleanup: trim previous month's empty rows once data is ready ──
  useEffect(() => {
    if (!dataLoaded) return;
    const now = new Date();
    const prevMonth = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
    const prevYear  = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
    const prevKey   = `${prevMonth}-${prevYear}`;
    setData(prev => {
      const rows = prev[prevKey];
      if (!rows) return prev;
      const trimmed = rows.filter(row => !Object.keys(EMPTY_ROW()).every(k => !row[k]));
      if (trimmed.length === rows.length) return prev;
      return { ...prev, [prevKey]: trimmed };
    });
  }, [dataLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Midnight cleanup: trim empty rows from the previous month ──
  useEffect(() => {
    let dailyTimer;
    const cleanPrevMonth = () => {
      if (!dataLoadedRef.current) return;
      const now = new Date();
      const m = now.getMonth();
      const y = now.getFullYear();
      const prevMonth = m === 0 ? 11 : m - 1;
      const prevYear  = m === 0 ? y - 1 : y;
      const prevKey   = `${prevMonth}-${prevYear}`;
      setData(prev => {
        const rows = prev[prevKey];
        if (!rows) return prev;
        const trimmed = rows.filter(row => !Object.keys(EMPTY_ROW()).every(k => !row[k]));
        if (trimmed.length === rows.length) return prev;
        return { ...prev, [prevKey]: trimmed };
      });
    };
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
    const msToMidnight = midnight - now.getTime();
    const timer = setTimeout(() => {
      cleanPrevMonth();
      dailyTimer = setInterval(cleanPrevMonth, 86400000);
    }, msToMidnight);
    return () => {
      clearTimeout(timer);
      if (dailyTimer) clearInterval(dailyTimer);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Save settings to localStorage ──
  const saveSettings = (next) => {
    settingsRef.current = next;
    setSettings(next);
    if (!user) return;
    try {
      localStorage.setItem(lsSettingsKey(user.uid), JSON.stringify(next));
    } catch (e) {
      console.error("Settings save error:", e);
    }
  };

  // Briefly flashes the Duty Log toolbar chip bold/bright (✓ or ✗), mirroring
  // the Cloud chip's transient syncStatus "synced"/"error" window.
  const triggerDutyLogFlash = (ms) => {
    clearTimeout(dutyLogFlashTimerRef.current);
    setDutyLogFlash(true);
    dutyLogFlashTimerRef.current = setTimeout(() => setDutyLogFlash(false), ms);
  };

  // ── Duty Log link — reusable fetch, called on mount/code-change, refocus, and reconnect ──
  const fetchDutyLog = () => {
    const code = settingsRef.current.dutyLogSyncCode;
    if (isGuest || !code || !DUTY_LOG_CODE_RE.test(code)) return false; // idle/invalid reset is handled by the effect below
    if (dutyLogFetchingRef.current) return false; // refocus/reconnect firing close together — avoid duplicate requests
    dutyLogFetchingRef.current = true;
    setDutyLogStatus({ state: "loading" });
    fetch(`${DUTY_LOG_SYNC_URL}?code=${encodeURIComponent(code)}`)
      .then(async r => ({ ok: r.ok, status: r.status, body: await r.json().catch(() => null) }))
      .then(({ ok, status, body }) => {
        if (settingsRef.current.dutyLogSyncCode !== code) return; // code changed mid-flight — stale result
        if (!ok) {
          setDutyLogEntries([]);
          if (user?.uid) localStorage.removeItem(lsDutyLogDataKey(user.uid));
          setDutyLogStatus({ state: status === 404 ? "not-found" : "invalid" });
          triggerDutyLogFlash(5000);
          return;
        }
        const logs = body?.logs || [];
        const flat = [];
        for (const log of logs) {
          const dates = dutySectorDates(log); // each sector's own UTC day: one that leaves after midnight is the next day
          (log.sectors || []).forEach((sector, i) => flat.push({ isoDate: dates[i], sector, log }));
        }
        setDutyLogEntries(flat);
        if (user?.uid) localStorage.setItem(lsDutyLogDataKey(user.uid), JSON.stringify(flat));
        setDutyLogStatus({ state: "connected", count: logs.length });
        dutyLogRemarkAppliedRef.current = new Set(); // new data — allow re-checking prefill/append
        const now = new Date();
        const dateStr = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
        const timeStr = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
        const displayStr = `${dateStr} · ${timeStr}`;
        setLastDutyLogCheckTime(displayStr);
        if (user?.uid) localStorage.setItem(lsDutyLogCheckKey(user.uid), displayStr);
        triggerDutyLogFlash(3000);
      })
      .catch(() => {
        if (settingsRef.current.dutyLogSyncCode === code) {
          setDutyLogStatus({ state: "error" });
          triggerDutyLogFlash(5000);
        }
      })
      .finally(() => { dutyLogFetchingRef.current = false; });
    return true; // a check really started
  };

  useEffect(() => {
    if (!dataLoaded) return; // settings still at defaults pre-load — don't treat that as the user clearing their code
    const code = isGuest ? "" : settings.dutyLogSyncCode; // a code saved on a guest's device is kept, not used
    if (!code) {
      setDutyLogEntries([]);
      if (user?.uid) localStorage.removeItem(lsDutyLogDataKey(user.uid));
      setDutyLogStatus({ state: "idle" });
      return;
    }
    if (!DUTY_LOG_CODE_RE.test(code)) {
      setDutyLogEntries([]);
      if (user?.uid) localStorage.removeItem(lsDutyLogDataKey(user.uid));
      setDutyLogStatus({ state: "invalid" });
      return;
    }
    fetchDutyLog();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataLoaded, settings.dutyLogSyncCode]);

  // The combined "sync icon" job is over once the upload and the check have both finished and their result windows have closed.
  useEffect(() => {
    if (syncBoth && syncStatus === "idle" && dutyLogStatus.state !== "loading" && !dutyLogFlash) setSyncBoth(false);
  }, [syncBoth, syncStatus, dutyLogStatus.state, dutyLogFlash]);

  // Finds the Duty Log sector matching a logbook row, by date + departure/arrival.
  // row.date is a bare day-of-month string in this component; combine with the
  // currently selected month/year to get an ISO date comparable to Duty Log's.
  //
  // A duty can repeat the same route (e.g. a shuttle), so date+dep+arr alone can
  // match more than one Duty Log sector. When that happens, disambiguate by
  // whichever sector's block-off time is closest to the row's own STD — but only
  // trust that pick silently within 1 minute; a bigger gap still returns the
  // closest sector (best guess), flagged `uncertain` so the UI can ask the pilot
  // to verify rather than silently linking the wrong one.
  const findDutyLogMatch = (row, month = selectedMonth, year = selectedYear) => {
    if (!dutyLogEntries.length || !row.date || !row.departure || !row.arrival) return null;
    const day = parseInt(row.date, 10);
    if (!day) return null;
    const isoDate = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const candidates = dutyLogEntries.filter(e =>
      e.isoDate === isoDate &&
      dlNorm(e.sector.from) === dlNorm(row.departure) &&
      dlNorm(e.sector.dest) === dlNorm(row.arrival)
    );
    if (!candidates.length) return null;
    if (candidates.length === 1) return { ...candidates[0], uncertain: false };

    if (!row.std || !row.std.trim()) return { ...candidates[0], uncertain: true };
    const rowStdM = parseHHMM(row.std);
    let best = candidates[0], bestDiff = Infinity;
    for (const c of candidates) {
      if (!c.sector.offBlk) continue;
      const diff = Math.abs(parseHHMM(c.sector.offBlk) - rowStdM);
      if (diff < bestDiff) { bestDiff = diff; best = c; }
    }
    return { ...best, uncertain: bestDiff > 1 };
  };

  // Passengers on a logbook row, from its matched Duty Log sector (null when unknown). Only the Year in Review story uses this:
  // the number is never shown in the logbook or saved. Stable between renders so the story is not rebuilt each time.
  const paxOf = useCallback((row, month, year) => {
    const v = String(findDutyLogMatch(row, month, year)?.sector.pax ?? "").trim();
    return /^\d+$/.test(v) ? Number(v) : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dutyLogEntries]);

  // Merge a matched Duty Log sector's remark AND the duty's log-level notes into the
  // row's Remarks field — each appended with its own tag if not already present.
  // Guarded on dataLoaded so this never touches `updateCell`/`data` before the app has
  // finished its initial load (this effect is declared above that gate for stable hook order).
  useEffect(() => {
    if (!dataLoaded || !dutyLogEntries.length) return;
    const mk = `${selectedMonth}-${selectedYear}`;
    const monthRows = data[mk] || [];
    monthRows.forEach((row, idx) => {
      const appliedKey = `${mk}:${row.id}`; // row.id resets per month, so scope the key to the month too
      if (dutyLogRemarkAppliedRef.current.has(appliedKey)) return;
      const match = findDutyLogMatch(row);
      if (!match) return;
      dutyLogRemarkAppliedRef.current.add(appliedKey);

      let merged = row.remarks || "";
      const append = (tag, text) => {
        const trimmed = (text || "").trim();
        if (!trimmed || merged.includes(trimmed)) return;
        merged = merged.trim() ? `${merged}\n\n[${tag}] ${trimmed}` : `[${tag}] ${trimmed}`;
      };
      append("Duty Log - Sector", match.sector.remark);
      append("Duty Log - Notes", match.log.notes);

      if (merged !== (row.remarks || "")) updateCell(idx, "remarks", merged);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataLoaded, dutyLogEntries, data, selectedMonth, selectedYear]);

  // ── Sync local data to/from Firestore (manual, user-triggered) ──
  // 1. PULL: fetch Firestore document and compare updatedAt timestamp with last local sync.
  // 2. If Firestore is newer → show conflict modal (user chooses Keep Local or Keep Cloud).
  // 3. If no conflict → PUSH local data to Firestore.
  const syncData = async () => {
    if (isGuest) { setPaidOpen(true); return; }
    if (!user || syncStatus === "syncing" || !isOnline) return;
    setSyncStatus("syncing");
    if (settings.dutyLogSyncCode && fetchDutyLog()) setSyncBoth(true); // piggyback Duty Log refresh on manual sync taps; the chip shows both as one job
    try {
      const ref = doc(db, "users", user.uid, "logbook", "data");
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Sync timed out")), 15000)
      );

      // PULL — check if Firestore has newer data than last sync
      const snap = await Promise.race([getDoc(ref), timeoutPromise]);
      if (snap.exists()) {
        const cloudData      = snap.data();
        const cloudUpdatedAt = cloudData.updatedAt ? new Date(cloudData.updatedAt).getTime() : 0;
        const lastSyncedAt   = localStorage.getItem(lsSaveKey(user.uid));
        const lastSyncedMs   = lastSyncedAt ? new Date(lastSyncedAt).getTime() : 0;

        // No last-sync time means this device never synced (e.g. its cloud load failed and it is showing
        // blank rows) while the cloud already has a logbook. Which side is right is unknowable, so always
        // ask — pushing blindly here is how an empty logbook used to overwrite the cloud.
        const noBaseline = lastSyncedMs === 0;
        if (noBaseline || (cloudUpdatedAt > lastSyncedMs && cloudUpdatedAt > 0)) {
          if (localDirtyRef.current || noBaseline) {
            // Cloud is newer AND local has unsaved changes — genuine conflict, let user decide.
            // Fetch the per-year data now so the Keep Cloud button has it ready.
            const cloudYearsData = await fetchAllYearsData(user.uid);
            setSyncStatus("idle");
            setSyncConflict({ cloudData: { ...cloudData, logbookData: cloudYearsData } });
            return;
          } else {
            // Cloud is newer but local has no changes since last sync — silent pull
            const cloudYearsData = await fetchAllYearsData(user.uid);
            applyDocData(cloudData, cloudYearsData);
            if (Object.keys(cloudYearsData).length > 0) localStorage.setItem(lsKey(user.uid), JSON.stringify(cloudYearsData));
            if (cloudData.settings)    localStorage.setItem(lsSettingsKey(user.uid), JSON.stringify(cloudData.settings));
            const now = new Date();
            const dateStr = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
            const timeStr = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
            const displayStr = `${dateStr} · ${timeStr}`;
            localStorage.setItem(lsSaveKey(user.uid), now.toISOString());
            localStorage.setItem(lsSyncDisplayKey(user.uid), displayStr);
            setLastSyncTime(displayStr);
            markSynced(false);
            setSyncStatus("synced");
            setTimeout(() => setSyncStatus("idle"), 3000);
            return;
          }
        }
      }

      // No conflict — PUSH local data to Firestore
      const cleanData = {};
      Object.keys(dataRef.current).forEach(monthKey => {
        const rows = dataRef.current[monthKey];
        if (!Array.isArray(rows)) return;
        cleanData[monthKey] = rows.map((row, idx) => ({ ...row, id: idx + 1 }));
      });
      await pushYearsData(user.uid, cleanData);
      const settingsToSave = sanitizeForFirestore(settingsRef.current);
      await Promise.race([
        setDoc(ref, { settings: settingsToSave, updatedAt: new Date().toISOString() }, { merge: true }),
        timeoutPromise,
      ]);

      // Record sync timestamp
      const now = new Date();
      const dateStr = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
      const timeStr = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
      const displayStr = `${dateStr} · ${timeStr}`;
      localStorage.setItem(lsSaveKey(user.uid), now.toISOString());
      localStorage.setItem(lsSyncDisplayKey(user.uid), displayStr);
      setLastSyncTime(displayStr);
      markSynced(true);
      setSyncStatus("synced");
      setTimeout(() => setSyncStatus("idle"), 3000);
    } catch (e) {
      console.error("Sync error:", e);
      setSyncStatus("error");
      setTimeout(() => setSyncStatus("idle"), 5000);
    }
  };

  // ── Conflict resolution: Keep Local — push local data directly over cloud ──
  const resolveKeepLocal = async () => {
    setSyncConflict(null);
    setSyncStatus("syncing");
    try {
      const ref = doc(db, "users", user.uid, "logbook", "data");
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Sync timed out")), 15000)
      );
      const cleanData = {};
      Object.keys(dataRef.current).forEach(monthKey => {
        const rows = dataRef.current[monthKey];
        if (!Array.isArray(rows)) return;
        cleanData[monthKey] = rows.map((row, idx) => ({ ...row, id: idx + 1 }));
      });
      await pushYearsData(user.uid, cleanData);
      const settingsToSave = sanitizeForFirestore(settingsRef.current);
      await Promise.race([
        setDoc(ref, { settings: settingsToSave, updatedAt: new Date().toISOString() }, { merge: true }),
        timeoutPromise,
      ]);
      const now = new Date();
      const dateStr = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
      const timeStr = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
      const displayStr = `${dateStr} · ${timeStr}`;
      localStorage.setItem(lsSaveKey(user.uid), now.toISOString());
      localStorage.setItem(lsSyncDisplayKey(user.uid), displayStr);
      setLastSyncTime(displayStr);
      markSynced(true);
      setSyncStatus("synced");
      setTimeout(() => setSyncStatus("idle"), 3000);
    } catch (e) {
      console.error("resolveKeepLocal error:", e);
      setSyncStatus("error");
      setTimeout(() => setSyncStatus("idle"), 5000);
    }
  };

  // ── Conflict resolution: Keep Cloud — pull cloud data into local ──
  const resolveKeepCloud = () => {
    if (!syncConflict?.cloudData) return;
    applyDocData(syncConflict.cloudData);
    const { logbookData, settings: cloudSettings } = syncConflict.cloudData;
    if (logbookData) localStorage.setItem(lsKey(user.uid), JSON.stringify(logbookData));
    if (cloudSettings) localStorage.setItem(lsSettingsKey(user.uid), JSON.stringify(cloudSettings));
    const now = new Date();
    const dateStr = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    const timeStr = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const displayStr = `${dateStr} · ${timeStr}`;
    localStorage.setItem(lsSaveKey(user.uid), now.toISOString());
    localStorage.setItem(lsSyncDisplayKey(user.uid), displayStr);
    setLastSyncTime(displayStr);
    markSynced(false);
    setSyncConflict(null);
    setSyncStatus("synced");
    setTimeout(() => setSyncStatus("idle"), 3000);
  };

  // Strip NaN, Infinity, and undefined — Firestore rejects all three
  const sanitizeForFirestore = (val) => {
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
  };

  // ── Save data ──
  const saveData = (dataOverride) => {
    if (!user) return true;
    // Never save before loadData has completed — prevents overwriting real data with initialData() empty rows
    if (!dataLoadedRef.current) return false;

    // Saves just after the app loads or pulls from the cloud only write back what was just read: nothing was edited,
    // so the chip stays quiet and the edits-waiting state is left alone.
    const quiet = Date.now() < quietUntilRef.current;

    // ── Visual: show SAVING... immediately, transition to SAVED after 1s of no edits ──
    // The actual localStorage write is instant — this is purely for user feedback.
    if (!quiet) {
      setSaveStatus("saving");
      clearTimeout(saveChipDebounceRef.current);
      clearTimeout(saveChipFadeRef.current);
      clearTimeout(saveChipIdleRef.current);
      saveChipDebounceRef.current = setTimeout(() => {
        setSaveStatus("saved");
        saveChipFadeRef.current = setTimeout(() => {
          setSaveStatus("fading");
          saveChipIdleRef.current = setTimeout(() => setSaveStatus("idle"), 500);
        }, 2000);
      }, 1000);
    }

    try {
      const json = JSON.stringify(cleanLogbook(dataOverride || dataRef.current));

      // Write to localStorage — instant, no network required
      // NOTE: lsSaveKey is intentionally NOT updated here — it tracks cloud sync time only,
      // not local save time. Updating it here would fool the conflict detection into thinking
      // local data is newer than Firestore, suppressing the cloud-newer banner.
      localStorage.setItem(lsKey(user.uid), json);
      localStorage.setItem(lsSettingsKey(user.uid), JSON.stringify(settingsRef.current));

      // Mark local as dirty — used by conflict detection to distinguish Scenario 1 vs 2
      localDirtyRef.current = true;

      if (quiet) {
        // Edits that were still waiting when the app was last closed stay pending until a sync (the baseline is then unknown).
        baselineRef.current = localStorage.getItem(lsUnsyncedKey(user.uid)) === "1" ? "pending" : json;
        return true;
      }
      setUnsyncedFlag(json !== baselineRef.current);

      const now = new Date();
      const dateStr = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
      const timeStr = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
      setLastSaveTime(`${dateStr} · ${timeStr}`);
      return true;
    } catch (e) {
      console.error("Save error:", e);
      setSaveError(e?.message || "Unknown error");
      setSaveStatus("error");
      return false;
    }
  };

  // ── Loading screen ──
  // Inject theme CSS vars early so loading/login screens are also themed
  const themeCss = makeThemeCss(previewSettings || settings);

  // These hooks must run on every render (not skipped by the !user early
  // return below) — React requires the same hooks in the same order every
  // time. Each one already no-ops safely before login (empty pulseRowId,
  // no #root table yet), so hoisting them here changes nothing behaviorally.
  const monthKey = `${selectedMonth}-${selectedYear}`;
  const pageStyle = (previewSettings || settings).pageStyle;
  // A guest's Flight Summary stays on this year, whatever the logbook's picker says.
  const titleYear = isGuest && activeTab === "summary" && summarySubTab === "annual" ? new Date().getFullYear() : selectedYear;

  // The new row's enter animation only needs to play once, on mount.
  useEffect(() => {
    if (newRowId == null) return;
    const t = setTimeout(() => setNewRowId(null), 1000);
    return () => clearTimeout(t);
  }, [newRowId]);

  // Scrolls the pulsing row into view once its month has rendered.
  useEffect(() => {
    if (!pulseRowIds) return;
    const el = document.querySelector(`[data-search-row="${pulseRowIds[0]}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [pulseRowIds, selectedMonth, selectedYear]);

  useEffect(() => () => {
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    jumpTimersRef.current.forEach(clearTimeout);
  }, []);

  // Title bar: tap the logo and the navigation block moves up into the bar. Device-local, not synced.
  // These hooks sit above the `!user` early return so the hook count never changes between renders.
  const [barHidden, setBarHidden] = useState(() => { try { return localStorage.getItem("elb_titlebar_hidden") === "1"; } catch { return false; } });
  const headElRef = useRef(null);
  const flipRef = useRef(null);
  const barAnimsRef = useRef([]);
  // Publishes the pinned header's height so the tab strip sticks right under it.
  const headRO = useRef(null);
  const headRef = useCallback((el) => {
    headRO.current?.disconnect();
    headElRef.current = el;
    if (!el) return;
    const root = el.parentElement;
    const sync = () => root.style.setProperty("--elb-head-h", `${el.getBoundingClientRect().height}px`);
    sync();
    headRO.current = new ResizeObserver(sync);
    headRO.current.observe(el);
  }, []);
  // The layout changes in one step, then the navigation block and everything below it glide from where they were.
  useLayoutEffect(() => {
    const f = flipRef.current;
    flipRef.current = null;
    const head = headElRef.current;
    barAnimsRef.current.forEach((a) => a.cancel());
    barAnimsRef.current = [];
    if (!f || !head) return;
    const cs = getComputedStyle(document.documentElement);
    const duration = parseFloat(cs.getPropertyValue("--elb-dur"));
    if (!(duration > 0)) return; // animations off
    const ease = cs.getPropertyValue("--cb-ease").trim();
    const opts = { duration, easing: ease.startsWith("cubic-bezier") ? ease : "ease" };
    const glide = (el, dy) => { if (el && Math.abs(dy) > 0.5) barAnimsRef.current.push(el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], opts)); };
    glide(head.querySelector(".elb-pageheader"), f.ph - head.querySelector(".elb-pageheader").getBoundingClientRect().top);
    const dH = f.h - head.getBoundingClientRect().height;
    for (let s = head.nextElementSibling; s; s = s.nextElementSibling) glide(s, dH);
  }, [barHidden]);

  if (!user) {
    return (
      <>
        <style>{themeCss}</style>
        <div style={{ background: "var(--elb-bg, #0a0d12)", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--elb-font, 'Courier New', monospace)", color: "var(--elb-acc, #4fc3f7)" }}>
        <div style={{ textAlign: "center" }}>
          <img src="/brand/icons/icon-72.png" alt="ClaudeBorne" width="36" height="36" style={{ marginBottom: 12, display: "block", margin: "0 auto 12px" }} />
          <div style={{ fontSize: 13, letterSpacing: "0.2em" }}>LOADING eLOGBOOK...</div>
        </div>
      </div>
      </>
    );
  }


  const updateCell = async (rowIdx, field, value) => {
    // Aircraft type: normalise to uppercase and warn if genuinely new type
    if (field === "type" && value && value.trim()) {
      const normalized = value.trim().toUpperCase();
      // Build set of known types from all logbook data (already stored uppercase)
      const existingTypes = new Set(
        Object.values(data).flatMap(rows =>
          Array.isArray(rows)
            ? rows.map(r => (r.type || "").trim().toUpperCase()).filter(Boolean)
            : []
        )
      );
      if (existingTypes.size > 0 && !existingTypes.has(normalized)) {
        const confirmed = await showConfirm(
          `Add aircraft type "${normalized}"?`,
          `No flight in your logbook uses this type yet. A new type gets its own takeoff and landing recency and autoland recency, and flights on other types don't count toward it.`
        );
        if (!confirmed) return;
      }
      // Proceed with normalised uppercase value
      value = normalized;
    }

    setData(prev => {
      let current = [...(prev[monthKey] || makeMonthRows(selectedMonth, selectedYear))];
      // Extend stored rows if the edited row is beyond what's been saved (virtual display rows)
      while (current.length <= rowIdx) {
        current.push({ id: current.length + 1, ...EMPTY_ROW() });
      }
      // Normalize time inputs (HHMM format) to HH:MM format
      let normalizedValue = value;
      if (timeCols.includes(field) && value && value.trim()) {
        const trimmed = value.trim();
        if (!trimmed.includes(":")) {
          // Convert HHMM to HH:MM
          const digitsOnly = trimmed.replace(/\D/g, "");
          if (digitsOnly.length >= 3) {
            const h = digitsOnly.slice(0, -2).padStart(2, "0");
            const m = digitsOnly.slice(-2).padStart(2, "0");
            normalizedValue = `${h}:${m}`;
          } else if (digitsOnly.length === 2) {
            normalizedValue = `00:${digitsOnly.padStart(2, "0")}`;
          } else if (digitsOnly.length === 1) {
            normalizedValue = `0${digitsOnly}:00`;
          }
        }
        // Reject impossible flight times (hours >= 24 or minutes >= 60)
        if (normalizedValue?.includes(":")) {
          const [hh, mm] = normalizedValue.split(":").map(Number);
          if (hh >= 24 || mm >= 60) normalizedValue = "";
        }
      }
      // Normalise date input: strip month/year if user types "15/05" or "15/05/2026" — store only the day number
      // The month is already encoded in the month key; day number is all that's needed.
      if (field === "date" && normalizedValue) {
        const parts = normalizedValue.split("/");
        if (parts.length >= 2) {
          // "15/05" → "15",  "15/05/2026" → "15"
          normalizedValue = parts[0].replace(/^0+/, "") || parts[0]; // strip leading zeros except "0"
        }
        // Reject days that don't exist in the currently selected month (e.g. "31" in February)
        const dayNum = parseInt(normalizedValue, 10);
        const maxDay = getDaysInMonth(selectedMonth, selectedYear);
        if (!dayNum || dayNum < 1 || dayNum > maxDay) normalizedValue = "";
      }
      const AUTO_CAPTAIN_RANKS = ["Flight Examiner", "Flight Instructor", "Captain"];
      const updatedRow = { ...current[rowIdx], [field]: normalizedValue };
      // Multi-sector same day: copy type/markings/captain from the row directly above
      // when its date matches, but never clobber values the user already entered.
      if (field === "date" && normalizedValue && current[rowIdx - 1]?.date === normalizedValue) {
        const prevRow = current[rowIdx - 1];
        ["type", "markings", "captain"].forEach(f => {
          if (!updatedRow[f] && prevRow[f]) updatedRow[f] = prevRow[f];
        });
      }
      if (field === "date" && normalizedValue && AUTO_CAPTAIN_RANKS.includes(settingsRef.current.defaultRank) && !updatedRow.captain) {
        updatedRow.captain = "SELF";
      }
      const newRows = current.map((r, i) => i === rowIdx ? updatedRow : r);
      return { ...prev, [monthKey]: newRows };
    });
  };

  const deleteRow = (rowIdx) => {
    setData(prev => {
      const current = prev[monthKey] || makeMonthRows(selectedMonth, selectedYear);
      const newRows = current.filter((_, i) => i !== rowIdx);
      const finalRows = newRows.length > 0 ? newRows : [{ id: 1, ...EMPTY_ROW() }];
      return { ...prev, [monthKey]: finalRows };
    });
  };

  const addSector = () => {
    // Same id the updater below assigns — recomputed here only to flag the row for its enter animation.
    setNewRowId(Math.max(0, ...(data[monthKey] || makeMonthRows(selectedMonth, selectedYear)).map(r => r.id)) + 1);
    setData(prev => {
      const current = prev[monthKey] || makeMonthRows(selectedMonth, selectedYear);
      // Always strictly higher than any existing id — current.length + 1 alone
      // can collide once a row's been deleted (ids aren't renumbered on delete).
      const newId = Math.max(0, ...current.map(r => r.id)) + 1;
      const seeded = {
        ...EMPTY_ROW(),
        type:     settings.defaultAircraftType || "",
        markings: settings.defaultMarkings     || "",
        captain:  settings.defaultCaptain      || "",
      };
      return { ...prev, [monthKey]: [...current, { id: newId, ...seeded }] };
    });
  };

  const handleMonthChange = (newMonthIdx) => {
    setSelectedMonth(newMonthIdx);
    setEditingCell(null);
    setExpandedRowIdx(null);
    setConfirmDeleteRowIdx(null);
  };

  const handleYearChange = (newYear) => {
    setSelectedYear(newYear);
    setEditingCell(null);
    setExpandedRowIdx(null);
    setConfirmDeleteRowIdx(null);
  };

  const goToToday = () => {
    const now = new Date();
    setSelectedMonth(now.getMonth());
    setSelectedYear(now.getFullYear());
    setEditingCell(null);
    setExpandedRowIdx(null);
    setConfirmDeleteRowIdx(null);
  };
  const isCurrentPeriod = selectedMonth === new Date().getMonth() && selectedYear === new Date().getFullYear();
  // Annual Overview is a whole-year view, so its version of the button only changes the year.
  const goToCurrentYear = () => handleYearChange(new Date().getFullYear());

  const stepMonth = (delta) => {
    let newMonth = selectedMonth + delta;
    let newYear = selectedYear;
    if (newMonth < 0) { newMonth = 11; newYear -= 1; }
    else if (newMonth > 11) { newMonth = 0; newYear += 1; }
    if (newYear < YEARS[0] || newYear > YEARS[YEARS.length - 1]) return;
    setSelectedMonth(newMonth);
    setSelectedYear(newYear);
    setEditingCell(null);
    setExpandedRowIdx(null);
    setConfirmDeleteRowIdx(null);
  };
  const toggleBar = () => {
    const next = !barHidden;
    // Phone: the shown bar scrolls with the page, so go back to the top to actually see it.
    if (!next && window.matchMedia("(max-width: 639px)").matches) window.scrollTo(0, 0);
    const head = headElRef.current;
    // Remember where things are now; the layout effect below glides them from here to their new spot.
    flipRef.current = head ? { h: head.getBoundingClientRect().height, ph: head.querySelector(".elb-pageheader").getBoundingClientRect().top } : null;
    setBarHidden(next);
    try { next ? localStorage.setItem("elb_titlebar_hidden", "1") : localStorage.removeItem("elb_titlebar_hidden"); } catch { /* storage blocked */ }
  };
  // Annual Overview is a whole-year view, so the picker drops the month and the arrows step by year.
  const yearOnly = activeTab === "summary" && summarySubTab === "annual";
  // Grand Total and Compliance don't depend on the selected month/year, so the picker is hidden there.
  // Under the title on a phone, visibility keeps the header height; in the tabs row it is left out, so the line runs the full width.
  const showPicker = !(activeTab === "ftl" || (activeTab === "summary" && summarySubTab === "grand"));
  const pickerVis = showPicker ? "visible" : "hidden";
  const yearLocked = isGuest && yearOnly; // greyed, and any tap opens the Paid plan window
  const pickerLock = yearLocked ? { className: "elb-off", onClickCapture: (e) => { e.stopPropagation(); openPaid(); } } : {};
  const stepYear = (delta) => {
    const newYear = selectedYear + delta;
    if (newYear < YEARS[0] || newYear > YEARS[YEARS.length - 1]) return;
    setSelectedYear(newYear);
  };
  const isFirstPeriod = selectedYear === YEARS[0] && (yearOnly || selectedMonth === 0);
  const isLastPeriod = selectedYear === YEARS[YEARS.length - 1] && (yearOnly || selectedMonth === 11);

  // Jumps to a search result's month/year and briefly pulses its row.
  // Steps through tab → year + month → row, each waiting for the previous
  // animation; steps already satisfied are skipped. Animations off = instant.
  const handleSearchJump = (hit) => {
    jumpTimersRef.current.forEach(clearTimeout);
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    setPulseRowIds(null);
    setEditingCell(null);
    setExpandedRowIdx(null);
    setConfirmDeleteRowIdx(null);

    const move = pageMs();
    const gap = move ? move * 2 + 150 : 0;
    const steps = [];
    if (activeTab !== "logbook") steps.push(() => setActiveTab("logbook"));
    if (hit.year !== selectedYear || hit.monthIdx !== selectedMonth) {
      steps.push(() => { setSelectedYear(hit.year); setSelectedMonth(hit.monthIdx); });
    }
    steps.push(() => {
      setPulseRowIds((hit.rows || [hit.row]).map(r => r.id));
      pulseTimerRef.current = setTimeout(() => setPulseRowIds(null), 3500);
    });
    // The search window is still closing; give it a moment before the first step.
    // Coming from Calendar or Map, the list only mounts once that view has left: the row is not there to scroll to before.
    const first = Math.max(settings.animEnabled !== false ? 250 : 0, activeTab === "logbook" && logbookView !== "list" ? gap : 0);
    jumpTimersRef.current = steps.map((fn, i) => setTimeout(fn, first + i * gap));
  };

  // Tapping a sector in the calendar: back to the list view, then the same jump + pulse as a search result.
  const handleCalendarSelect = (row, monthIdx = selectedMonth, year = selectedYear) => {
    changeLogbookView("list");
    handleSearchJump({ year, monthIdx, row });
  };
  // Clicking a day in the calendar: the same, for every sector of that day's duty.
  const handleCalendarDay = (rows, monthIdx, year) => {
    changeLogbookView("list");
    handleSearchJump({ year, monthIdx, rows });
  };

  const settingsButtonTitle = update.needRefresh ? "Settings · update available" : mapUpdate ? "Settings · new offline map" : "Settings";


  // ── Header sync chip — ONE chip, driven only by what is really happening (see SyncChip in ELogbookIcons.jsx) ──
  // Each job is idle | busy | ok (the short window the app holds a result) | bad.
  const dutyOn = !isGuest && isOnline && !!settings.dutyLogSyncCode;
  const dutyBadStates = ["invalid", "not-found", "error"];
  const saveSt = saveStatus === "saving" ? "busy" : saveStatus === "error" ? "bad" : saveStatus === "saved" ? "ok" : "idle";
  const cloudSt = syncStatus === "syncing" ? "busy" : syncStatus === "error" ? "bad" : syncStatus === "synced" ? "ok" : "idle";
  const dutySt = !dutyOn ? "idle"
    : dutyLogStatus.state === "loading" ? "busy"
    : dutyBadStates.includes(dutyLogStatus.state) ? "bad"
    : dutyLogFlash ? "ok" : "idle";
  // The top-bar sync icon runs the cloud upload and the Duty Log check together: while they do, show one combined job.
  const bothActive = syncBoth && (cloudSt !== "idle" || dutySt === "busy" || dutyLogFlash);
  const chipJobs = [];
  if (saveSt !== "idle") chipJobs.push({ k: "save", st: saveSt });
  if (bothActive) {
    const sts = [cloudSt, dutySt];
    chipJobs.push({ k: "both", st: sts.includes("busy") ? "busy" : sts.includes("bad") ? "bad" : "ok", parts: [["cloud", cloudSt === "bad"], ["duty", dutySt === "bad"]] });
  } else {
    if (cloudSt !== "idle") chipJobs.push({ k: "cloud", st: cloudSt });
    if (dutySt !== "idle") chipJobs.push({ k: "duty", st: dutySt });
  }
  // Work in progress or just finished wins over a failure that is still standing (a bad Duty Log code stays red until fixed).
  const chipRank = { busy: 0, ok: 1, bad: 2 };
  const chipJob = chipJobs.sort((a, b) => chipRank[a.st] - chipRank[b.st])[0] || null;
  const retryChipJob = (j) => { if (j.k === "duty") fetchDutyLog(); else if (j.k === "save") saveData(data); else syncData(); };
  const GREY = "var(--cb-ink-dim)";
  const chipLines = [
    { name: "DEVICE", color: saveSt === "bad" ? "var(--cb-danger)" : saveSt === "busy" ? "var(--cb-warn)" : "var(--cb-ok)",
      text: saveSt === "bad" ? "Could not save" : saveSt === "busy" ? "Saving…" : lastSaveTime ? `Saved ${lastSaveTime}` : "Saved on this device" },
    { name: "CLOUD",
      ...(syncStatus === "error" ? { color: "var(--cb-danger)", text: "Last sync failed. Tap to retry." }
        : syncStatus === "syncing" ? { color: "var(--cb-warn)", text: "Syncing…" }
        : unsynced ? { color: "var(--cb-warn)", text: isOnline ? "Changes waiting to upload" : "Offline · changes waiting" }
        : !isOnline ? { color: GREY, text: "Offline" }
        : lastSyncTime ? { color: "var(--cb-ok)", text: `Synced ${lastSyncTime}` }
        : { color: GREY, text: "Not synced yet" }) },
    ...(!isGuest && settings.dutyLogSyncCode ? [{ name: "DUTY LOG",
      ...(!isOnline ? { color: GREY, text: "Offline" }
        : dutyLogStatus.state === "invalid" ? { color: "var(--cb-danger)", text: "Invalid code" }
        : dutyLogStatus.state === "not-found" ? { color: "var(--cb-danger)", text: "No backup found" }
        : dutyLogStatus.state === "error" ? { color: "var(--cb-danger)", text: "Couldn't reach server" }
        : dutyLogStatus.state === "loading" ? { color: "#fb923c", text: "Checking…" }
        : dutyLogStatus.state === "connected" ? { color: "var(--cb-ok)", text: `Linked${dutyLogStatus.count != null ? ` · ${dutyLogStatus.count} log${dutyLogStatus.count === 1 ? "" : "s"}` : ""}${lastDutyLogCheckTime ? ` · ${lastDutyLogCheckTime}` : ""}` }
        : { color: GREY, text: "Not checked yet" }) }] : []),
  ];

  if (isGuest) chipLines.splice(1); // no cloud and no Duty Log: the card shows the device line only

  // Shared between the phone-only chip row and the desktop/tablet period row, so there's one source of truth for both.
  const syncChipsGroup = (
    <SyncChip job={chipJob} rest={{ pending: unsynced, time: timeOnly(lastSyncTime) }} lines={chipLines} onRetry={retryChipJob} local={isGuest} />
  );

  // Month/year selects — shared between the desktop period row and the phone
  // merged row (see elb-iconrow-desktop / elb-merged-phone below) so there's
  // only one set of handlers, even though it renders in two DOM locations.
  // `abbreviateMonth` shortens the option labels for the phone merged row,
  // where the full month name plus the icon toolbar doesn't fit one line.
  const renderMonthYearSelects = (abbreviateMonth) => (
    <div style={{ display: "flex", alignItems: "stretch", gap: 6 }}>
      {!yearOnly && (
        <Select value={selectedMonth} onChange={handleMonthChange} style={abbreviateMonth ? { ...selectStyle, minWidth: 0 } : selectStyle}
          options={MONTHS.map((m, i) => ({ value: i, label: (abbreviateMonth ? m.slice(0, 3) : m).toUpperCase() }))} />
      )}
      <Select value={titleYear} onChange={handleYearChange} style={{ ...selectStyle, minWidth: abbreviateMonth ? 0 : 90 }}
        options={YEARS.map(y => ({ value: y, label: y }))} />
    </div>
  );
  const monthYearSelects = renderMonthYearSelects(narrowTabs);
  const monthYearSelectsPhone = renderMonthYearSelects(true);
  const atNow = yearOnly ? selectedYear === new Date().getFullYear() : isCurrentPeriod;
  const todayBtn = (activeTab === "logbook" || yearOnly) && (
    <button
      onClick={yearOnly ? goToCurrentYear : goToToday}
      disabled={atNow}
      title={yearOnly ? "Go to current year" : "Go to today"}
      style={{
        ...iconBtnStyle,
        color: atNow ? "var(--cb-ink-dim)" : "var(--cb-accent)",
        borderColor: atNow ? "var(--elb-border, #1e3a5f)" : "var(--cb-line-2)",
        opacity: atNow ? 0.4 : 1,
        cursor: atNow ? "not-allowed" : "pointer",
      }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
      </svg>
    </button>
  );

  // Offline chip — inline in the icon row on desktop/tablet, below the sync chips on phone
  const offlineChip = !isOnline && (
    <span style={{ fontSize: 11, color: "var(--cb-warn)", letterSpacing: "0.1em", fontWeight: 700, background: "color-mix(in srgb, var(--cb-warn) 10%, transparent)", border: "1px solid color-mix(in srgb, var(--cb-warn) 30%, transparent)", borderRadius: 4, padding: "2px 8px" }}>
      OFFLINE
    </span>
  );

  // Icon toolbar buttons — shared between the desktop position (top-right,
  // next to the title) and the phone merged row (next to the month/year
  // selects, with the nav arrows/today button dropped for space).
  const iconButtonsRow = (
    <>
      {refreshStatus === "refreshing" && (
        <span style={{ fontSize: 11, color: "var(--cb-warn)", letterSpacing: "0.1em", fontWeight: 700 }}>REFRESHING...</span>
      )}
      <span className="elb-offline-inline">{offlineChip}</span>
      {/* SYNC button */}
      <button
        onClick={syncData}
        disabled={!isGuest && (syncStatus === "syncing" || !isOnline)}
        title={isGuest ? "Sync needs an account" : !isOnline ? "Offline. Connect to sync." : syncStatus === "syncing" ? "Syncing…" : "Sync to cloud"}
        style={{
          ...iconBtnStyle,
          color: !isOnline ? "var(--cb-ink-dim)" : syncStatus === "synced" ? "var(--cb-ok)" : syncStatus === "error" ? "var(--cb-danger)" : syncStatus === "syncing" ? "var(--cb-warn)" : "var(--cb-accent)",
          borderColor: !isOnline ? "var(--cb-line-2)" : syncStatus === "synced" ? "var(--cb-ok)" : syncStatus === "error" ? "var(--cb-danger)" : syncStatus === "syncing" ? "var(--cb-warn)" : "var(--cb-line-2)",
          opacity: (syncStatus === "syncing" || !isOnline) ? 0.4 : 1,
          cursor: (syncStatus === "syncing" || !isOnline) ? "not-allowed" : "pointer",
          ...(isGuest && { color: "var(--cb-ink-dim)", borderColor: "var(--cb-line-2)", opacity: 1, cursor: "pointer", position: "relative" }),
        }}
      >
        <svg
          width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          className={isGuest ? "elb-off" : undefined}
          style={{ animation: syncStatus === "syncing" ? "cb-spin calc(var(--elb-dur, 260ms) * 3.85) linear infinite" : "none" }}
        >
          <polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/>
          <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
        </svg>
        {isGuest && <LockTag />}
      </button>
      {/* Search */}
      <button onClick={() => (isGuest ? openPaid() : setSearchOpen(true))} title="Search logbook" style={{ ...iconBtnStyle, position: "relative" }}>
        <svg className={isGuest ? "elb-off" : undefined} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
        </svg>
        {isGuest && <LockTag />}
      </button>
      {/* Export/Import */}
      <button onClick={() => setExportImportOpen(true)} title="Export / Import" style={iconBtnStyle}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10"/>
          <path d="M2 12h20"/>
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
          <polyline points="18 7 23 7 23 9"/>
          <line x1="23" y1="8" x2="16" y2="8"/>
          <polyline points="6 17 1 17 1 15"/>
          <line x1="1" y1="16" x2="8" y2="16"/>
        </svg>
      </button>
      {/* Settings */}
      <button
        onClick={() => { setSettingsInitialTab(null); setSettingsOpen(true); }}
        title={settingsButtonTitle}
        style={{
          ...iconBtnStyle,
          color: settingsOpen ? "var(--cb-accent)" : "var(--cb-accent)",
          borderColor: settingsOpen ? "var(--cb-accent)" : "var(--cb-line-2)",
          background: settingsOpen ? "color-mix(in srgb, var(--cb-accent) 10%, transparent)" : "transparent",
          position: "relative",
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3"/>
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
        </svg>
        {(update.needRefresh || mapUpdate) && (
          <span className="elb-fade" style={{
            position: "absolute", top: -3, left: -3,
            width: 9, height: 9, borderRadius: "50%",
            background: "var(--cb-accent)",
            border: "1px solid var(--elb-bg, #0a0d12)",
          }} />
        )}
      </button>
      {/* Sign Out — a guest gets Sign in instead */}
      {isGuest ? (
        <button onClick={onSignIn} style={{ ...iconBtnStyle, padding: "5px 10px", fontFamily: "inherit", fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", whiteSpace: "nowrap" }}>
          SIGN IN
        </button>
      ) : (
      <button
        onClick={onLogout}
        title="Sign out"
        style={{
          ...iconBtnStyle,
          color: "var(--cb-accent)",
          borderColor: "var(--elb-border, #1e3a5f)",
        }}
        onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--cb-danger)"; e.currentTarget.style.color = "var(--cb-danger)"; }}
        onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--elb-border, #1e3a5f)"; e.currentTarget.style.color = "var(--cb-accent)"; }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
        </svg>
      </button>
      )}
    </>
  );

  // Night-vision dimming: a black layer over everything. A CSS filter on the app root would
  // re-anchor the position:fixed windows inside it (they'd centre on the page, not the screen).
  const shown = previewSettings || settings;
  const brightness = Number(shown.brightness);
  const dimming = resolvedTheme === "dark" && brightness > 0 && brightness < 100 ? 1 - brightness / 100 : 0;

  const figureSettings = isGuest ? { ...settings, dayNightMethod: "fixed" } : settings;

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <PaidPlanContext.Provider value={openPaid}>
    <div className={"elb-app-root " + (leaving ? `elb-page elb-anim-${paidOpen || settingsOpen ? "fade" : settings.pageStyle || "slide"} elb-leaving` : "elb-fade")} style={{
      background: "var(--elb-bg, #0a0d12)",
      minHeight: "100vh",
      overflowX: "hidden",
      fontFamily: "var(--elb-font, 'Courier New', Courier, monospace)",
      color: "var(--elb-txt, #c8d6e5)",
    }}>
      <style>{`
        .elb-dlgbtn { transition: color 0.15s, background-color 0.15s, border-color 0.15s; }
        @media (max-width: 340px) { .elb-topbar-usertext[data-guest] { display: none !important; } } /* no room for "GUEST" beside the banner; the G avatar says it */
        .elb-guestban { display: grid; grid-template-rows: 1fr; transition: grid-template-rows var(--elb-dur, 260ms) var(--cb-ease-in), opacity var(--elb-dur, 260ms) var(--cb-ease-in); }
        .elb-guestban > div { overflow: hidden; min-height: 0; }
        .elb-guestban.elb-closing { grid-template-rows: 0fr; opacity: 0; }
        .elb-guestban-in { display: flex; align-items: center; gap: 14px; margin: 14px 24px 0; padding: 11px 14px; border-radius: 4px; border-left: 2px solid var(--cb-warn); background: color-mix(in srgb, var(--cb-warn) 10%, var(--cb-surface-1)); color: var(--cb-ink); }
        .elb-guestban-in p { margin: 0; flex: 1; text-align: left; font-family: var(--cb-font-body); font-size: 13px; line-height: 1.5; }
        .elb-guestban-in button { background: none; border: 0; padding: 0 4px; color: var(--cb-ink-2); font-size: 18px; line-height: 1; cursor: pointer; }
        .elb-guestban-in.plan { padding-block: 6px; border-left-color: var(--cb-accent); background: color-mix(in srgb, var(--cb-accent) 10%, var(--cb-surface-1)); }
        .elb-guestban-in.has-action { flex-wrap: wrap; align-items: flex-start; row-gap: 10px; }
        .elb-guestban-act { flex-basis: 100%; display: flex; justify-content: flex-end; }
        .elb-guestban-in .elb-guestban-act button { background: var(--cb-surface-2); border: 1px solid var(--cb-line-2); border-radius: 4px; padding: 8px 14px; color: var(--cb-ink); font-family: var(--cb-font-mono); font-size: 11px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; }
        @keyframes fadeIn    { from { opacity: 0;                } to { opacity: 1;                } }
        @keyframes blink     { 0%,100% { opacity:1; } 50% { opacity:0.3; } }
        @keyframes elb-mig-stripe { to { background-position: 28px 0; } }
        @keyframes elb-mig-pulse  { 50% { opacity: 0.55; transform: scale(0.94); } }
        @keyframes elb-mig-blink  { 50% { opacity: 0.25; } }
        .elb-mig { width: min(420px, calc(100vw - 32px)); text-align: center; display: flex; flex-direction: column; align-items: center; }
        .elb-mig-logo { display: block; margin: 0 auto 14px; animation: elb-mig-pulse 2.2s ease-in-out infinite; }
        .elb-mig-art { width: auto; padding: 0; margin-bottom: 10px; background: none; border: 0; box-shadow: none; }
        .elb-mig-art::after { display: none; }
        .elb-mig-title { font-size: 13px; letter-spacing: 0.18em; margin-bottom: 8px; }
        .elb-mig-sub { font-size: 11px; letter-spacing: 0.1em; color: var(--cb-ink-dim); margin-bottom: 22px; }
        .elb-mig-bar { width: 100%; display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
        .elb-mig-seg { height: 6px; position: relative; overflow: hidden; background: var(--elb-bg3, #1b2340); border: 1px solid var(--elb-border, rgba(255,255,255,0.12)); }
        .elb-mig-seg::before { content: ""; position: absolute; inset: 0; width: 0; background-image: var(--cb-grad, linear-gradient(135deg, var(--cb-accent), #3B8DFF)); transition: width 0.45s ease; }
        .elb-mig-seg.done::before { width: 100%; }
        .elb-mig-seg.on::before {
          width: 100%; background-size: 28px 100%; animation: elb-mig-stripe 0.8s linear infinite;
          background-image: repeating-linear-gradient(115deg, var(--elb-acc, #3FE0C5) 0 10px, color-mix(in srgb, var(--elb-acc, #3FE0C5) 45%, transparent) 10px 20px);
        }
        .elb-mig-steps { width: 100%; list-style: none; margin: 14px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; text-align: left; }
        .elb-mig-steps li { display: flex; align-items: center; gap: 10px; font-size: 12px; letter-spacing: 0.06em; color: var(--cb-ink-dim); }
        .elb-mig-steps li.on { color: var(--elb-txt, #e8ecf5); }
        .elb-mig-steps li.done { color: var(--elb-txt-muted, #b8c0d4); }
        .elb-mig-gl { flex: none; width: 16px; height: 16px; display: grid; place-items: center; border: 1px solid var(--elb-border, rgba(255,255,255,0.12)); font-size: 10px; line-height: 1; }
        .on > .elb-mig-gl { border-color: var(--elb-acc, #3FE0C5); }
        .on > .elb-mig-gl::after { content: ""; width: 6px; height: 6px; background: var(--elb-acc, #3FE0C5); animation: elb-mig-blink 1s ease-in-out infinite; }
        .done > .elb-mig-gl { border-color: var(--elb-acc, #3FE0C5); background: var(--elb-acc, #3FE0C5); color: var(--cb-surface-0); }
        .done > .elb-mig-gl::after { content: "✓"; font-weight: 700; }
        .elb-mig-fin { margin-top: 18px; font-size: 12px; letter-spacing: 0.12em; min-height: 18px; }
        @media (prefers-reduced-motion: reduce) { .elb-mig-logo, .elb-mig-seg.on::before, .on > .elb-mig-gl::after { animation: none; } }
        @keyframes cb-pulse  { 0%,100% { opacity:1; transform:scale(1); } 50% { opacity:0.4; transform:scale(0.75); } }
        @keyframes row-pulse { 0%, 100% { background-color: transparent; }
                                15%, 55% { background-color: rgba(255,138,0,0.5); }
                                35%, 75% { background-color: rgba(255,138,0,0.08); } }
        ${themeCss}
        /* ── Topbar responsive ── */
        .elb-topbar {
          overflow: hidden;
        }
        .elb-topbar-brand {
          flex: 0 0 auto;
          min-width: 0;
          position: relative;
        }
        /* Transparent tap target over the logo mark (banner padding 20px + 64px mark) */
        .elb-logotap { display: none; position: absolute; left: 20px; top: 0; bottom: 0; width: 64px; padding: 0; border: 0; background: none; cursor: pointer; }
        /* iPad and up: header + navigation block pinned together; tap the logo and the navigation block moves into the bar */
        @media (min-width: 640px) {
          .elb-logotap { display: block; }
          /* clip (not hidden) so sticky works; oxygen.css only sets this from 641px, and 640px must not fall in a gap */
          .elb-app-root { overflow-x: clip !important; }
          .elb-app-main .elb-headwrap { position: sticky; top: 0; z-index: 30; display: grid; grid-template-columns: minmax(0, 1fr); background: var(--cb-surface-0); } /* solid: the glass top bar must not show the logbook behind it */
          .elb-app-main .elb-topbar { position: static; }
          .elb-app-main .elb-tabsbar { top: var(--elb-head-h, 168px); }
          .elb-app-main[data-bar-hidden="true"] .elb-topbar,
          .elb-app-main[data-bar-hidden="true"] .elb-pageheader { grid-area: 1 / 1; }
          .elb-app-main[data-bar-hidden="true"] .elb-topbar { height: auto !important; }
          .elb-app-main[data-bar-hidden="true"] .elb-topbar-brand { height: 60px; align-self: center !important; }
          /* Name, subtitle and avatar fade out (and back); the header is laid over them */
          .elb-topbar .cb-banner > div:nth-child(2), .elb-topbar-right { transition: opacity var(--elb-dur, 260ms) var(--cb-ease), visibility 0s; }
          .elb-app-main[data-bar-hidden="true"] .elb-topbar .cb-banner > div:nth-child(2),
          .elb-app-main[data-bar-hidden="true"] .elb-topbar-right { opacity: 0; visibility: hidden; transition: opacity var(--elb-dur, 260ms) var(--cb-ease-in), visibility 0s linear var(--elb-dur, 260ms); }
          .elb-app-main[data-bar-hidden="true"] .elb-pageheader { position: relative; z-index: 31; }
          .elb-app-main[data-bar-hidden="true"] .elb-pageheader {
            background: transparent !important; border-bottom: 0 !important; box-sizing: border-box;
            margin-left: 100px;
            min-height: calc(61px + var(--ios-edge, 0px) + env(safe-area-inset-top, 0px));
            padding: calc(env(safe-area-inset-top, 0px) + var(--ios-edge, 0px) + 8px) 24px 8px 0 !important;
            display: grid !important; align-items: center; gap: 4px 20px;
            grid-template-columns: auto 1fr; grid-template-areas: "title icons" ". chips";
          }
          .elb-app-main[data-bar-hidden="true"] .elb-pageheader-top,
          .elb-app-main[data-bar-hidden="true"] .elb-title-col,
          .elb-app-main[data-bar-hidden="true"] .elb-pageheader-right { display: contents !important; }
          .elb-app-main[data-bar-hidden="true"] .elb-title-col > :first-child { grid-area: title; }
          .elb-app-main[data-bar-hidden="true"] .elb-chiprow-flash { grid-area: chips; justify-self: end; }
          .elb-app-main[data-bar-hidden="true"] .elb-iconrow-desktop { grid-area: icons; justify-self: end; }
          .elb-app-main[data-bar-hidden="true"] .elb-title-text { font-size: 30px !important; }
        }
        /* Above 700px there is room for the sync chip in the same row, just left of the icons */
        @media (min-width: 701px) {
          .elb-app-main[data-bar-hidden="true"] .elb-pageheader { grid-template-columns: auto minmax(0, 1fr) auto; grid-template-areas: "title chips icons"; }
        }
        /* Below 900px: title, chip and icon row would run into each other or past the screen edge, so tighten the spacing */
        @media (min-width: 640px) and (max-width: 899px) {
          .elb-app-main[data-bar-hidden="true"] .elb-pageheader { gap: 4px 8px; margin-left: 90px; padding-right: 12px !important; }
          .elb-app-main[data-bar-hidden="true"] .elb-iconrow-desktop { gap: 3px !important; }
        }
        /* Phone: tap the logo and the month/year title moves up beside it; selector and icons share one row, sync chip under the icons.
           The hidden block is pinned; the shown view scrolls away as before. */
        @media (max-width: 639px) {
          .elb-logotap { display: block; }
          /* clip (not hidden) so position: sticky works against the page scroll, as on iPad (oxygen.css) */
          .elb-app-root { overflow-x: clip !important; }
          .elb-app-main[data-bar-hidden="true"] .elb-chiprow-phone { justify-content: flex-end !important; }
          .elb-app-main[data-bar-hidden="true"] .elb-headwrap {
            position: sticky; top: 0; z-index: 30; display: grid; grid-template-columns: minmax(0, 1fr);
            background: linear-gradient(135deg, var(--elb-bghd,#0d1117) 0%, var(--elb-bgalt,#161d2a) 100%);
            border-bottom: 1px solid var(--elb-bdr,#1e3a5f);
          }
          .elb-app-main[data-bar-hidden="true"] .elb-topbar,
          .elb-app-main[data-bar-hidden="true"] .elb-pageheader { grid-area: 1 / 1; }
          .elb-app-main[data-bar-hidden="true"] .elb-topbar { align-self: start; }
          .elb-app-main[data-bar-hidden="true"] .elb-topbar .cb-banner > div:nth-child(2),
          .elb-app-main[data-bar-hidden="true"] .elb-topbar-right { opacity: 0; visibility: hidden; transition: opacity var(--elb-dur, 260ms) var(--cb-ease-in), visibility 0s linear var(--elb-dur, 260ms); }
          .elb-topbar .cb-banner > div:nth-child(2), .elb-topbar-right { transition: opacity var(--elb-dur, 260ms) var(--cb-ease), visibility 0s; }
          .elb-app-main[data-bar-hidden="true"] .elb-pageheader {
            position: relative; z-index: 31; box-sizing: border-box;
            background: transparent !important; border-bottom: 0 !important;
            padding: calc(env(safe-area-inset-top, 0px) + var(--ios-edge, 0px)) 12px 3px !important;
            display: grid !important; align-items: center; gap: 0 6px;
            grid-template-columns: minmax(0, 1fr) auto;
            grid-template-rows: calc(61px + var(--ios-edge, 0px)) auto auto auto;
            grid-template-areas: "title title" "period icons" "chips chips" "offl offl";
          }
          .elb-app-main[data-bar-hidden="true"] .elb-pageheader-top { display: contents !important; }
          /* The header lies over the whole bar, logo included: let taps fall through to the logo button, keep the controls tappable */
          .elb-app-main[data-bar-hidden="true"] .elb-pageheader { pointer-events: none; }
          .elb-app-main[data-bar-hidden="true"] .elb-merged-phone,
          .elb-app-main[data-bar-hidden="true"] .elb-iconrow-desktop,
          .elb-app-main[data-bar-hidden="true"] .elb-chiprow-phone { pointer-events: auto; }
          .elb-app-main[data-bar-hidden="true"] .elb-title-col > :first-child { grid-area: title; margin-left: 80px; white-space: nowrap; }
          .elb-app-main[data-bar-hidden="true"] .elb-title-text { font-size: clamp(22px, 7.6vw, 30px) !important; }
          .elb-app-main[data-bar-hidden="true"] .elb-merged-phone { grid-area: period; min-width: 0; margin-top: 4px; }
          .elb-app-main[data-bar-hidden="true"] .elb-iconrow-desktop { grid-area: icons; flex-wrap: nowrap; justify-content: flex-end !important; gap: 4px !important; }
          .elb-app-main[data-bar-hidden="true"] .elb-iconrow-desktop button { padding: 3px 4px !important; }
          .elb-app-main[data-bar-hidden="true"] .elb-iconrow-desktop button > svg { width: 18px !important; height: 18px !important; }
          .elb-app-main[data-bar-hidden="true"] .elb-chiprow-flash { grid-area: chips; }
          .elb-app-main[data-bar-hidden="true"] .elb-chiprow-phone:not(.elb-chiprow-flash) { grid-area: offl; }
        }
        /* Very narrow phones (320 to 359px): selector and icons no longer fit side by side, so the icons drop under the selector */
        @media (max-width: 359px) {
          .elb-app-main[data-bar-hidden="true"] .elb-pageheader { grid-template-areas: "title title" "period period" "icons icons" "chips chips" "offl offl"; grid-template-rows: calc(61px + var(--ios-edge, 0px)) auto auto auto auto; }
          .elb-app-main[data-bar-hidden="true"] .elb-iconrow-desktop { margin-top: 4px; }
          .elb-app-main[data-bar-hidden="true"] .elb-chiprow-flash { margin-top: 4px; }
        }
        /* Wider phones (480 to 639px): room for the sync chip in the same row, between the selector and the icons */
        @media (min-width: 480px) and (max-width: 639px) {
          .elb-app-main[data-bar-hidden="true"] .elb-pageheader {
            grid-template-columns: auto minmax(0, 1fr) auto;
            grid-template-areas: "title title title" "period chips icons" "offl offl offl";
            grid-template-rows: calc(61px + var(--ios-edge, 0px)) auto auto;
          }
          .elb-app-main[data-bar-hidden="true"] .elb-chiprow-flash { margin-top: 4px; }
        }
        /* Wide enough (landscape iPad): title, selector and icons share one row */
        @media (min-width: 960px) {
          /* The logo is the anchor: --elb-logo-top is its distance from the top of the bar (below the notch strip) and
             --elb-logo-h its height. Title, selector and icons are centred on the logo from these two numbers, so moving
             the logo means changing --elb-logo-top and nothing else. */
          .elb-app-main[data-bar-hidden="true"] { --elb-logo-top: 10px; --elb-logo-h: 60px; --elb-logo-bottom: 10px; }
          .elb-app-main[data-bar-hidden="true"] .elb-topbar-brand { height: var(--elb-logo-h); align-self: flex-start !important; margin-top: var(--elb-logo-top); }
          .elb-app-main[data-bar-hidden="true"] .elb-pageheader {
            /* title, chip and icons share one row, 30px tall, centred on the logo: the bar is only as tall as the logo
               plus --elb-logo-top above and --elb-logo-bottom below */
            grid-template-rows: 30px;
            padding-top: calc(env(safe-area-inset-top, 0px) + var(--ios-edge, 0px) + var(--elb-logo-top) + (var(--elb-logo-h) - 30px) / 2) !important;
            padding-bottom: calc((var(--elb-logo-h) - 30px) / 2 + var(--elb-logo-bottom)) !important;
          }
        }
        .elb-topbar-right {
          flex: 0 0 auto;
          min-width: 0;
        }
        .elb-topbar-usertext {
          min-width: 0;
          overflow: hidden;
        }
        .elb-topbar-username {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          max-width: 100%;
          display: block;
        }
        .elb-pageheader {
          gap: 6px;
        }
        .elb-iconrow-desktop { display: flex; }
        .elb-offline-inline { display: contents; }
        .elb-tabsrow { display: flex; flex-wrap: wrap; align-items: center; column-gap: 12px; }
        .elb-tabsrow > .elb-maintabs { flex: 1 0 auto; }
        .elb-pageheader-period { display: flex; margin-left: auto; padding: 3px 24px 3px 0; }
        /* Sync chip left of the icons. Same padding above and below, with the icons centred on the title */
        @media (min-width: 640px) {
          .elb-pageheader { padding-top: 10px !important; padding-bottom: 10px !important; }
          .elb-pageheader-top { align-items: center !important; }
          /* the tabs start as far down as the picker beside them (its 3px top padding) */
          .elb-tabsrow { align-items: flex-start; }
          .elb-tabsrow > .elb-maintabs { margin-top: 3px; }
          .elb-pageheader-right { flex-direction: row-reverse !important; align-items: center !important; }
        }
        .elb-merged-phone { display: none; }
        .elb-chiprow-phone { display: none; }
        .elb-chiprow-flash { display: flex; }
        /* iPad portrait and narrower: slimmer tabs leave room for the picker beside them */
        @media (min-width: 640px) and (max-width: 899px) {
          .elb-maintab { padding: 7px 10px !important; }
          .elb-pageheader-period { padding-right: 12px; }
          /* the sync chip is its icon alone: its words do not fit beside the title and the icons (tap it for the details) */
          .elb-chiprow-flash .elb-chip-words { display: none; }
          .elb-chiprow-flash button { min-width: 28px; justify-content: center; }
        }
        /* The narrowest of these: offline, with SIGN IN, the row still needs a smaller title and less padding */
        @media (min-width: 640px) and (max-width: 699px) {
          .elb-pageheader { padding-left: 12px !important; padding-right: 12px !important; }
          .elb-pageheader-top { gap: 8px !important; }
          .elb-pageheader-top .elb-title-text { font-size: 30px !important; }
        }
        @media (max-width: 639px) {
          .elb-tabsrow > .elb-maintabs { flex-basis: 100%; }
          .elb-topbar-caam { display: none; }
          .elb-topbar-username { max-width: min(100%, 180px); }
          .elb-pageheader-right { gap: 6px !important; }
          .elb-offline-inline { display: none; }
          .elb-pageheader-top { gap: 8px !important; }          .elb-pageheader { gap: 2px; }
          .elb-pageheader-period { display: none; }
          .elb-merged-phone { display: flex; }
          .elb-chiprow-phone { display: flex; }
          /* The chip's words change width (PENDING, SYNCING + …); don't let that widen the right column,
             or the header row wraps and the toolbar drops below the title (561–640px) */
          .elb-chiprow-flash { contain: inline-size; }
          .elb-merged-phone button, .elb-iconrow-desktop button { padding: 4px 5px !important; }
          /* Header grid: title on row 1; picker left + icons right on row 2; sync/offline chips right below */
          .elb-pageheader-top { display: grid !important; grid-template-columns: auto 1fr; align-items: center !important; }
          .elb-title-col { display: contents; }
          .elb-pageheader-right { display: contents !important; }
          .elb-title-col > :first-child, .elb-chiprow-phone { grid-column: 1 / -1; }
          .elb-title-text { font-size: clamp(28px, 9vw, 40px) !important; }
          /* Fit narrow phones (360px): top bar user chip shrinks */
          .elb-iconrow-desktop { flex-wrap: wrap; justify-content: flex-end; }
          .elb-topbar-right { flex: 1 1 0; min-width: 0; justify-content: flex-end; padding-right: 12px !important; }
          .elb-topbar-usertext { flex: 0 1 auto; }
          .elb-merged-phone svg:not(.cbsel-cv) { width: 20px !important; height: 20px !important; }
          .elb-iconrow-desktop button > svg { width: 20px !important; height: 20px !important; }
          .elb-merged-phone .cbsel-btn { padding: 4px 6px !important; min-width: 0 !important; }
          .elb-app-root { display: flex; flex-direction: column; }
          .elb-app-main { flex: 1; min-height: 0; }
          .elb-footer-active-period { display: none; }
        }
        /* Narrow phones: picker + icons don't fit one row, so the icon row (and chips) drop under the picker, left-aligned */
        @media (max-width: 490px) {
          .elb-iconrow-desktop { grid-column: 1 / -1; }
          .elb-iconrow-desktop, .elb-chiprow-phone { justify-content: flex-start !important; }
        }
        /* Narrow phones: the 3 main tabs share the row in equal thirds, icon above a small label */
        @media (max-width: 520px) {
          .elb-maintabs { align-items: stretch !important; gap: 2px !important; }
          .elb-maintab {
            flex: 1 1 0 !important; min-width: 0; flex-direction: column; justify-content: center;
            gap: 4px !important; padding: 8px 2px !important; font-size: 10px !important;
            letter-spacing: 0.06em !important; white-space: normal !important; text-align: center;
          }
        }
        /* Desktop-only sticky footer: pins the footer to the bottom of the
           viewport instead of it trailing after a block of empty space when
           the table content doesn't fill a tall screen. iPad/tablet (up to
           1024px) and phone keep the plain document-flow footer. */
        @media (min-width: 1025px) {
          .elb-app-root { display: flex; flex-direction: column; }
          .elb-app-main { flex: 1; min-height: 0; }
        }
      `}</style>

      {/* Desktop-only (>=1025px) sticky-footer wrapper — pins the footer to the
          bottom of the viewport instead of leaving it stranded above a block of
          empty space when the table content is shorter than the screen. Tablet
          (iPad) and phone are unaffected — see .elb-app-main media query below. */}
      <div className="elb-app-main" data-bar-hidden={barHidden}>

      <div className="elb-headwrap" ref={headRef}>
      {/* ── TOPBAR ── */}
      <div className="elb-topbar" style={{
        background: "var(--cb-surface-0, #0a1020)",
        borderBottom: "1px solid rgba(255,255,255,0.07)",
        height: "calc(60px + var(--ios-edge, 0px))",
        paddingTop: "calc(env(safe-area-inset-top, 0px) + var(--ios-edge, 0px))",
        display: "flex",
        alignItems: "center",
        flexShrink: 0,
      }}>
        {/* LEFT: Brand banner with corner chevrons */}
        <div className="elb-topbar-brand" style={{ alignSelf: "stretch", display: "flex", alignItems: "center", flexShrink: 0 }}>
          <BrandBanner subtitle="PILOT eLOGBOOK" />
          <button type="button" className="elb-logotap" aria-label={barHidden ? "Show title bar" : "Hide title bar"} onClick={toggleBar} />
        </div>

        {/* RIGHT: User info + avatar */}
        <div className="elb-topbar-right" style={{ display: "flex", alignItems: "center", gap: 12, marginLeft: "auto", paddingRight: 20 }}>
          <div className="elb-topbar-usertext" data-guest={isGuest || undefined} style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
            <span className="elb-topbar-username" style={{
              fontFamily: "'Tourney',system-ui,sans-serif",
              fontWeight: 700, fontSize: 12, letterSpacing: "0.14em",
              color: "var(--elb-txt,#e8f4fd)", lineHeight: 1,
            }}>
              {(isGuest ? "Guest" : settings.fullName || user.displayName || user.email || "").toUpperCase()}
            </span>
            {!isGuest && (settings.airline || settings.licenceType || settings.licenceNumber) && (
              <span style={{
                fontFamily: "var(--cb-font-mono)",
                fontSize: 9, letterSpacing: "0.16em",
                color: "rgba(255,255,255,0.30)", lineHeight: 1,
              }}>
                {[settings.airline, [settings.licenceType, settings.licenceNumber].filter(Boolean).join("/")].filter(Boolean).join(" · ").toUpperCase()}
              </span>
            )}
          </div>
          {user.photoURL ? (
            <img src={user.photoURL} alt="avatar" style={{ width: 30, height: 30, borderRadius: "50%", border: "1.5px solid var(--cb-accent)", flexShrink: 0 }} />
          ) : (
            <div style={{
              width: 30, height: 30, borderRadius: "50%", flexShrink: 0,
              background: "linear-gradient(135deg,var(--cb-accent) 0%,#3B8DFF 55%,#5B6BFF 100%)",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: "'Tourney',system-ui,sans-serif", fontWeight: 700, fontSize: 14, color: "var(--cb-surface-0)",
            }}>
              {(isGuest ? "G" : settings.fullName || user.displayName || user.email || "?")[0].toUpperCase()}
            </div>
          )}
        </div>
      </div>

      {/* ── PAGE HEADER ── */}
      <div className="elb-pageheader" style={{
        background: "linear-gradient(135deg, var(--elb-bghd,#0d1117) 0%, var(--elb-bgalt,#161d2a) 100%)",
        borderBottom: "1px solid var(--elb-bdr,#1e3a5f)",
        padding: "18px 24px",
        display: "flex", flexDirection: "column",
        flexShrink: 0,
      }}>
        <div className="elb-pageheader-top" style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        {/* LEFT: Title */}
        <div className="elb-title-col">
          <PageSwitch pageKey={activeTab === "summary" && summarySubTab === "annual" ? `y:${titleYear}` : `m:${monthKey}`} order={TITLE_ORDER} pageStyle={pageStyle} style={{ display: "flex", alignItems: "baseline", gap: "0.22em", lineHeight: 1 }}>
            {!yearOnly && <span className="elb-title-text" style={{ fontFamily: "'Tourney',system-ui,sans-serif", fontWeight: 700, fontSize: 36, letterSpacing: "0.02em", color: "var(--elb-txt,#e8f4fd)" }}>{MONTHS[selectedMonth]}</span>}
            <span className="elb-title-text" style={{ fontFamily: "'Tourney',system-ui,sans-serif", fontWeight: 700, fontSize: 36, letterSpacing: "0.02em", background: "linear-gradient(135deg,var(--cb-accent) 0%,#3B8DFF 55%,#5B6BFF 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>{titleYear}</span> {/* brand-ok: the year wears the brand gradient */}
          </PageSwitch>
          {/* PHONE-ONLY: month/year selects + today sit right under the title (nav arrows dropped for space) */}
          <div className="elb-merged-phone" style={{ alignItems: "center" }}>
            <div {...pickerLock} style={{ display: "flex", alignItems: "stretch", gap: 4, visibility: pickerVis }}>{monthYearSelectsPhone}{todayBtn}</div>
          </div>
        </div>

        {/* RIGHT: sync/utility toolbar + save chip */}
        <div className="elb-pageheader-right" style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 10 }}>
          {/* Icon buttons row — beside the title on every width */}
          <div className="elb-iconrow-desktop" style={{ gap: 6, justifyContent: "flex-end", alignItems: "center" }}>
            {iconButtonsRow}
          </div>
          {/* Sync chip under the icons */}
          <div className="elb-chiprow-phone elb-chiprow-flash" style={{ justifyContent: "flex-end", alignItems: "center" }}>
            {syncChipsGroup}
          </div>
          <div className="elb-chiprow-phone" style={{ justifyContent: "flex-end", alignItems: "center" }}>
            {offlineChip}
          </div>
        </div>
        </div>

        </div>
      </div>

        {/* ── TABS ── with the period picker at the end of the row (on a phone it is under the title instead) */}
        <MainTabs
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: "logbook",  icon: <TabLogbookIcon />, label: "LOGBOOK" },
            { id: "summary",  icon: <TabSummaryIcon />, label: "FLIGHT SUMMARY" },
            { id: "ftl",      icon: <TabLimitsIcon />,  label: "COMPLIANCE" },
          ]}
          aside={showPicker &&
        <div className="elb-pageheader-period">
          <div {...pickerLock} style={{ display: "flex", alignItems: "stretch", gap: 8 }}>
            <button
              onClick={() => (yearOnly ? stepYear(-1) : stepMonth(-1))}
              disabled={isFirstPeriod}
              title={yearOnly ? "Previous year" : "Previous month"}
              style={{
                ...iconBtnStyle,
                color: isFirstPeriod ? "var(--cb-ink-dim)" : "var(--cb-accent)",
                opacity: isFirstPeriod ? 0.4 : 1,
                cursor: isFirstPeriod ? "not-allowed" : "pointer",
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6"/>
              </svg>
            </button>
            {monthYearSelects}
            <button
              onClick={() => (yearOnly ? stepYear(1) : stepMonth(1))}
              disabled={isLastPeriod}
              title={yearOnly ? "Next year" : "Next month"}
              style={{
                ...iconBtnStyle,
                color: isLastPeriod ? "var(--cb-ink-dim)" : "var(--cb-accent)",
                opacity: isLastPeriod ? 0.4 : 1,
                cursor: isLastPeriod ? "not-allowed" : "pointer",
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6"/>
              </svg>
            </button>
            {todayBtn}
          </div>
        </div>
          }
        />

      {bannerExit.mounted && (
        <div className={"elb-guestban" + closingCls(bannerExit)}>
          <div>
            {/* keyed so a change of message rises in again */}
            <div key={bannerExit.payload} ref={bannerExit.closing ? hideInner : showInner} data-inner-box="" className={"elb-guestban-in elb-anim-rise" + (bannerHasButton ? " has-action" : "") + (bannerExit.payload === "plan" ? " plan" : "")} role="note">
              <p>{GUEST_REMINDERS[bannerExit.payload]}</p>
              <button type="button" aria-label="Dismiss" onClick={closeBanner}>×</button>
              {bannerHasButton && (
                <div className="elb-guestban-act">
                  <button type="button" onClick={backUpFromBanner} style={{ boxShadow: "var(--elb-key)" }}>Back up</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── CONTENT ── */}
      <div style={{ padding: "18px 24px" }}>
        <PageSwitch pageKey={activeTab} order={TAB_IDS} pageStyle={pageStyle} appear>

        {/* ── LOGBOOK TAB ── */}
        {activeTab === "logbook" && (
          <div className="elb-subtabs elb-viewtoggle" role="tablist" aria-label="Logbook views">
            {[
              { id: "list", label: "SECTORS", icon: <SectorsIcon /> },
              { id: "calendar", label: "CALENDAR", icon: <CalendarIcon /> },
              { id: "map", label: "MAP", icon: <MapIcon /> },
            ].map(v => (
              <button
                key={v.id}
                type="button"
                role="tab"
                className="elb-subtab"
                aria-selected={logbookView === v.id}
                onClick={() => changeLogbookView(v.id)}
              >
                {v.icon}
                <span>{v.label}</span>
              </button>
            ))}
          </div>
        )}
        {/* A view or month change is a page move; the key remounts only on a view change. */}
        {activeTab === "logbook" && <PageSwitch pageKey={`${logbookView}:${monthKey}`} order={VIEW_ORDER} pageStyle={pageStyle}><div key={logbookView}>
        {logbookView === "calendar" && (
          <CalendarView
            data={data}
            settings={figureSettings}
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
            onSelectSector={isGuest ? openPaid : handleCalendarSelect}
            onSelectDay={isGuest ? openPaid : handleCalendarDay}
          />
        )}
        {logbookView === "map" && (
          <MapView
            data={data}
            year={selectedYear}
            monthIdx={selectedMonth}
            theme={resolvedTheme}
            animate={settings.animEnabled !== false}
            onOpenSector={handleCalendarSelect}
            computeFlightTimes={(row, year, monthIdx) => calcFlightTimes(row, figureSettings.dayNightMethod, year, monthIdx)}
            onlineOnly={isGuest}
            guest={isGuest}
          />
        )}
        {logbookView === "list" && (
          <LogbookTab
            data={data}
            settings={figureSettings}
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
            editingCell={editingCell}
            setEditingCell={setEditingCell}
            expandedRowIdx={expandedRowIdx}
            setExpandedRowIdx={setExpandedRowIdx}
            confirmDeleteRowIdx={confirmDeleteRowIdx}
            setConfirmDeleteRowIdx={setConfirmDeleteRowIdx}
            pulseRowIds={pulseRowIds}
            newRowId={newRowId}
            setActivePopup={setActivePopup}
            updateCell={updateCell}
            deleteRow={deleteRow}
            addSector={addSector}
            findDutyLogMatch={findDutyLogMatch}
          />
        )}
        </div></PageSwitch>}

        {/* ── SUMMARY TAB ── */}
        {activeTab === "summary" && (
          <FlightSummaryTab
            data={data}
            settings={figureSettings}
            selectedMonth={isGuest ? new Date().getMonth() : selectedMonth}
            selectedYear={isGuest ? new Date().getFullYear() : selectedYear}
            setSelectedMonth={setSelectedMonth}
            setSelectedYear={setSelectedYear}
            setActiveTab={setActiveTab}
            subTab={summarySubTab}
            setSubTab={setSummarySubTab}
            paxOf={paxOf}
            guest={isGuest}
            uid={user.uid}
          />
        )}

        {/* ── FTL & RECENCY TAB ── */}
        {activeTab === "ftl" && (
          <LimitsRecencyTab
            data={data}
            settings={figureSettings}
            setActivePopup={setActivePopup}
            guest={isGuest}
            onHistoryWarning={(historyWarningHidden) => saveSettings({ ...settingsRef.current, historyWarningHidden })}
          />
        )}
        </PageSwitch>
      </div>

      {/* ── REGULATORY REFERENCE POPUP ── */}
      {popupExit.mounted && (() => {
        const p = FTL_POPUPS[popupExit.payload];
        if (!p) return null;
        return (
          <div
            className={"elb-fade" + closingCls(popupExit)}
            onClick={e => { if (e.target === e.currentTarget) setActivePopup(null); }}
            style={{
              position: "fixed", inset: 0,
              background: "rgba(0,0,0,0.68)",
              zIndex: 1000,
              display: "flex", alignItems: "center", justifyContent: "center",
              padding: 20,
            }}
          >
            <ChamferFrame className={"elb-pop" + closingCls(popupExit)} pad="20px 22px 18px" style={{
              maxWidth: 480, width: "100%",
              fontFamily: "var(--elb-font, 'Courier New', monospace)",
            }}>
              {/* Header */}
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
                <div style={{ textAlign: "left" }}>
                  <div style={{ fontSize: "var(--elb-hint-sz)", letterSpacing: "0.16em", color: "var(--cb-accent, #4fc3f7)", marginBottom: 5, textAlign: "left" }}>{p.para}</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "var(--cb-ink, #e8ecf5)", letterSpacing: "0.07em", lineHeight: 1.45, textAlign: "left" }}>{p.title}</div>
                </div>
                <button className="elb-dlgbtn"
                  onClick={() => setActivePopup(null)}
                  style={{
                    background: "var(--cb-surface-2)", border: "1px solid var(--cb-line-2, #1e3a5f)", borderRadius: 4,
                    color: "var(--cb-ink-dim, #7c87a3)", fontFamily: "var(--elb-font, 'Courier New', monospace)", fontSize: 12,
                    width: 22, height: 22, cursor: "pointer", flexShrink: 0,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--cb-danger)"; e.currentTarget.style.color = "var(--cb-danger)"; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--cb-line-2, #1e3a5f)"; e.currentTarget.style.color = "var(--cb-ink-dim, #7c87a3)"; }}
                >✕</button>
              </div>
              <div style={{ height: 1, background: "var(--cb-line-2, #1e3a5f)", marginBottom: 14 }} />
              {/* Body */}
              <div
                style={{ fontSize: "var(--elb-desc-sz)", color: "var(--cb-ink-2, #b8c0d4)", lineHeight: 1.9, letterSpacing: "0.03em", textAlign: "justify" }}
                dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(p.body) }}
              />
              {/* Note */}
              {p.note && (
                <div
                  style={{
                    marginTop: 14, padding: "9px 12px",
                    background: "color-mix(in srgb, var(--cb-accent) 6%, transparent)",
                    borderLeft: "2px solid var(--cb-accent, #4fc3f7)",
                    borderRadius: "0 4px 4px 0",
                    fontSize: "var(--elb-hint-sz)", color: "var(--cb-ink-2, #b8c0d4)", lineHeight: 1.75, letterSpacing: "0.03em", textAlign: "justify",
                  }}
                  dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(p.note) }}
                />
              )}
            </ChamferFrame>
          </div>
        );
      })()}

      {/* ── AUTOSAVE ERROR MODAL ── */}
      {saveErrorExit.mounted && (
        <div
          className={"elb-fade" + closingCls(saveErrorExit)}
          onClick={e => { if (e.target === e.currentTarget) { setSaveStatus("idle"); setSaveError(""); } }}
          style={{
            position: "fixed", inset: 0,
            background: "rgba(0,0,0,0.72)",
            zIndex: 3000,
            display: "flex", alignItems: "center", justifyContent: "center",
            padding: 20,
          }}
        >
          <ChamferFrame className={"elb-pop" + closingCls(saveErrorExit)} color="var(--cb-danger)" pad="20px 22px 18px" style={{
            maxWidth: 420, width: "100%",
            fontFamily: "var(--elb-font, 'Courier New', monospace)",
          }}>
            {/* Header */}
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--cb-danger)", letterSpacing: "0.07em" }}>SAVE FAILED</div>
              </div>
              <button className="elb-dlgbtn"
                onClick={() => { setSaveStatus("idle"); setSaveError(""); }}
                style={{
                  background: "transparent", border: "1px solid var(--cb-line-2, #1e3a5f)", borderRadius: 4,
                  color: "var(--cb-ink-dim, #7c87a3)", fontFamily: "var(--elb-font, 'Courier New', monospace)", fontSize: 12,
                  width: 22, height: 22, cursor: "pointer", flexShrink: 0,
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--cb-danger)"; e.currentTarget.style.color = "var(--cb-danger)"; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--cb-line-2, #1e3a5f)"; e.currentTarget.style.color = "var(--cb-ink-dim, #7c87a3)"; }}
              >✕</button>
            </div>
            <div style={{ height: 1, background: "color-mix(in srgb, var(--cb-danger) 20%, transparent)", marginBottom: 14 }} />
            {/* Message */}
            <div style={{ fontSize: 13, color: "var(--cb-ink-2, #b8c0d4)", lineHeight: 1.7, marginBottom: 14 }}>
              Saving to this device failed. Free up storage if you can, then tap Retry.
              {saveErrorExit.payload && (
                <div style={{ marginTop: 8, fontSize: 11, color: "var(--cb-ink-dim, #7c87a3)", fontFamily: "var(--elb-font, 'Courier New', monospace)", letterSpacing: "0.05em" }}>
                  {saveErrorExit.payload}
                </div>
              )}
            </div>
            {/* Action Buttons */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button className="elb-dlgbtn"
                onClick={() => { setSaveStatus("idle"); setSaveError(""); }}
                style={{
                  background: "transparent", border: "1px solid var(--cb-line-2, #1e3a5f)", borderRadius: 4,
                  color: "var(--cb-ink-dim, #7c87a3)", fontFamily: "var(--elb-font, 'Courier New', monospace)",
                  fontSize: 11, letterSpacing: "0.12em", padding: "6px 16px", cursor: "pointer",
                }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--cb-accent, #4fc3f7)"; e.currentTarget.style.color = "var(--cb-accent, #4fc3f7)"; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--cb-line-2, #1e3a5f)"; e.currentTarget.style.color = "var(--cb-ink-dim, #7c87a3)"; }}
              >DISMISS</button>
              <button className="elb-dlgbtn"
                onClick={() => { setSaveStatus("dirty"); saveData(data); }}
                style={{
                  background: "color-mix(in srgb, var(--cb-danger) 10%, transparent)", border: "1px solid var(--cb-danger)", borderRadius: 4,
                  color: "var(--cb-danger)", fontFamily: "var(--elb-font, 'Courier New', monospace)",
                  fontSize: 11, letterSpacing: "0.12em", padding: "6px 20px", cursor: "pointer",
                  fontWeight: 700,
                }}
                onMouseEnter={e => e.currentTarget.style.background = "color-mix(in srgb, var(--cb-danger) 18%, transparent)"}
                onMouseLeave={e => e.currentTarget.style.background = "color-mix(in srgb, var(--cb-danger) 10%, transparent)"}
              >↺ RETRY</button>
            </div>
          </ChamferFrame>
        </div>
      )}

      {!isGuest && <OfflineMapNotice onOpen={() => { setSettingsInitialTab("maps"); setSettingsOpen(true); }} />}

      {/* ── SETTINGS MODAL ── */}
      <SettingsModal
        open={settingsOpen}
        initialTab={settingsInitialTab}
        onClose={() => { setSettingsOpen(false); setPreviewSettings(null); setSettingsInitialTab(null); }}
        settings={settings}
        onSave={saveSettings}
        dutyLogStatus={dutyLogStatus}
        onPreview={setPreviewSettings}
        userEmail={user?.email}
        onDeleteAccount={onDeleteAccount}
        onReauthAndDelete={onReauthAndDelete}
        onReauthAndDeleteGoogle={onReauthAndDeleteGoogle}
        onReauthAndDeleteGooglePopup={onReauthAndDeleteGooglePopup}
        userProvider={userProvider}
        onSignIn={isGuest ? onSignIn : undefined}
        onFeedback={() => setFeedbackOpen(true)}
        onGuide={() => setGuideOpen(true)}
        needRefresh={update.needRefresh}
        updateServiceWorker={update.updateServiceWorker}
        checkForUpdate={update.checkForUpdate}
        checkingUpdate={update.checkingUpdate}
        updateChecked={update.updateChecked}
        currentBuildVersion={update.current.version}
        autoUpdateDisabled={update.autoUpdateDisabled}
        setAutoUpdateDisabled={update.setAutoUpdateDisabled}
      />

      {/* ── BRANDED CONFIRM DIALOG (replaces window.confirm) ── */}
      {confirmExit.mounted && (
        <div className={"elb-fade" + closingCls(confirmExit)} style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.72)", zIndex: 3000,
          display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
          fontFamily: "var(--elb-font, 'Courier New', monospace)",
        }}>
          <ChamferFrame className={"elb-pop" + closingCls(confirmExit)} pad="24px 24px 20px" style={{
            width: "100%", maxWidth: 420,
          }}>
            <div style={{ fontSize: "var(--elb-td-sz)", fontWeight: 700, color: "var(--elb-txt, #e8ecf5)", marginBottom: 12, letterSpacing: "0.04em" }}>
              {confirmExit.payload?.title}
            </div>
            <div style={{ fontSize: "var(--elb-hint-sz)", color: "var(--elb-txt-muted, #b8c0d4)", lineHeight: 1.7, marginBottom: 20 }}>
              {confirmExit.payload?.body}
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button className="elb-dlgbtn" onClick={handleConfirmNo} style={{
                background: "var(--cb-surface-2)", border: "1px solid var(--elb-border, #1a3050)",
                color: "var(--elb-txt-muted, #b8c0d4)", fontFamily: "inherit",
                fontSize: "var(--elb-hint-sz)", letterSpacing: "0.1em", padding: "7px 18px",
                cursor: "pointer", borderRadius: 4,
              }}>CANCEL</button>
              <button className="elb-dlgbtn" onClick={handleConfirmYes} style={{
                background: "var(--cb-pri)", border: "1px solid transparent",
                color: "var(--cb-on-acc)", fontFamily: "inherit",
                fontSize: "var(--elb-hint-sz)", letterSpacing: "0.1em", padding: "7px 18px",
                cursor: "pointer", borderRadius: 4, fontWeight: 700,
              }}>CONFIRM</button>
            </div>
          </ChamferFrame>
        </div>
      )}

      {/* ── PAID PLAN (guest) ── */}
      {paidExit.mounted && (
        <div className={"elb-fade" + closingCls(paidExit)} onClick={e => { if (e.target === e.currentTarget) setPaidOpen(false); }} style={{
          position: "fixed", inset: 0, background: "var(--cb-scrim)", zIndex: 3000,
          display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
          fontFamily: "var(--elb-font, 'Courier New', monospace)",
        }}>
          <ChamferFrame className={"elb-pop" + closingCls(paidExit)} pad="24px 24px 20px" style={{ width: "100%", maxWidth: 300 }}
            role="dialog" aria-modal="true" aria-label="This feature is locked">
            <div style={{ fontSize: "var(--elb-td-sz)", fontWeight: 700, color: "var(--elb-txt, #e8ecf5)", marginBottom: 12, letterSpacing: "0.04em" }}>
              This feature is locked
            </div>
            <div style={{ fontSize: "var(--elb-hint-sz)", color: "var(--elb-txt-muted, #b8c0d4)", lineHeight: 1.7, marginBottom: 20, fontFamily: "var(--cb-font-body)" }}>
              A paid plan unlocks it.
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
              <button className="elb-dlgbtn" autoFocus onClick={() => setPaidOpen(false)} style={{
                background: "var(--cb-surface-2)", border: "1px solid var(--elb-border, #1a3050)", boxShadow: "var(--elb-key)",
                color: "var(--elb-txt-muted, #b8c0d4)", fontFamily: "inherit",
                fontSize: "var(--elb-hint-sz)", letterSpacing: "0.1em", padding: "7px 18px",
                cursor: "pointer", borderRadius: 4,
              }}>CLOSE</button>
              <button className="elb-dlgbtn" onClick={onSignIn} style={{
                background: "var(--cb-pri)", border: "1px solid transparent", boxShadow: "var(--elb-key)",
                color: "var(--cb-on-acc)", fontFamily: "inherit",
                fontSize: "var(--elb-hint-sz)", letterSpacing: "0.1em", padding: "7px 18px",
                cursor: "pointer", borderRadius: 4, fontWeight: 700,
              }}>SIGN IN →</button>
            </div>
          </ChamferFrame>
        </div>
      )}

      {/* ── EXPORT/IMPORT MODAL ── */}
      <ExportImportModal
        open={exportImportOpen}
        onClose={() => setExportImportOpen(false)}
        monthData={data}
        settings={settings}
        user={user}
        onImport={handleImport}
        computeFlightTimes={(row, year, monthIdx) => calcFlightTimes(row, figureSettings.dayNightMethod, year, monthIdx)}
        confirm={showConfirm}
      />

      {/* ── SEARCH MODAL ── */}
      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        monthData={data}
        dutyLogEntries={dutyLogEntries}
        onJumpTo={handleSearchJump}
      />

      {/* ── FEEDBACK MODAL ── */}
      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        user={user}
      />

      {/* ── HOW-TO GUIDE MODAL ── */}
      <HowToGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        version={APP_VERSION}
      />


      {/* ── SYNC CONFLICT MODAL ── */}
      {/* Shown when Firestore has newer data than this device's last sync. Fully blocking by
          design — no dismiss, no click-outside, no Escape — a wrong guess here loses real data,
          so unlike the update toast there's no safe default/countdown; the user must choose. */}
      {syncConflictExit.mounted && (
        <div className={"elb-fade" + closingCls(syncConflictExit)} style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(3px)", zIndex: 4000,
          display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
        }}>
          <ChamferFrame className={"elb-pop" + closingCls(syncConflictExit)} color="var(--cb-warn)" pad="18px 18px 16px" style={{
            width: "min(360px, 100%)",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <span style={{
                width: 7, height: 7, borderRadius: "50%", flexShrink: 0,
                background: "var(--cb-warn)", boxShadow: "0 0 0 3px color-mix(in srgb, var(--cb-warn) 20%, transparent)",
              }} />
              <span style={{
                fontFamily: "var(--elb-font, 'Courier New', monospace)", fontSize: 10,
                letterSpacing: "0.14em", color: "var(--cb-warn)", textTransform: "uppercase",
              }}>
                Sync conflict
              </span>
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--cb-ink, #e8ecf5)", letterSpacing: "0.02em", marginBottom: 10 }}>
              Cloud has newer data
            </div>
            <div style={{ fontSize: 12.5, color: "var(--cb-ink-2, #b8c0d4)", lineHeight: 1.6, marginBottom: 16 }}>
              Another device synced after your last sync here. Choose which version to keep. The other one will be overwritten.
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="elb-dlgbtn"
                onClick={resolveKeepLocal}
                style={{
                  flex: 1, background: "var(--cb-surface-2)", border: "1px solid var(--cb-line-2, #1e3a5f)", borderRadius: 4,
                  color: "var(--cb-ink-dim, #7c87a3)", fontFamily: "var(--elb-font, 'Courier New', monospace)",
                  fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase",
                  padding: "10px 0", cursor: "pointer", opacity: 0.7,
                }}
              >Keep local</button>
              <button className="elb-dlgbtn"
                onClick={resolveKeepCloud}
                style={{
                  flex: 1, background: "var(--cb-warn)", border: "none", borderRadius: 4,
                  color: "#241a03", fontFamily: "var(--elb-font, 'Courier New', monospace)",
                  fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase",
                  padding: "10px 0", cursor: "pointer",
                }}
              >Keep cloud</button>
            </div>
            <div style={{
              display: "flex", justifyContent: "space-between",
              fontFamily: "var(--elb-font, 'Courier New', monospace)", fontSize: 9.5,
              color: "var(--cb-ink-dim, #7c87a3)", marginTop: 12, paddingTop: 10,
              borderTop: "1px solid rgba(255,255,255,0.07)",
            }}>
              <span>LOCAL SYNCED · {lastSyncTime || "—"}</span>
              <span>CLOUD UPDATED · {syncConflictExit.payload?.cloudData?.updatedAt
                ? new Date(syncConflictExit.payload.cloudData.updatedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) + " · " + new Date(syncConflictExit.payload.cloudData.updatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
                : "—"}</span>
            </div>
          </ChamferFrame>
        </div>
      )}

      {/* ── PWA UPDATE PROMPT ── */}
      {/* Toast is non-blocking so it can show any time; isBusy only defers the automatic countdown-fire, not a manual click */}
      <UpdatePrompt
        ready={updateReady}
        update={update}
        isBusy={saveStatus === "saving"}
      />

      {/* ── MIGRATION OVERLAY ── */}
      {/* Shown once on first load when pulling existing data from Firestore into localStorage */}
      {migratingExit.mounted && (
        <div className={"elb-fade" + closingCls(migratingExit)} style={{
          position: "fixed", inset: 0, background: "color-mix(in srgb, var(--cb-surface-0) 94%, transparent)", zIndex: 5000,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: "var(--cb-font-mono)",
        }}>
          <div className="elb-mig" style={{ color: "var(--elb-acc, #3FE0C5)" }}>
          {loadFailed ? (
            <div role="alertdialog" aria-label="Couldn't load your logbook" className="elb-fade">
              <div className="elb-mig-title">COULDN'T LOAD YOUR LOGBOOK</div>
              <div className="elb-mig-sub">Check your connection, then try again. Nothing has been changed.</div>
              <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
                <button type="button" className="cb-btn" onClick={onLogout}>SIGN OUT</button>
                <button type="button" className="cb-btn cb-btn--primary" autoFocus onClick={() => loadData(user.uid)}>TRY AGAIN</button>
              </div>
            </div>
          ) : (<>
            <DrawnLoader art="sync" className="elb-mig-art" />
            <div className="elb-mig-title">MIGRATING YOUR DATA</div>
            <div className="elb-mig-sub">One-time setup. Copying your logbook to this device.</div>
            <div className="elb-mig-bar">
              {[0, 1, 2].map(i => <div key={i} className={"elb-mig-seg" + (i < migStep ? " done" : i === migStep ? " on" : "")} />)}
            </div>
            <ul className="elb-mig-steps">
              {[
                "Reading your profile",
                migStep > 1 ? (migYears ? `Downloaded ${migYears} year${migYears === 1 ? "" : "s"} of flights` : "Downloaded your logbook") : "Downloading your logbook",
                migStep >= 3 ? "Saved to this device" : "Saving to this device",
              ].map((label, i) => (
                <li key={i} className={i < migStep ? "done" : i === migStep ? "on" : ""}><span className="elb-mig-gl" />{label}</li>
              ))}
            </ul>
            <div className="elb-mig-fin">{migStep >= 3 ? "OPENING YOUR LOGBOOK" : ""}</div>
          </>)}
          </div>
        </div>
      )}

      </div>
      {/* ── FOOTER ── */}
      <div style={{
        padding: "10px 24px",
        borderTop: "1px solid var(--cb-surface-0)",
        fontSize: 11,
        color: "var(--cb-ink-dim)",
        letterSpacing: "0.12em",
        display: "flex",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 8,
      }}>
        <span>eLOGBOOK {APP_VERSION} · CAAM</span>
        <span>CAD 1901 · MCAR 2016 Regulations 69 &amp; 74</span>
        <span className="elb-footer-active-period">{MONTHS[selectedMonth].toUpperCase()} {selectedYear} ACTIVE</span>
      </div>
    </div>
    {dimming > 0 && <div style={{ position: "fixed", inset: 0, background: "#000", opacity: dimming, pointerEvents: "none", zIndex: 6000 }} />}
    </PaidPlanContext.Provider>
  );
}

// Below 900px the picker beside the tabs shows the short month name.
const narrowQuery = () => window.matchMedia("(max-width: 899px)");
const onNarrowChange = notify => { const m = narrowQuery(); m.addEventListener("change", notify); return () => m.removeEventListener("change", notify); };
const isNarrow = () => narrowQuery().matches;

const iconBtnStyle = {
  background: "var(--cb-surface-2)",
  boxShadow: "var(--elb-key)", // keycap edge, sinks when pressed (oxygen.css)
  border: "1px solid var(--elb-border, #1e3a5f)",
  borderRadius: 4,
  color: "var(--cb-accent)",
  cursor: "pointer",
  padding: "5px 7px",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  transition: "color 0.15s, border-color 0.15s",
};

const selectStyle = {
  background: "var(--elb-bg2, #0d1520)",
  border: "1px solid var(--elb-border, #1e3a5f)",
  borderRadius: 4,
  color: "var(--elb-acc, #4fc3f7)",
  fontSize: 15,
  fontFamily: "var(--cb-font-mono)",
  fontWeight: 700,
  padding: "4px 10px", lineHeight: "16px",
  letterSpacing: "0.08em",
  cursor: "pointer",
  outline: "none",
  minWidth: 140,
};

