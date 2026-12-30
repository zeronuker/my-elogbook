import { useState, useMemo, useRef } from "react";
import { MONTHS, YEARS, calcFlightTimes, parseHHMM, toHHMM, makeMonthRows } from "./logbookCalculations";
import { thStyle, thSubStyle, tdStyle } from "./logbookConstants";
import { useTransitionAnim } from "./useTransitionAnim";
import { useExitAnim } from "./useExitAnim";
import DatePicker from "@brand/DatePicker";
import Select from "@brand/Select";
import YearInReview from "./YearInReview";
import { AnnualIcon, GrandTotalIcon } from "./SubTabIcons";
import { LockTag, LockedLabel, usePaidPlan } from "./PaidPlan";

// Transition order: Annual Overview years in sequence, then Grand Total.
const SUB_ORDER = [...YEARS.map(y => `annual-${y}`), "grand"];

const PERIODS = [
  { value: "asof", label: "AS OF TODAY" },
  { value: "month", label: "CURRENT MONTH" },
  { value: "12m", label: "LAST 12 MONTHS" },
  { value: "custom", label: "CUSTOM" },
];
// "yyyy-mm-dd" on this device's clock. toISOString() is UTC, which in Malaysia is still yesterday until 8am.
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayText = s => { const [y, m, d] = s.split("-").map(Number); return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`; };

export default function FlightSummaryTab({ data, settings, selectedMonth, selectedYear, setSelectedMonth, setSelectedYear, setActiveTab, subTab, setSubTab, paxOf, guest, uid }) {
  const openPaid = usePaidPlan(); // a guest sees this year and "as of today"; the rest opens the window
  const [periodPreset, setPeriodPreset] = useState("asof"); // "12m" | "month" | "asof" | "custom"
  const [periodCustomFrom, setPeriodCustomFrom] = useState(() => {
    const d = new Date(); d.setDate(1);
    return ymd(d);
  });
  const [periodCustomTo, setPeriodCustomTo] = useState(() => ymd(new Date()));
  const [periodIncludeCF, setPeriodIncludeCF] = useState(true);
  const [periodWarning, setPeriodWarning] = useState("");
  // Animate sub-tab switches and Annual Overview year changes — not first entry, which the parent already animates.
  const animKey = subTab === "annual" ? `annual-${selectedYear}` : "grand";
  const subAnim = useTransitionAnim(animKey, SUB_ORDER, settings.animStyle);
  const prevAnimKey = useRef(animKey);
  const hasChanged = useRef(false);
  if (prevAnimKey.current !== animKey) { prevAnimKey.current = animKey; hasChanged.current = true; }

  const GT_KEYS = ["dayP1", "dayP1US", "dayP2", "nightP1", "nightP1US", "nightP2"];

  const todayStr = ymd(new Date());
  const earliestLogDateStr = useMemo(() => {
    let earliest = null;
    Object.entries(data).forEach(([key, rows]) => {
      const [monthStr, yearStr] = key.split("-");
      const monthIdx = parseInt(monthStr), year = parseInt(yearStr);
      if (isNaN(monthIdx) || isNaN(year) || !Array.isArray(rows)) return;
      rows.forEach(row => {
        const day = parseInt(row.date?.split('/')[0]);
        if (!day || !row.type) return;
        const d = new Date(year, monthIdx, day);
        if (!earliest || d < earliest) earliest = d;
      });
    });
    return earliest ? ymd(earliest) : todayStr;
  }, [data, todayStr]);

  // Resolves the active preset (or custom inputs) into a clamped { from, to } range.
  const periodRange = useMemo(() => {
    let from, to;
    if (periodPreset === "12m") {
      const d = new Date(); d.setMonth(d.getMonth() - 12);
      from = ymd(d);
      to = todayStr;
    } else if (periodPreset === "month") {
      const now = new Date();
      from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
      to = todayStr;
    } else if (periodPreset === "asof") {
      from = earliestLogDateStr;
      to = todayStr;
    } else {
      from = periodCustomFrom;
      to = periodCustomTo;
    }
    if (from < earliestLogDateStr) from = earliestLogDateStr;
    if (to > todayStr) to = todayStr;
    if (from > to) from = to;
    return { from, to };
  }, [periodPreset, periodCustomFrom, periodCustomTo, earliestLogDateStr, todayStr]);

  const handlePeriodFromChange = (val) => {
    if (val < earliestLogDateStr || val > todayStr) {
      setPeriodWarning(`No entries before ${earliestLogDateStr} or after today.`);
      val = val < earliestLogDateStr ? earliestLogDateStr : todayStr;
    } else {
      setPeriodWarning("");
    }
    setPeriodCustomFrom(val);
  };
  const handlePeriodToChange = (val) => {
    if (val < earliestLogDateStr || val > todayStr) {
      setPeriodWarning(`No entries before ${earliestLogDateStr} or after today.`);
      val = val < earliestLogDateStr ? earliestLogDateStr : todayStr;
    } else {
      setPeriodWarning("");
    }
    setPeriodCustomTo(val);
  };

  const { periodTotals, periodSum } = useMemo(() => {
    const fromDate = new Date(periodRange.from + "T00:00:00");
    const toDate = new Date(periodRange.to + "T23:59:59");
    const byType = {};
    if (periodIncludeCF) {
      (settings.carryForward || []).forEach(cf => {
        const t = (cf.type || "").trim().toUpperCase();
        if (!t) return;
        if (!byType[t]) byType[t] = { dayP1:0, dayP1US:0, dayP2:0, nightP1:0, nightP1US:0, nightP2:0 };
        GT_KEYS.forEach(k => { byType[t][k] += parseHHMM(cf[k] || ""); });
      });
    }
    Object.entries(data).forEach(([key, rows]) => {
      const [monthStr, yearStr] = key.split("-");
      const monthIdx = parseInt(monthStr), year = parseInt(yearStr);
      if (isNaN(monthIdx) || isNaN(year) || !Array.isArray(rows)) return;
      rows.forEach(row => {
        const day = parseInt(row.date?.split('/')[0]);
        if (!day || !row.type) return;
        const d = new Date(year, monthIdx, day);
        if (d < fromDate || d > toDate) return;
        const t = (row.type || "").trim().toUpperCase();
        if (!t) return;
        if (!byType[t]) byType[t] = { dayP1:0, dayP1US:0, dayP2:0, nightP1:0, nightP1US:0, nightP2:0 };
        const ft = calcFlightTimes(row, settings.dayNightMethod, year, monthIdx);
        GT_KEYS.forEach(k => { byType[t][k] += parseHHMM(ft[k] || ""); });
      });
    });
    const totals = Object.entries(byType)
      .map(([type, t]) => ({ type, ...t }))
      .sort((a, b) => a.type.localeCompare(b.type));
    const sum = GT_KEYS.reduce((acc, k) => {
      acc[k] = totals.reduce((s, r) => s + r[k], 0);
      return acc;
    }, {});
    return { periodTotals: totals, periodSum: sum };
  }, [data, periodRange.from, periodRange.to, periodIncludeCF, settings.carryForward, settings.dayNightMethod]);

  // the dates under the period dropdown: they fade out for Custom, which shows its own two dates
  const rangeLine = useExitAnim(periodPreset !== "custom", `${dayText(periodRange.from)} to ${dayText(periodRange.to)}`);

  const summaryByMonth = useMemo(() =>
    MONTHS.map((_, i) => {
      const mRows = data[`${i}-${selectedYear}`] || makeMonthRows(i, selectedYear);
      const filled = mRows.filter(r => r.date || r.type).length;
      const mins = mRows.reduce((acc, r) => {
        const ft = calcFlightTimes(r, settings.dayNightMethod, selectedYear, i);
        acc.dayP1     += parseHHMM(ft.dayP1);
        acc.dayP1US   += parseHHMM(ft.dayP1US);
        acc.dayP2     += parseHHMM(ft.dayP2);
        acc.nightP1   += parseHHMM(ft.nightP1);
        acc.nightP1US += parseHHMM(ft.nightP1US);
        acc.nightP2   += parseHHMM(ft.nightP2);
        return acc;
      }, { dayP1: 0, dayP1US: 0, dayP2: 0, nightP1: 0, nightP1US: 0, nightP2: 0 });
      return {
        filled,
        dp1:  toHHMM(mins.dayP1)     || "00:00",
        dp1u: toHHMM(mins.dayP1US)   || "00:00",
        dp2:  toHHMM(mins.dayP2)     || "00:00",
        np1:  toHHMM(mins.nightP1)   || "00:00",
        np1u: toHHMM(mins.nightP1US) || "00:00",
        np2:  toHHMM(mins.nightP2)   || "00:00",
        tot:  toHHMM(mins.dayP1 + mins.dayP1US + mins.dayP2 + mins.nightP1 + mins.nightP1US + mins.nightP2) || "00:00",
      };
    }),
  [data, selectedYear, settings.dayNightMethod]);

  const SUB_TABS = [
    { id: "annual", label: "ANNUAL OVERVIEW", icon: <AnnualIcon /> },
    { id: "grand",  label: "GRAND TOTAL",     icon: <GrandTotalIcon /> },
  ];

  return (
    <div>
      <div className="elb-subtabs" role="tablist" aria-label="Flight Summary views">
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

      <div className={hasChanged.current ? subAnim.className : ""} style={subAnim.style}>
      {subTab === "annual" && (
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
          {/* The Year in Review story shows once the year is over: from 1 Jan at 00:00 on this device. The heading becomes its play button. */}
          {guest
            ? <div>
                <div className="yir-title">{selectedYear} ANNUAL OVERVIEW</div>
                <button type="button" className="elb-lockbtn" onClick={openPaid} aria-label="Play your story, paid plan">
                  <span className="yir-play elb-off"><span className="yir-title">▶ PLAY YOUR STORY</span></span>
                  <LockTag />
                </button>
              </div>
            : selectedYear < new Date().getFullYear()
            ? <YearInReview data={data} year={selectedYear} settings={settings} paxOf={paxOf} uid={uid}>{selectedYear} ANNUAL OVERVIEW</YearInReview>
            : <div className="yir-title">{selectedYear} ANNUAL OVERVIEW</div>}
        </div>
        <div className="elb-tablewrap" style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 800 }}>
            <thead>
              <tr style={{ background: "var(--elb-bg2, #0b1320)" }}>
                <th rowSpan={2} style={{ ...thStyle, width: "1%", minWidth: 80 }}>MONTH</th>
                <th rowSpan={2} style={{ ...thStyle, width: "1%", minWidth: 55 }}>SECTORS</th>
                <th colSpan={3} style={{ ...thStyle, borderBottom: "1px solid var(--cb-line-2)", textAlign: "center", color: "var(--cb-warn)", fontSize: "var(--elb-th-sz)", letterSpacing: "0.15em" }}>☀ DAY</th>
                <th colSpan={3} style={{ ...thStyle, borderBottom: "1px solid var(--cb-line-2)", textAlign: "center", color: "var(--cb-ink-dim)", fontSize: "var(--elb-th-sz)", letterSpacing: "0.15em" }}>☾ NIGHT</th>
                <th rowSpan={2} style={{ ...thStyle, width: "1%" }}>TOTAL</th>
              </tr>
              <tr style={{ background: "var(--elb-bg2, #0b1320)" }}>
                <th style={{ ...thSubStyle, width: "1%", color: "var(--cb-ok)" }}>P1</th>
                <th style={{ ...thSubStyle, width: "1%", color: "var(--cb-danger)" }}>P1 U/S</th>
                <th style={{ ...thSubStyle, width: "1%", color: "var(--cb-warn)" }}>P2</th>
                <th style={{ ...thSubStyle, width: "1%", color: "var(--cb-ok)" }}>P1</th>
                <th style={{ ...thSubStyle, width: "1%", color: "var(--cb-danger)" }}>P1 U/S</th>
                <th style={{ ...thSubStyle, width: "1%", color: "var(--cb-warn)" }}>P2</th>
              </tr>
            </thead>
            <tbody>
              {MONTHS.map((m, i) => {
                const { filled, dp1, dp1u, dp2, np1, np1u, np2, tot } = summaryByMonth[i];
                const isSelected = i === selectedMonth;
                return (
                  <tr
                    key={i}
                    onClick={() => { if (guest) return openPaid(); setSelectedMonth(i); setSelectedYear(selectedYear); setActiveTab("logbook"); }}
                    style={{
                      background: isSelected ? "color-mix(in srgb, var(--cb-accent) 8%, transparent)" : i % 2 === 0 ? "var(--elb-bg2, #0d1520)" : "var(--elb-bg3, #0a1018)",
                      cursor: "pointer",
                      borderLeft: isSelected ? "3px solid var(--elb-acc, #4fc3f7)" : "3px solid transparent",
                    }}
                  >
                    <td style={{ ...tdStyle, width: "1%", minWidth: 80, textAlign: "center", color: isSelected ? "var(--cb-accent)" : "var(--cb-ink-2)", fontWeight: isSelected ? 700 : 400 }}>{m.toUpperCase()}</td>
                    <td style={{ ...tdStyle, width: "1%", minWidth: 55, textAlign: "center", color: "var(--cb-ink-2)" }}>{filled || "—"}</td>
                    <td style={{ ...tdStyle, width: "1%", textAlign: "center", color: "var(--cb-ok)" }}>{dp1  === "00:00" ? "—" : dp1}</td>
                    <td style={{ ...tdStyle, width: "1%", textAlign: "center", color: "var(--cb-danger)" }}>{dp1u === "00:00" ? "—" : dp1u}</td>
                    <td style={{ ...tdStyle, width: "1%", textAlign: "center", color: "var(--cb-warn)" }}>{dp2  === "00:00" ? "—" : dp2}</td>
                    <td style={{ ...tdStyle, width: "1%", textAlign: "center", color: "var(--cb-ok)" }}>{np1  === "00:00" ? "—" : np1}</td>
                    <td style={{ ...tdStyle, width: "1%", textAlign: "center", color: "var(--cb-danger)" }}>{np1u === "00:00" ? "—" : np1u}</td>
                    <td style={{ ...tdStyle, width: "1%", textAlign: "center", color: "var(--cb-warn)" }}>{np2  === "00:00" ? "—" : np2}</td>
                    <td style={{ ...tdStyle, width: "1%", textAlign: "center", color: "var(--cb-accent)", fontWeight: 700 }}>{tot === "00:00" ? "—" : tot}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr style={{ background: "var(--elb-bginput, #0b1828)", borderTop: "2px solid var(--elb-bdr, #1e3a5f)" }}>
                <td style={{ ...tdStyle, width: "1%", minWidth: 80, textAlign: "center", color: "var(--cb-accent)", fontWeight: 700 }}>ANNUAL TOTAL</td>
                <td style={{ ...tdStyle, width: "1%", minWidth: 55, textAlign: "center", color: "var(--cb-accent)", fontWeight: 700 }}>
                  {summaryByMonth.reduce((acc, m) => acc + m.filled, 0) || "—"}
                </td>
                {[
                  { k: "dayP1",   key: "dp1"  },
                  { k: "dayP1US", key: "dp1u" },
                  { k: "dayP2",   key: "dp2"  },
                  { k: "nightP1", key: "np1"  },
                  { k: "nightP1US", key: "np1u" },
                  { k: "nightP2", key: "np2"  },
                ].map(({ k, key }) => {
                  const total = toHHMM(summaryByMonth.reduce((acc, m) => acc + parseHHMM(m[key]), 0));
                  const col = (k === "dayP1" || k === "nightP1") ? "var(--cb-ok)"
                    : (k === "dayP2" || k === "nightP2") ? "var(--cb-warn)"
                    : "var(--cb-danger)";
                  return (
                    <td key={k} style={{ ...tdStyle, width: "1%", textAlign: "center", color: col, fontWeight: 700 }}>
                      {total || "—"}
                    </td>
                  );
                })}
                <td style={{ ...tdStyle, width: "1%", textAlign: "center", color: "var(--cb-accent)", fontWeight: 700 }}>
                  {toHHMM(summaryByMonth.reduce((acc, m) => acc + parseHHMM(m.tot), 0)) || "—"}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div style={{ fontSize: 12, color: "var(--cb-ink-dim)", marginTop: 10 }}>
          {!guest && "Click any month row to jump to its logbook page."}
        </div>
      </div>

      )}

      {/* ── GRAND TOTAL HOURS IN PERIOD ── */}
      {subTab === "grand" && (
      <div>
        <div style={{ fontSize: 13, letterSpacing: "0.15em", color: "var(--cb-accent)", marginBottom: 14 }}>
          GRAND TOTAL HOURS
        </div>

        <div style={{ display: "flex", alignItems: "flex-start", flexWrap: "wrap", gap: "8px 16px", marginBottom: 10 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 6 }}>
            <Select
              value={periodPreset}
              aria-label="Period"
              onChange={v => { if (guest && v !== "asof") return openPaid(); setPeriodPreset(v); setPeriodWarning(""); }}
              options={PERIODS.map(p => (guest && p.value !== "asof" ? { value: p.value, label: <LockedLabel>{p.label}</LockedLabel> } : p))}
              style={{
                width: "max-content", background: "var(--cb-surface-2)", border: "1px solid var(--cb-line-2)", borderRadius: 4,
                color: "var(--cb-accent)", fontFamily: "var(--cb-font-mono)", fontSize: "var(--elb-hint-sz)", fontWeight: 700,
                letterSpacing: "0.1em", padding: "8px 10px",
              }}
            />
            {rangeLine.mounted && (
              <div className={"elb-fade" + (rangeLine.closing ? " elb-closing" : "")} style={{ fontSize: "var(--elb-hint-sz)", color: "var(--cb-ink-dim)", letterSpacing: "0.04em" }}>
                {rangeLine.payload}
              </div>
            )}
          </div>

          <label onClick={guest ? (e) => { e.preventDefault(); openPaid(); } : undefined}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer", minHeight: 34 }}>
            <input
              type="checkbox"
              checked={periodIncludeCF}
              onChange={e => setPeriodIncludeCF(e.target.checked)}
              style={{ "--cbchk": "var(--cb-accent)" }}
              className={guest ? "cbchk elb-off" : "cbchk"}
            />
            <span className={guest ? "elb-off elb-lockroom" : undefined} style={{ fontSize: "var(--elb-hint-sz)", letterSpacing: "0.1em", color: periodIncludeCF ? "var(--cb-accent)" : "var(--elb-txt-muted, #4a6a8a)" }}>
              ADD CARRY FORWARD HOURS
            </span>
            {guest && <LockTag />}
          </label>
        </div>

        {periodPreset === "custom" && (
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 6 }}>
            <>
              <span style={{ fontSize: 11, letterSpacing: "0.1em", color: "var(--elb-txt-muted, #4a6a8a)" }}>FROM</span>
              <DatePicker
                value={periodCustomFrom}
                min={earliestLogDateStr}
                max={todayStr}
                onChange={handlePeriodFromChange}
                size={15}
                wrapStyle={{ display: "inline-flex" }}
                style={{
                  background: "transparent", border: "none", borderBottom: "1px dashed var(--cb-accent)",
                  color: "var(--cb-accent)", fontFamily: "var(--elb-font, 'Courier New', monospace)",
                  fontSize: 13, letterSpacing: "0.1em", fontWeight: 700,
                  cursor: "pointer", padding: "0 0 2px 0", outline: "none",
                }}
              />
              <span style={{ fontSize: 11, letterSpacing: "0.1em", color: "var(--elb-txt-muted, #4a6a8a)" }}>TO</span>
              <DatePicker
                value={periodCustomTo}
                min={earliestLogDateStr}
                max={todayStr}
                onChange={handlePeriodToChange}
                size={15}
                wrapStyle={{ display: "inline-flex" }}
                style={{
                  background: "transparent", border: "none", borderBottom: "1px dashed var(--cb-accent)",
                  color: "var(--cb-accent)", fontFamily: "var(--elb-font, 'Courier New', monospace)",
                  fontSize: 13, letterSpacing: "0.1em", fontWeight: 700,
                  cursor: "pointer", padding: "0 0 2px 0", outline: "none",
                }}
              />
            </>
        </div>
        )}

        {periodWarning && (
          <div className="elb-fade" style={{ fontSize: 11, color: "var(--cb-warn)", letterSpacing: "0.04em", marginBottom: 14 }}>
            {periodWarning}
          </div>
        )}

        {periodTotals.length === 0 ? (
          <div className="elb-fade" style={{ color: "var(--cb-ink-dim)", fontSize: "var(--elb-desc-sz)", letterSpacing: "0.08em", padding: "16px 0" }}>
            No logbook entries{periodIncludeCF ? " or carry-forward hours" : ""} found in this period.
          </div>
        ) : (
          <div className="elb-tablewrap" style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 620 }}>
              <thead>
                <tr style={{ background: "var(--elb-thead, #0b1320)" }}>
                  <th rowSpan={2} style={{ ...thStyle, width: "1%", minWidth: 90 }}>AIRCRAFT TYPE</th>
                  <th colSpan={3} style={{ ...thStyle, borderBottom: "1px solid var(--elb-bdr2, #1a3050)", textAlign: "center", color: "var(--cb-warn)", fontSize: "var(--elb-th-sz)", letterSpacing: "0.15em" }}>☀ DAY</th>
                  <th colSpan={3} style={{ ...thStyle, borderBottom: "1px solid var(--elb-bdr2, #1a3050)", textAlign: "center", color: "var(--cb-ink-dim)", fontSize: "var(--elb-th-sz)", letterSpacing: "0.15em" }}>☾ NIGHT</th>
                  <th rowSpan={2} style={{ ...thStyle, width: "1%" }}>TOTAL</th>
                </tr>
                <tr style={{ background: "var(--elb-thead, #0b1320)" }}>
                  <th style={{ ...thSubStyle, width: "1%", color: "var(--cb-ok)" }}>P1</th>
                  <th style={{ ...thSubStyle, width: "1%", color: "var(--cb-danger)" }}>P1 U/S</th>
                  <th style={{ ...thSubStyle, width: "1%", color: "var(--cb-warn)" }}>P2</th>
                  <th style={{ ...thSubStyle, width: "1%", color: "var(--cb-ok)" }}>P1</th>
                  <th style={{ ...thSubStyle, width: "1%", color: "var(--cb-danger)" }}>P1 U/S</th>
                  <th style={{ ...thSubStyle, width: "1%", color: "var(--cb-warn)" }}>P2</th>
                </tr>
              </thead>
              <tbody>
                {periodTotals.map((row, i) => {
                  const rowTotal = toHHMM(GT_KEYS.reduce((s, k) => s + row[k], 0));
                  const colMap = { dayP1:"#22c55e", dayP1US:"#ef4444", dayP2:"#eab308", nightP1:"#22c55e", nightP1US:"#ef4444", nightP2:"#eab308" };
                  return (
                    <tr key={i} style={{ background: i % 2 === 0 ? "var(--elb-bg2, #0d1520)" : "var(--elb-bg3, #0a1018)" }}>
                      <td style={{ ...tdStyle, width: "1%", minWidth: 90, textAlign: "center", color: "var(--cb-ink-2)" }}>
                        {row.type}
                      </td>
                      {GT_KEYS.map(k => (
                        <td key={k} style={{ ...tdStyle, width: "1%", textAlign: "center", color: row[k] ? colMap[k] : "var(--cb-ink-dim)" }}>
                          {row[k] ? toHHMM(row[k]) : "—"}
                        </td>
                      ))}
                      <td style={{ ...tdStyle, width: "1%", textAlign: "center", color: "var(--cb-accent)", fontWeight: 700 }}>
                        {rowTotal || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr style={{ background: "var(--elb-bginput, #0b1828)", borderTop: "2px solid var(--elb-bdr, #1e3a5f)" }}>
                  <td style={{ ...tdStyle, width: "1%", minWidth: 90, textAlign: "center", color: "var(--cb-accent)", fontWeight: 700 }}>GRAND TOTAL</td>
                  {GT_KEYS.map(k => {
                    const colMap = { dayP1:"#22c55e", dayP1US:"#ef4444", dayP2:"#eab308", nightP1:"#22c55e", nightP1US:"#ef4444", nightP2:"#eab308" };
                    return (
                      <td key={k} style={{ ...tdStyle, width: "1%", textAlign: "center", color: colMap[k], fontWeight: 700 }}>
                        {periodSum[k] ? toHHMM(periodSum[k]) : "—"}
                      </td>
                    );
                  })}
                  <td style={{ ...tdStyle, width: "1%", textAlign: "center", color: "var(--cb-accent)", fontWeight: 700 }}>
                    {toHHMM(GT_KEYS.reduce((s, k) => s + periodSum[k], 0)) || "—"}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
      )}
      </div>
    </div>
  );
}
