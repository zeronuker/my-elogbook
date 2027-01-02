import { useState } from "react";
import { getCoords } from "./airportCoords";
import PageSwitch from "./PageSwitch";
import {
  parseHHMM, toHHMM, isPointDay,
  getAllSectors, rollingMins, rolling12MonthFlightMins, ftlCls,
} from "./logbookCalculations";
import { FTL_COLOR, FTL_BG, FTL_BORDER } from "./logbookConstants";
import { FlightDutyIcon, RecencyIcon } from "./SubTabIcons";
import { PaidChip } from "./PaidPlan";
import { shortOfDays, shortOfYear } from "./logbookRules";

const SUB_ORDER = ["flight", "recency"];

const SUB_TABS = [
  { id: "flight",  label: "FLIGHT & DUTY", icon: <FlightDutyIcon /> },
  { id: "recency", label: "RECENCY",       icon: <RecencyIcon /> },
];

// `guest`: hours and counts only, in grey, with no verdict of any kind.
// `onHistoryWarning(hidden)` remembers whether the "not enough history" warning is folded away.
export default function LimitsRecencyTab({ data, settings, setActivePopup, guest, onHistoryWarning }) {
  const [subTab, setSubTab] = useState("flight");

  const dutyBufferMins = settings.useStandardFormula === false
    ? 0
    : (Number(settings.preFlightBuffer) || 0) + (Number(settings.postFlightBuffer) || 0);

  const allSectors = getAllSectors(data, dutyBufferMins, settings.dayNightMethod);

  // ── FTL computations (live from logbook data) ──────────────────────────────
  const today = new Date();
  today.setHours(23, 59, 59, 999);

  // "N consecutive days" = today + the previous N-1 days; the flying day counts as one of the days
  const ft28dMins   = rollingMins(allSectors, 27,  "flightMins", today);
  const ft12mMins   = rolling12MonthFlightMins(allSectors, today);
  const duty7dMins  = rollingMins(allSectors,  6,  "dutyMins",   today);
  const duty14dMins = rollingMins(allSectors, 13,  "dutyMins",   today);
  const duty28dMins = rollingMins(allSectors, 27,  "dutyMins",   today);

  // A limit is incomplete while the logbook does not go back far enough to cover its window
  const earliest = allSectors.reduce((first, s) => (!first || s.date < first ? s.date : first), null);
  const short7  = shortOfDays(earliest, today, 7);
  const short14 = shortOfDays(earliest, today, 14);
  const short28 = shortOfDays(earliest, today, 28);

  const ftlLimits = [
    { key: "ft28d", label: "ANY 28 CONSECUTIVE DAYS",           used: ft28dMins,   max: 100 * 60, popupId: "ftl-28d", incomplete: short28 },
    { key: "ft12m", label: "ANY 12 MONTHS (END OF PREV MONTH)", used: ft12mMins,   max: 900 * 60, popupId: "ftl-12m", incomplete: shortOfYear(earliest, today) },
  ];
  const dutyLimits = [
    { key: "duty7d",  label: "DUTY · ANY 7 CONSECUTIVE DAYS",  used: duty7dMins,  max:  55 * 60, popupId: "duty-7d",  incomplete: short7  },
    { key: "duty14d", label: "DUTY · ANY 14 CONSECUTIVE DAYS", used: duty14dMins, max:  95 * 60, popupId: "duty-14d", incomplete: short14 },
    { key: "duty28d", label: "DUTY · ANY 28 CONSECUTIVE DAYS", used: duty28dMins, max: 190 * 60, popupId: "duty-28d", incomplete: short28 },
  ];

  const allComputedLimits = [...ftlLimits, ...dutyLimits].map(l => ({
    ...l,
    rawPct: l.max ? (l.used / l.max) * 100 : 0,
    status: ftlCls(l.max ? (l.used / l.max) * 100 : 0),
  }));

  const bannerCls = allComputedLimits.some(l => l.status === "red")    ? "red"
                  : allComputedLimits.some(l => l.status === "yellow") ? "yellow"
                  : "green";

  const bannerMessages = {
    green:  { label: "WITHIN LIMITS",                  text: "Flight time and cumulative duty are below 80% of every CAD 1901 limit, based on your logbook entries." },
    yellow: { label: "APPROACHING LIMIT",              text: "At least one limit is at 80% or more of its CAD 1901 maximum. Check them before accepting further duty." },
    red:    { label: "LIMIT REACHED OR EXCEEDED",      text: "At least one CAD 1901 limit is at 100% or more, based on your logbook entries. Check your hours before any further duty and tell your Chief Pilot and CAAM." },
  };
  const bannerInfo = bannerMessages[bannerCls];
  const anyIncomplete = !guest && allComputedLimits.some(l => l.incomplete);
  const historyHidden = !!settings.historyWarningHidden;

  // Unique aircraft types found in logbook for recency dropdown
  const aircraftTypes = [...new Set(allSectors.map(s => s.type).filter(Boolean))].sort();

  // ── Takeoff & Landing Recency computation ────────────────────────────────
  const cutoff90 = new Date(today);
  cutoff90.setDate(today.getDate() - 90);
  cutoff90.setHours(0, 0, 0, 0);

  // Helper: determine if takeoff/landing is day or night based on settings
  const isDayTakeoffDynamic = (sector) => {
    if (settings.dayNightMethod === "sunrise") {
      const stdM = parseHHMM(sector.std);
      const depMs = Date.UTC(sector.date.getFullYear(), sector.date.getMonth(), sector.date.getDate()) + stdM * 60000;
      const isDay = isPointDay(sector.departure, depMs);
      if (isDay !== null) return isDay;
    }
    return sector.isDayTakeoff;
  };

  const isDayLandingDynamic = (sector) => {
    if (settings.dayNightMethod === "sunrise") {
      // Use arrival airport coords for landing classification; fall back to departure if arrival unknown
      const landingIcao = (sector.arrival && getCoords(sector.arrival)) ? sector.arrival : sector.departure;
      let stdM = parseHHMM(sector.std), staM = parseHHMM(sector.sta);
      if (staM <= stdM) staM += 1440;
      const arrMs = Date.UTC(sector.date.getFullYear(), sector.date.getMonth(), sector.date.getDate()) + staM * 60000;
      const isDay = isPointDay(landingIcao, arrMs);
      if (isDay !== null) return isDay;
    }
    return sector.isDayLanding;
  };

  // Build recency data for all aircraft types
  const getRecencyExpiry = (arr, need) => {
    if (arr.length < need) return null;
    const exp = new Date(arr[arr.length - need].date);
    exp.setDate(exp.getDate() + 90);
    return exp;
  };

  const allRecencyByType = {};
  aircraftTypes.forEach(type => {
    const allPfForType = allSectors
      .filter(s => s.type === type && s.pilotFlying && s.date <= today)
      .sort((a, b) => a.date - b.date);

    const pf90 = allPfForType.filter(s => s.date > cutoff90);

    // CAD 6 9.4.1: 3 takeoffs and 3 landings, day and night combined, plus 1 night landing.
    // Every pilot is asked for the night landing because the app does not know their instrument rating.
    allRecencyByType[type] = {
      count:         pf90.length, // each pilot flying sector is 1 takeoff and 1 landing
      dayTakeoffs:   pf90.filter(s =>  isDayTakeoffDynamic(s)).length,
      dayLandings:   pf90.filter(s =>  isDayLandingDynamic(s)).length,
      nightLandings: pf90.filter(s => !isDayLandingDynamic(s)).length,
      expiry:         getRecencyExpiry(allPfForType, 3),
      nightLdgExpiry: getRecencyExpiry(allPfForType.filter(s => !isDayLandingDynamic(s)), 1),
    };
  });


  const fmtRecencyDate = (d) =>
    d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase() : null;

  // ── Autoland Recency computation ──────────────────────────────────────────
  const AUTOLAND_WINDOW_DAYS = 180;
  let lastAutolandDate = null;
  const autolandEntries = [];
  Object.entries(data).forEach(([key, rows]) => {
    if (!Array.isArray(rows)) return;
    const parts = key.split("-");
    const monthIdx = parseInt(parts[0]);
    const year = parseInt(parts[1]);
    if (isNaN(monthIdx) || isNaN(year)) return;
    rows.forEach(row => {
      if (row.autoland && row.date) {
        const [dd] = row.date.split('/');
        const day = parseInt(dd);
        if (!day || day < 1 || day > 31) return;
        const d = new Date(year, monthIdx, day);
        d.setHours(12, 0, 0, 0);
        if (d > today) return;
        autolandEntries.push({ d, airport: (row.arrival || "").trim().toUpperCase() });
        if (!lastAutolandDate || d > lastAutolandDate) {
          lastAutolandDate = d;
        }
      }
    });
  });

  // Autolands within last 6 months, newest first
  const cutoff6m = new Date(today);
  cutoff6m.setDate(today.getDate() - AUTOLAND_WINDOW_DAYS);
  cutoff6m.setHours(0, 0, 0, 0);
  const autolandsIn6m = autolandEntries.filter(e => e.d > cutoff6m).sort((a, b) => b.d - a.d);
  const autoland6m = autolandsIn6m.length;

  const daysSinceAutoland = lastAutolandDate
    ? Math.floor((today - lastAutolandDate) / (1000 * 60 * 60 * 24))
    : null;

  // The 6-month window runs out AUTOLAND_WINDOW_DAYS after the last autoland
  const autolandDaysLeft = lastAutolandDate ? AUTOLAND_WINDOW_DAYS - daysSinceAutoland : null;
  const autolandExpiry = lastAutolandDate ? new Date(lastAutolandDate) : null;
  if (autolandExpiry) autolandExpiry.setDate(autolandExpiry.getDate() + AUTOLAND_WINDOW_DAYS);
  const autolandCells = lastAutolandDate ? [
    { label: "LAST AUTOLAND", value: daysSinceAutoland, unit: "DAYS AGO", color: "var(--cb-accent)" },
    { label: "LOGGED · 6 MONTHS", value: autoland6m, unit: "AUTOLANDS", color: "var(--cb-accent)" },
    autolandDaysLeft >= 0
      ? { label: `EXPIRES · ${fmtRecencyDate(autolandExpiry)}`, value: autolandDaysLeft, unit: "DAYS LEFT", color: autolandDaysLeft <= 30 ? "var(--cb-warn)" : "var(--cb-accent)" }
      : { label: `EXPIRED · ${fmtRecencyDate(autolandExpiry)}`, value: "EXPIRED", unit: `${-autolandDaysLeft} DAYS AGO`, color: "var(--cb-danger)", small: true },
  ] : [];

  // ── Render helper: FTL/Duty limit card ────────────────────────────────────
  const renderLimitCard = (l) => {
    const pct    = Math.min(l.rawPct, 100);
    // partial history never reads as a clear green
    const status = l.incomplete && l.status === "green" ? "yellow" : l.status;
    const c      = guest ? "var(--cb-ink-dim)" : FTL_COLOR[status];
    const remaining = l.max - l.used;
    const remStr = remaining >= 0
      ? `${toHHMM(remaining) || "00:00"} REMAINING`
      : `${toHHMM(-remaining)} OVER LIMIT`;

    return (
      <div key={l.key} className="elb-card" style={{
        background: "var(--elb-bg2, #0d1520)",
        border: `1px solid var(--elb-border2, #0f1e2d)`,
        borderLeft: `3px solid ${guest ? "var(--cb-line-2)" : c}`,
        borderRadius: 4,
        padding: 12,
        minWidth: 220,
        flex: "1 1 220px",
      }}>
        {/* Header row */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 10 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.08em", color: "var(--elb-txt-muted, #4a6a8a)", lineHeight: 1.4 }}>{l.label}</div>
          {!guest && l.incomplete ? <span style={{ flexShrink: 0, padding: "1px 6px", fontFamily: "var(--cb-font-mono)", fontSize: 10, letterSpacing: "0.1em", border: "1px solid var(--cb-warn)", borderRadius: 4, color: "var(--cb-warn)" }}>INCOMPLETE</span> : !guest && <div style={{
            width: 7, height: 7, borderRadius: "50%", marginTop: 2, flexShrink: 0,
            background: c,
            boxShadow: `0 0 6px ${c}`,
            animation: status !== "green" ? `blink ${status === "red" ? "0.8" : "1.5"}s ease infinite` : "none",
          }} />}
        </div>
        {/* Numbers */}
        <div style={{ display: "flex", alignItems: "baseline", gap: 4, marginBottom: 8 }}>
          <div style={{ fontSize: 24, fontWeight: 700, lineHeight: 1, color: c, fontFamily: "var(--cb-font-mono)" }}>
            {toHHMM(l.used) || "00:00"}
          </div>
          {!guest && <>
            <div style={{ fontSize: 15, color: "var(--elb-txt-muted, #4a6a8a)" }}>&nbsp;/&nbsp;</div>
            <div style={{ fontSize: 15, color: "var(--elb-txt-muted, #4a6a8a)" }}>{toHHMM(l.max)}</div>
          </>}
          <div style={{ fontSize: "var(--elb-desc-sz)", color: "var(--elb-txt-muted, #4a6a8a)", marginLeft: 2 }}>HR</div>
        </div>
        {/* Progress bar */}
        {!guest && <div style={{ background: "var(--elb-bg3, #0a1018)", borderRadius: 2, height: 4, marginBottom: 8, overflow: "hidden", border: "1px solid var(--elb-border2, #0f1e2d)" }}>
          <div style={{ height: "100%", borderRadius: 2, background: c, width: `${pct.toFixed(1)}%`, transition: "width 0.4s ease" }} />
        </div>}
        {/* Footer */}
        <div style={{ display: "flex", justifyContent: guest ? "flex-end" : "space-between", alignItems: "center" }}>
          {!guest && <div style={{ fontSize: 11, letterSpacing: "0.04em", color: c }}>{remStr}</div>}
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {!guest && <div style={{ fontSize: "var(--elb-hint-sz)", color: "var(--elb-txt-muted, #4a6a8a)" }}>{l.rawPct.toFixed(1)}% USED</div>}
            <button
              onClick={() => setActivePopup(l.popupId)}
              title="View regulatory reference"
              style={{
                width: 16, height: 16, borderRadius: "50%",
                background: "transparent",
                border: "1px solid var(--cb-line-2)",
                color: "var(--cb-ink-dim)",
                fontFamily: "Georgia,serif",
                fontStyle: "italic", fontWeight: 700,
                fontSize: 12,
                cursor: "pointer",
                display: "flex", alignItems: "center", justifyContent: "center",
                padding: 0, lineHeight: 1,
                transition: "border-color 0.15s, color 0.15s",
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--cb-accent)"; e.currentTarget.style.color = "var(--cb-accent)"; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--cb-line-2)"; e.currentTarget.style.color = "var(--cb-line-2)"; }}
            >i</button>
          </div>
        </div>
      </div>
    );
  };

  // ── Section header helper ──────────────────────────────────────────────────
  const SectionHeader = ({ title, popupId }) => (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10, marginTop: 20 }}>
      <div style={{ fontSize: "var(--elb-th-sz)", letterSpacing: "0.18em", color: "var(--elb-acc, #4fc3f7)", minWidth: 0, textAlign: "left" }}>
        {title}
      </div>
      <div style={{ flex: 1, height: 1, background: "var(--elb-border2, #1a3050)" }} />
      {popupId && (
        <button
          onClick={() => setActivePopup(popupId)}
          title="View regulatory reference"
          style={{
            width: 16, height: 16, borderRadius: "50%",
            background: "transparent", border: "1px solid var(--elb-border, #1e3a55)",
            color: "var(--elb-txt-muted, #2d5070)", fontFamily: "Georgia,serif",
            fontStyle: "italic", fontWeight: 700, fontSize: 12,
            cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
            padding: 0, lineHeight: 1, flexShrink: 0,
          }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = "var(--elb-acc, #4fc3f7)"; e.currentTarget.style.color = "var(--elb-acc, #4fc3f7)"; }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = "var(--elb-border, #1e3a55)"; e.currentTarget.style.color = "var(--elb-txt-muted, #2d5070)"; }}
        >i</button>
      )}
    </div>
  );

  return (
    <div>
      <div className="elb-subtabs" role="tablist" aria-label="Compliance views">
        {SUB_TABS.map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            className="elb-subtab"
            aria-selected={subTab === t.id}
            onClick={() => setSubTab(t.id)}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      <PageSwitch pageKey={subTab} order={SUB_ORDER} pageStyle={settings.pageStyle}>
      {subTab === "flight" && (<>
      {/* ── STATUS BANNER ── */}
      {anyIncomplete && (
        <div role="status" className="elb-fade" style={{ borderRadius: 4, padding: "10px 16px", marginBottom: 14, textAlign: "left", background: FTL_BG.yellow, border: `1px solid ${FTL_BORDER.yellow}`, borderLeft: `3px solid ${FTL_COLOR.yellow}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: 700, letterSpacing: "0.1em", color: FTL_COLOR.yellow }}>NOT ENOUGH FLIGHT HISTORY</div>
            <button type="button" className="elb-dlgbtn" aria-expanded={!historyHidden} onClick={() => onHistoryWarning(!historyHidden)}
              style={{ flexShrink: 0, minWidth: 72, padding: "6px 14px", cursor: "pointer", fontFamily: "var(--cb-font-mono)", fontSize: 11, letterSpacing: "0.1em", color: "var(--cb-ink)", background: "var(--cb-surface-2)", border: "1px solid var(--cb-line-2)", borderRadius: 4, boxShadow: "var(--elb-key)" }}>
              {historyHidden ? "SHOW" : "HIDE"}
            </button>
          </div>
          <div aria-hidden={historyHidden} style={{ display: "grid", gridTemplateRows: historyHidden ? "0fr" : "1fr", opacity: historyHidden ? 0 : 1, transition: "grid-template-rows var(--elb-dur, 260ms) var(--cb-ease), opacity var(--elb-dur, 260ms) var(--cb-ease)" }}>
            <div style={{ overflow: "hidden", minHeight: 0 }}>
              <div style={{ fontSize: "var(--elb-desc-sz)", color: "var(--elb-txt-muted, #4a6a8a)", marginTop: 4, lineHeight: 1.5 }}>Your logbook doesn't go back far enough, so some totals may be lower than your real hours. Add older flights, or wait and it clears by itself.</div>
            </div>
          </div>
        </div>
      )}
      {guest ? <div className="elb-paidnote"><span>See limits, time remaining and warnings with the paid plan.</span><PaidChip /></div> : anyIncomplete && bannerCls === "green" ? null : <div style={{
        borderRadius: 4,
        padding: "12px 16px",
        marginBottom: 14,
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "flex-start",
        gap: 12,
        flexWrap: "wrap",
        background: FTL_BG[bannerCls],
        border: `1px solid ${FTL_BORDER[bannerCls]}`,
        borderLeft: `3px solid ${FTL_COLOR[bannerCls]}`,
      }}>
        <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.1em", color: FTL_COLOR[bannerCls], textAlign: "left" }}>
            {bannerInfo.label}
          </div>
          <div style={{ fontSize: "var(--elb-desc-sz)", color: "var(--elb-txt-muted, #4a6a8a)", marginTop: 3, letterSpacing: "0.04em", lineHeight: 1.5, textAlign: "justify" }}>
            {bannerInfo.text}
          </div>
          <div style={{ marginTop: 6, fontSize: "var(--elb-hint-sz)", color: "var(--elb-txt-muted, #4a6a8a)", letterSpacing: "0.1em", textAlign: "left" }}>
            AS OF {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase()}
          </div>
        </div>
      </div>}

      {/* ── FLIGHT TIME LIMITS — Para 2.18 ── */}
      <SectionHeader title="FLIGHT TIME LIMITS · CAD 1901 PARA 2.18" />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
        {ftlLimits.map(l => renderLimitCard({ ...l, rawPct: l.max ? (l.used / l.max) * 100 : 0, status: ftlCls(l.max ? (l.used / l.max) * 100 : 0) }))}
      </div>

      {/* ── CUMULATIVE DUTY — Para 2.19.1 ── */}
      <SectionHeader title="CUMULATIVE DUTY HOURS · CAD 1901 PARA 2.19.1" />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
        {dutyLimits.map(l => renderLimitCard({ ...l, rawPct: l.max ? (l.used / l.max) * 100 : 0, status: ftlCls(l.max ? (l.used / l.max) * 100 : 0) }))}
      </div>

      </>)}

      {subTab === "recency" && (<>
      {guest && <div className="elb-paidnote"><span>See currency status and expiry dates with the paid plan.</span><PaidChip /></div>}
      {/* ── TAKEOFF & LANDING RECENCY ── */}
      <SectionHeader title="TAKEOFF & LANDING RECENCY · 3 WITHIN 90 DAYS" popupId="rec-tol" />

      {/* Explanation note */}
      <div style={{
        fontSize: "var(--elb-hint-sz)", color: "var(--cb-ink-dim)", lineHeight: 1.7, letterSpacing: "0.03em",
        marginBottom: 16, borderLeft: "2px solid var(--cb-line-2)", paddingLeft: 8, textAlign: "justify",
      }}>
        Each sector marked <span style={{ color: "var(--cb-accent)" }}>PILOT FLYING</span> counts as 1 takeoff and 1 landing.
      </div>

      {/* Recency grid for all aircraft types */}
      {aircraftTypes.length === 0 ? (
        <div style={{
          background: "var(--elb-bg2, #0d1520)", border: "1px solid var(--cb-line, rgba(255,255,255,0.07))", borderRadius: 4,
          padding: 24, textAlign: "center", color: "var(--elb-txt-muted, #4a6a8a)",
          fontSize: 11, letterSpacing: "0.12em",
        }}>
          NO AIRCRAFT TYPES IN LOGBOOK
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
          {aircraftTypes.map(type => {
            const recency = allRecencyByType[type];
            const anyRed = recency.count < 3 || recency.nightLandings < 1;
            const borderCol = guest ? "var(--cb-line-2)" : anyRed ? "var(--cb-danger)" : "var(--cb-ok)";
            const dotCol = anyRed ? "var(--cb-danger)" : "var(--cb-ok)";

            const split = (day) => `${day} DAY · ${recency.count - day} NIGHT`;
            const recencyCards = [
              { label: "TAKEOFFS",         count: recency.count,         need: 3, dayNight: split(recency.dayTakeoffs), expiry: recency.expiry },
              { label: "LANDINGS",         count: recency.count,         need: 3, dayNight: split(recency.dayLandings), expiry: recency.expiry },
              { label: "☾ NIGHT LANDINGS", count: recency.nightLandings, need: 1, expiry: recency.nightLdgExpiry, wide: true },
            ];

            return (
              <div key={type} className="elb-card" style={{
                background: "var(--elb-bg2, #0d1520)", border: "1px solid var(--cb-line, rgba(255,255,255,0.07))",
                borderLeft: `3px solid ${borderCol}`, borderRadius: 4, padding: 16,
              }}>
                {/* Type badge + status dot */}
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 14 }}>
                  <div style={{ textAlign: "left" }}>
                    <div style={{
                      display: "inline-block", fontSize: "var(--elb-hint-sz)", letterSpacing: "0.12em",
                      padding: "2px 8px", borderRadius: 2, marginBottom: 6, fontWeight: 700,
                      background: "color-mix(in srgb, var(--cb-accent) 12%, transparent)", border: "1px solid color-mix(in srgb, var(--cb-accent) 30%, transparent)", color: "var(--cb-accent)",
                    }}>{type}</div>
                    <div style={{ fontSize: "var(--elb-desc-sz)", color: "var(--elb-txt-muted, #4a6a8a)", letterSpacing: "0.08em" }}>
                      LAST 90 DAYS
                    </div>
                  </div>
                  {!guest && <div style={{
                    width: 7, height: 7, borderRadius: "50%", marginTop: 4, flexShrink: 0,
                    background: dotCol, boxShadow: `0 0 6px ${dotCol}`,
                    animation: anyRed ? "blink 0.8s ease infinite" : "none",
                  }} />}
                </div>

                {/* Live recency counters */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
                  {recencyCards.map(({ label, count, need, dayNight, expiry, wide }) => {
                    const ok = count >= need;
                    const c  = guest ? "var(--cb-ink-dim)" : ok ? "var(--cb-ok)" : "var(--cb-danger)";
                    const expiryStr = fmtRecencyDate(expiry);
                    const daysLeft = expiry
                      ? Math.ceil((expiry - new Date()) / (1000 * 60 * 60 * 24))
                      : null;
                    return (
                      <div key={label} style={{
                        textAlign: "center", background: "var(--elb-bg3, #080b10)",
                        border: `1px solid ${guest ? "var(--cb-line)" : `color-mix(in srgb, ${c} 20%, transparent)`}`,
                        borderTop: `2px solid ${guest ? "var(--cb-line-2)" : c}`,
                        borderRadius: 4, padding: "10px 6px",
                        gridColumn: wide ? "1 / -1" : undefined,
                      }}>
                        <div style={{ fontSize: "var(--elb-hint-sz)", color: "var(--elb-txt-muted, #4a6a8a)", letterSpacing: "0.1em", marginBottom: 4 }}>{label}</div>
                        <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1, color: c, fontFamily: "var(--cb-font-mono)" }}>
                          {count}
                        </div>
                        {dayNight && <div style={{ fontSize: "var(--elb-hint-sz)", color: "var(--cb-ink-dim)", marginTop: 3 }}>{dayNight}</div>}
                        {!guest && <>
                        <div style={{ fontSize: "var(--elb-hint-sz)", color: "var(--cb-ink-dim)", marginTop: 3 }}>REQ: {need} IN 90 DAYS</div>
                        <div style={{ fontSize: "var(--elb-hint-sz)", fontWeight: 700, letterSpacing: "0.08em", color: c, marginTop: 5 }}>
                          {ok ? "CURRENT" : "NOT CURRENT"}
                        </div>
                        {ok && expiryStr && (
                          <div style={{ fontSize: "var(--elb-hint-sz)", color: daysLeft !== null && daysLeft <= 14 ? "var(--cb-warn)" : "var(--cb-ink-dim)", marginTop: 3 }}>
                            EXP: {expiryStr}
                            {daysLeft !== null && daysLeft <= 14 && (
                              <span style={{ color: "var(--cb-warn)" }}> ({daysLeft}d)</span>
                            )}
                          </div>
                        )}
                        {!ok && (count > 0 || need === 1) && (
                          <div style={{ fontSize: "var(--elb-hint-sz)", color: "var(--cb-danger)", marginTop: 3 }}>
                            NEED {need - count} MORE
                          </div>
                        )}
                        {!ok && count === 0 && need > 1 && (
                          <div style={{ fontSize: "var(--elb-hint-sz)", color: "var(--cb-ink-dim)", marginTop: 3 }}>
                            NO DATA
                          </div>
                        )}
                        </>}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── LVO / AUTOLAND CURRENCY — reference only, tied to PPC/LVO checks (CAGM 6008(III) para 4.6) ── */}
      <SectionHeader title="LVO / AUTOLAND CURRENCY · CAGM 6008(III)" popupId="rec-autoland" />
      <div className="elb-card" style={{
        background: "var(--elb-bg2, #0d1520)", border: "1px solid var(--cb-line, rgba(255,255,255,0.07))",
        borderLeft: `3px solid ${guest ? "var(--cb-line-2)" : "#a855f7"}`, borderRadius: 4, padding: 16, /* brand-ok: the autoland card is always purple */
      }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 12 }}>
          <div style={{ textAlign: "left" }}>
            <div style={{
              display: "inline-block", fontSize: "var(--elb-hint-sz)", letterSpacing: "0.12em",
              padding: "2px 8px", borderRadius: 2, marginBottom: 6, fontWeight: 700,
              background: "rgba(168,85,247,0.12)", border: "1px solid rgba(168,85,247,0.3)", color: "#c084fc",
            }}>AUTOLAND LOG</div>
            <div style={{ fontSize: "var(--elb-desc-sz)", color: "var(--elb-txt-muted, #4a6a8a)", letterSpacing: "0.08em" }}>
              ALL AIRCRAFT TYPES · LAST 6 MONTHS · FOR REFERENCE
            </div>
          </div>
        </div>
        {lastAutolandDate ? (
          <>
            {!guest && <div className="elb-autoland-stats">
              {autolandCells.map(c => (
                <div key={c.label} style={{
                  background: "var(--elb-bg3, #080b10)", border: "1px solid var(--cb-line, rgba(255,255,255,0.07))",
                  borderRadius: 4, padding: "12px 10px", textAlign: "center", display: "grid", gap: 6, alignContent: "start",
                }}>
                  <div style={{ fontSize: "var(--elb-hint-sz)", color: "var(--elb-txt-muted, #4a6a8a)", letterSpacing: "0.1em", display: "grid", alignItems: "center", minHeight: "2.6em" }}>{c.label}</div>
                  <div style={{ fontSize: c.small ? 24 : 30, fontWeight: 700, lineHeight: 1, color: c.color, fontFamily: "var(--cb-font-mono)", padding: c.small ? "3px 0" : 0 }}>{c.value}</div>
                  <div style={{ fontSize: "var(--elb-hint-sz)", color: "var(--elb-txt-muted, #4a6a8a)", letterSpacing: "0.08em" }}>{c.unit}</div>
                </div>
              ))}
            </div>}
            <div className={guest ? "elb-off" : undefined} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, borderTop: "1px solid var(--cb-line, rgba(255,255,255,0.07))", marginTop: 12, paddingTop: 12 }}>
              {autolandsIn6m.length ? (
                <>
                  <span style={{ fontSize: "var(--elb-hint-sz)", color: "var(--elb-txt-muted, #4a6a8a)", letterSpacing: "0.12em", marginRight: 4 }}>LOGGED</span>
                  {autolandsIn6m.map((e, i) => (
                    <span key={i} style={{
                      display: "inline-flex", gap: 8, alignItems: "baseline", padding: "4px 9px", borderRadius: 2,
                      border: "1px solid color-mix(in srgb, var(--cb-accent) 28%, transparent)", background: "color-mix(in srgb, var(--cb-accent) 6%, transparent)",
                      fontSize: "var(--elb-desc-sz)", color: "var(--cb-accent)",
                    }}>
                      {fmtRecencyDate(e.d)}
                      {e.airport && <b style={{ color: "var(--cb-accent)", letterSpacing: "0.06em" }}>{e.airport}</b>}
                    </span>
                  ))}
                </>
              ) : (
                <span style={{ fontSize: "var(--elb-desc-sz)", color: "var(--elb-txt-muted, #4a6a8a)", letterSpacing: "0.06em" }}>NO AUTOLANDS IN THE LAST 6 MONTHS</span>
              )}
            </div>
          </>
        ) : (
          <div className={guest ? "elb-off" : undefined} style={{
            background: "color-mix(in srgb, var(--cb-warn) 6%, transparent)", border: "1px solid color-mix(in srgb, var(--cb-warn) 20%, transparent)",
            borderLeft: "3px solid color-mix(in srgb, var(--cb-warn) 50%, transparent)", borderRadius: "0 4px 4px 0",
            padding: "12px 16px",
          }}>
            <div style={{ fontSize: "var(--elb-desc-sz)", color: "var(--cb-warn)", fontWeight: 700, letterSpacing: "0.1em", marginBottom: 6 }}>
              NO AUTOLANDS LOGGED
            </div>
            <div style={{ fontSize: "var(--elb-desc-sz)", color: "var(--elb-txt-muted, #4a6a8a)", lineHeight: 1.8, letterSpacing: "0.03em" }}>
              Tick <span style={{ color: "var(--cb-accent)" }}>AUTOLAND</span> in the remarks window when you log an autoland.
            </div>
          </div>
        )}
      </div>

      </>)}
      </PageSwitch>

      {/* ── DISCLAIMER ── */}
      <div style={{
        background: "color-mix(in srgb, var(--cb-accent) 4%, transparent)", border: "1px solid color-mix(in srgb, var(--cb-accent) 10%, transparent)",
        borderRadius: 4, padding: "10px 14px", marginTop: 20,
        fontSize: "var(--elb-hint-sz)", color: "var(--elb-txt-muted, #4a6a8a)", letterSpacing: "0.04em", lineHeight: 1.7,
        textAlign: "justify",
      }}>
        For reference only. These figures come from your logbook entries alone.
        You remain responsible for complying with <span style={{ color: "var(--cb-accent)" }}>CAD 1901</span>,{" "}
        <span style={{ color: "var(--cb-accent)" }}>CAD 6 Part 1</span> and{" "}
        <span style={{ color: "var(--cb-accent)" }}>MCAR 2016 Regulations 69 &amp; 74</span>.
      </div>

    </div>
  );
}
