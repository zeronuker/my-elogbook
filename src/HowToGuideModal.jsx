import { useState } from "react";
import ChamferFrame from "@brand/ChamferFrame";
import { useExitAnim } from "./useExitAnim";
import { useEscClose } from "./useEscClose";
import { useScrollLock } from "./useScrollLock";
import PageSwitch from "./PageSwitch";
import Select from "@brand/Select";

// ── Design tokens ─────────────────────────────────────────────────────────────
const A   = "var(--cb-accent)";
const MINT = "var(--cb-accent)"; // fixed brand mint for the modal shell — matches Settings modal, not the user-customizable accent
const FONT_DISPLAY = "'Tourney', system-ui, sans-serif";
const BG  = "var(--cb-surface-0)";
const BG2 = "var(--cb-surface-1)";
const BDR = "var(--cb-line-2)";
const F   = "var(--cb-font-mono)";
const TXT = "var(--cb-ink)";
const MUT = "var(--cb-ink-2)";
const DIM = "var(--cb-ink-dim)";

// ── Shared primitives ─────────────────────────────────────────────────────────

function MockField({ label, value }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ fontSize: 9, letterSpacing: "0.12em", color: DIM, marginBottom: 4, fontFamily: F }}>{label}</div>
      <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, padding: "7px 10px", fontSize: 12, color: TXT, fontFamily: F, letterSpacing: "0.04em" }}>{value}</div>
    </div>
  );
}

function MockBtn({ label, primary }) {
  return (
    <div style={{
      background: primary ? "color-mix(in srgb, var(--cb-accent) 10%, transparent)" : "transparent",
      border: `1px solid ${primary ? A : BDR}`,
      borderRadius: 4, padding: "8px 0", textAlign: "center",
      color: primary ? A : MUT,
      fontSize: 11, letterSpacing: "0.12em", fontFamily: F,
      fontWeight: primary ? 700 : 400, marginBottom: 8,
    }}>{label}</div>
  );
}

function Note({ children }) {
  return (
    <div style={{
      background: "color-mix(in srgb, var(--cb-accent) 5%, transparent)", border: `1px solid color-mix(in srgb, var(--cb-accent) 20%, transparent)`,
      borderLeft: `3px solid ${A}`, borderRadius: 4,
      padding: "10px 14px", fontSize: 12, color: "var(--cb-ink)",
      margin: "14px 0", lineHeight: 1.7, fontFamily: F,
    }}>{children}</div>
  );
}

function Tip({ children }) {
  return (
    <div style={{
      background: "rgba(59,141,255,0.05)", border: "1px solid rgba(59,141,255,0.2)",
      borderLeft: "3px solid var(--cb-accent)", borderRadius: 4,
      padding: "10px 14px", fontSize: 12, color: "var(--cb-ink)",
      margin: "14px 0", lineHeight: 1.7, fontFamily: F,
    }}>{children}</div>
  );
}

// ── Section 1 mockups ─────────────────────────────────────────────────────────

function LandingMockup() {
  return (
    <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, padding: "24px 28px", margin: "14px 0 20px", textAlign: "center" }}>
      <div style={{ width: 52, height: 52, borderRadius: 12, background: BG2, border: `1px solid ${BDR}`, margin: "0 auto 14px", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <span style={{ color: A, fontSize: 22, fontWeight: 700, fontFamily: F }}>C</span>
      </div>
      <div style={{ fontSize: 13, letterSpacing: "0.22em", color: "var(--cb-ink)", fontWeight: 700, fontFamily: "'Tourney',system-ui,sans-serif", marginBottom: 2 }}>CLAUDEBORNE</div>
      <div style={{ fontSize: 9, letterSpacing: "0.14em", color: DIM, marginBottom: 22, fontFamily: F }}>eLOGBOOK · CAAM / MCAR 2016</div>
      <div style={{ maxWidth: 240, margin: "0 auto" }}>
        <div style={{ opacity: 0.4 }}><MockBtn label="SIGN UP" /></div>
        <MockBtn label="LOG IN" />
        <MockBtn label="TRY WITHOUT ACCOUNT" />
        <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "10px 0" }}>
          <div style={{ flex: 1, height: 1, background: BDR }} />
          <span style={{ fontSize: 9, color: DIM, letterSpacing: "0.08em", fontFamily: F }}>OR</span>
          <div style={{ flex: 1, height: 1, background: BDR }} />
        </div>
        <MockBtn label="G  CONTINUE WITH GOOGLE" />
      </div>
    </div>
  );
}

function PilotProfileMockup() {
  return (
    <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, padding: "20px 24px", margin: "14px auto 20px", maxWidth: 360 }}>
      <div style={{ fontSize: 10, letterSpacing: "0.16em", color: A, fontWeight: 700, marginBottom: 16, fontFamily: F }}>PILOT PROFILE</div>
      <MockField label="FULL NAME" value="CAPT. AMIR RASHID" />
      <MockField label="LICENCE NUMBER" value="ML-ATPL-XXXXX" />
      <MockField label="LICENCE TYPE" value="ATPL(A)" />
      <MockField label="AIRLINE / OPERATOR" value="YOUR AIRLINE" />
      <div style={{ marginTop: 14 }}><MockBtn label="SAVE PROFILE" primary /></div>
    </div>
  );
}

// ── Section 2 mockups ─────────────────────────────────────────────────────────

function IOSShareMockup() {
  return (
    <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, margin: "14px auto 20px", maxWidth: 300, overflow: "hidden" }}>
      <div style={{ background: BG2, padding: "8px 12px", borderBottom: `1px solid ${BDR}`, display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ flex: 1, background: BG, border: `1px solid ${BDR}`, borderRadius: 10, padding: "4px 10px", fontSize: 10, color: MUT, fontFamily: F }}>claudeborne.my</div>
        <span style={{ color: A, fontSize: 13 }}>⎙</span>
      </div>
      {["Copy", "Add Bookmark", "Add to Favourites", "Find on Page"].map(item => (
        <div key={item} style={{ padding: "10px 16px", fontSize: 11, color: MUT, fontFamily: F, borderBottom: `1px solid ${BG2}` }}>{item}</div>
      ))}
      <div style={{ padding: "10px 16px", fontSize: 11, color: A, fontFamily: F, fontWeight: 700, background: "color-mix(in srgb, var(--cb-accent) 6%, transparent)", display: "flex", alignItems: "center", gap: 8 }}>
        <span>⊞</span> Add to Home Screen
      </div>
    </div>
  );
}

function AndroidInstallMockup() {
  return (
    <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, padding: 16, margin: "14px auto 20px", maxWidth: 320 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <div style={{ width: 36, height: 36, borderRadius: 4, background: BG2, border: `1px solid ${BDR}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <span style={{ color: A, fontSize: 16, fontWeight: 700, fontFamily: F }}>C</span>
        </div>
        <div>
          <div style={{ fontSize: 11, color: "var(--cb-ink)", fontFamily: F, letterSpacing: "0.06em" }}>ClaudeBorne eLogBook</div>
          <div style={{ fontSize: 10, color: DIM, fontFamily: F }}>claudeborne.my</div>
        </div>
      </div>
      <div style={{ fontSize: 11, color: MUT, fontFamily: F, marginBottom: 14, lineHeight: 1.6 }}>Add to your home screen for quick access and offline use.</div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <div style={{ padding: "6px 14px", border: `1px solid ${BDR}`, borderRadius: 4, fontSize: 11, color: MUT, fontFamily: F }}>CANCEL</div>
        <div style={{ padding: "6px 14px", border: `1px solid ${A}`, borderRadius: 4, fontSize: 11, color: A, fontFamily: F, fontWeight: 700, background: "color-mix(in srgb, var(--cb-accent) 10%, transparent)" }}>INSTALL</div>
      </div>
    </div>
  );
}

function HomeScreenMockup() {
  const icons = ["📷", "📧", "🗺", "📱", null, "📅", "⚙️", "🎵"];
  return (
    <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, padding: 16, margin: "14px auto 20px", maxWidth: 240 }}>
      <div style={{ fontSize: 9, color: DIM, fontFamily: F, letterSpacing: "0.08em", marginBottom: 12, textAlign: "center" }}>HOME SCREEN</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
        {icons.map((icon, i) => (
          <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <div style={{ width: 44, height: 44, borderRadius: 10, background: icon === null ? BG2 : "var(--cb-line)", border: icon === null ? `2px solid ${A}` : `1px solid ${BDR}`, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: icon === null ? "0 0 8px color-mix(in srgb, var(--cb-accent) 25%, transparent)" : "none" }}>
              {icon === null
                ? <span style={{ color: A, fontSize: 18, fontWeight: 700, fontFamily: "'Tourney',system-ui,sans-serif" }}>C</span>
                : <span style={{ fontSize: 18 }}>{icon}</span>}
            </div>
            {icon === null && <div style={{ fontSize: 8, color: A, fontFamily: F, letterSpacing: "0.05em" }}>eLogBook</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Section 3 mockups ─────────────────────────────────────────────────────────

function AppOverviewMockup() {
  const iconBtn = (label) => (
    <div key={label} title={label} style={{ width: 28, height: 28, border: `1px solid ${BDR}`, borderRadius: 4, display: "flex", alignItems: "center", justifyContent: "center", color: A, fontSize: 12, fontFamily: F, cursor: "default" }}>{label}</div>
  );
  const pick = (label) => <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, padding: "3px 7px", fontSize: 10, color: TXT, fontFamily: F }}>{label}</div>;
  const chip = (cls) => <span className={cls} style={{ fontSize: 9, color: DIM, fontFamily: F, whiteSpace: "nowrap" }}>☁ 09:41</span>;
  return (
    <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, margin: "14px 0 20px", overflow: "hidden" }}>
      {/* as the app: on a phone the picker is under the title, the sync chip under the icons and the tabs share the row */}
      <style>{`.htg-phone { display: none !important; }
@media (max-width: 639px) { .htg-phone { display: flex !important; } .htg-wide { display: none !important; } .htg-tab { flex: 1; min-width: 0; text-align: center; padding: 8px 2px !important; font-size: 9px !important; letter-spacing: 0 !important; } }`}</style>
      {/* Topbar */}
      <div style={{ background: BG2, borderBottom: `1px solid ${BDR}`, padding: "10px 16px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ width: 32, height: 32, borderRadius: 4, background: BG, border: `1px solid ${BDR}`, display: "flex", alignItems: "center", justifyContent: "center", color: A, fontSize: 14, fontWeight: 700, fontFamily: "'Tourney',system-ui,sans-serif" }}>C</div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.2em", color: A, fontFamily: "'Tourney',system-ui,sans-serif" }}>CLAUDEBORNE</div>
            <div style={{ fontSize: 8, color: "rgba(255,255,255,0.28)", letterSpacing: "0.16em", fontFamily: F }}>ELOGBOOK</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 10, color: TXT, fontFamily: F, fontWeight: 700, letterSpacing: "0.1em" }}>CAPT. AMIR RASHID</div>
            <div style={{ fontSize: 9, color: DIM, fontFamily: F }}>YOUR AIRLINE</div>
          </div>
          <div style={{ width: 28, height: 28, borderRadius: "50%", background: "var(--cb-grad)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, color: "var(--cb-surface-0)", fontFamily: "'Tourney',system-ui,sans-serif" }}>A</div>
        </div>
      </div>

      {/* Page header */}
      <div style={{ background: "var(--cb-surface-1)", borderBottom: `1px solid ${BDR}`, padding: "14px 16px", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "0.04em", fontFamily: "'Tourney',system-ui,sans-serif" }}>
            <span style={{ color: TXT }}>JUNE </span>
            <span style={{ color: A }}>2026</span>
          </div>
          <div style={{ fontSize: 9, letterSpacing: "0.2em", color: A, fontFamily: F, margin: "3px 0 4px" }}>FLIGHT RECORDS</div>
          <div style={{ fontSize: 10, color: DIM, fontFamily: F }}>CAAM · MCAR 2016</div>
          <div className="htg-phone" style={{ gap: 6, marginTop: 6 }}>{pick("JUNE ▾")}{pick("2026 ▾")}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {chip("htg-wide")}
            {["↻", "🔍", "⬡", "🧭", "⚙", "⏻"].map(iconBtn)}
          </div>
          {chip("htg-phone")}
        </div>
      </div>

      {/* Tab bar — 3 tabs and the period picker, matching current app exactly */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", borderBottom: `1px solid ${BDR}`, background: BG }}>
        {[
          { label: "📋 LOGBOOK", active: true },
          { label: "📊 FLIGHT SUMMARY", active: false },
          { label: "⏱ COMPLIANCE", active: false },
        ].map((t, i) => (
          <div key={i} className="htg-tab" style={{
            padding: "8px 8px", fontSize: 11, fontFamily: F, letterSpacing: "0.1em",
            color: t.active ? A : MUT,
            borderTop: `2px solid ${t.active ? A : "transparent"}`,
            borderLeft: t.active ? `1px solid ${BDR}` : "none",
            borderRight: t.active ? `1px solid ${BDR}` : "none",
            background: t.active ? BG : "transparent",
            marginBottom: t.active ? -1 : 0,
          }}>{t.label}</div>
        ))}
        <div className="htg-wide" style={{ display: "flex", gap: 6, marginLeft: "auto", padding: "4px 8px" }}>
          {pick("‹")}{pick("JUNE ▾")}{pick("2026 ▾")}{pick("›")}
        </div>
      </div>
    </div>
  );
}

// ── Search mockups ──────────────────────────────────────────────

function SearchMockup() {
  const results = [
    { date: "13", mon: "SEP", route: "WMKK → WBKK", detail: "9M-ABC · Capt. Rashid · B738", tag: "DEPARTURE" },
    { date: "18", mon: "SEP", route: "WBKK → WMKK", detail: "9M-XYZ · Capt. Rashid · B738", tag: "ARRIVAL" },
  ];
  return (
    <div style={{ background: "var(--cb-surface-1)", border: `1px solid ${BDR}`, borderRadius: 4, margin: "14px 0 20px", overflow: "hidden" }}>
      <div style={{ padding: "16px 20px 12px", borderBottom: `1px solid ${BDR}`, background: "linear-gradient(180deg, color-mix(in srgb, var(--cb-accent) 5%, transparent), transparent)" }}>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 18, color: "var(--cb-ink)" }}>Find a Flight</div>
      </div>
      <div style={{ padding: "12px 20px", borderBottom: `1px solid ${BDR}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: BG, border: `1px solid ${BDR}`, borderRadius: 4, padding: "8px 12px", fontSize: 11, color: MUT, fontFamily: F }}>
          <span>🔍</span> Airport, markings, captain, crew, remarks…
        </div>
      </div>
      <div style={{ padding: "8px 12px" }}>
        {results.map(r => (
          <div key={r.route} style={{ display: "flex", alignItems: "center", gap: 14, padding: "8px 10px", borderRadius: 4 }}>
            <div style={{ width: 60, fontSize: 10, color: MUT, fontFamily: F }}>{r.date} {r.mon}</div>
            <div style={{ width: 130, fontSize: 12, fontWeight: 700, color: "var(--cb-ink)", fontFamily: F }}>{r.route}</div>
            <div style={{ flex: 1, fontSize: 10, color: MUT, fontFamily: F }}>{r.detail}</div>
            <span style={{ fontSize: 8, letterSpacing: "0.1em", fontWeight: 700, padding: "3px 7px", borderRadius: 4, background: "color-mix(in srgb, var(--cb-accent) 12%, transparent)", color: "var(--cb-accent)", border: "1px solid color-mix(in srgb, var(--cb-accent) 30%, transparent)" }}>{r.tag}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Section 4 mockups ─────────────────────────────────────────────────────────

function LogbookTableMockup() {
  const thS = { background: "var(--cb-surface-1)", color: MUT, fontSize: 9, letterSpacing: "0.12em", fontWeight: 700, padding: "5px 7px", border: "1px solid var(--cb-surface-0)", fontFamily: F, textAlign: "center", whiteSpace: "nowrap" };
  const tdS = { padding: "4px 7px", border: "1px solid var(--cb-surface-0)", fontFamily: F, fontSize: 11, textAlign: "center", whiteSpace: "nowrap" };

  const capBadge = (label, color, bg, bdr) => (
    <span style={{ background: bg, border: `1px solid ${bdr}`, color, borderRadius: 4, padding: "2px 6px", fontSize: 9, fontFamily: F, fontWeight: 700 }}>{label} ▾</span>
  );
  const chkYes = (
    <span style={{ display: "inline-block", width: 13, height: 13, background: "color-mix(in srgb, var(--cb-accent) 12%, transparent)", border: `1px solid ${A}`, borderRadius: 2, position: "relative" }}>
      <span style={{ position: "absolute", top: -2, left: 1, color: A, fontSize: 10, fontWeight: 700 }}>✓</span>
    </span>
  );
  const chkNo = <span style={{ display: "inline-block", width: 13, height: 13, background: "transparent", border: `1px solid ${BDR}`, borderRadius: 2 }} />;

  return (
    <div style={{ margin: "14px 0 20px", border: `1px solid ${BDR}`, borderRadius: 4, overflow: "hidden" }}>
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              <th rowSpan={2} style={thS}>#</th>
              <th rowSpan={2} style={thS}>DATE</th>
              <th colSpan={2} style={{ ...thS, color: "var(--cb-ink-dim)", borderBottom: "1px solid var(--cb-line-2)" }}>AIRCRAFT</th>
              <th rowSpan={2} style={thS}>CAPTAIN</th>
              <th rowSpan={2} style={{ ...thS, lineHeight: 1.35 }}>HOLDER<br />OP. CAP.</th>
              <th rowSpan={2} style={thS}>P.F.</th>
              <th colSpan={2} style={{ ...thS, color: "var(--cb-ink-dim)", borderBottom: "1px solid var(--cb-line-2)" }}>SECTORS</th>
              <th rowSpan={2} style={thS}>STD</th>
              <th rowSpan={2} style={thS}>STA</th>
              <th colSpan={3} style={{ ...thS, color: "var(--cb-warn)", borderBottom: "1px solid var(--cb-line-2)" }}>☀ DAY</th>
              <th colSpan={3} style={{ ...thS, color: "var(--cb-ink-dim)", borderBottom: "1px solid var(--cb-line-2)" }}>☾ NIGHT</th>
              <th rowSpan={2} style={{ ...thS, color: A }}>TOTAL</th>
            </tr>
            <tr>
              <th style={thS}>TYPE</th><th style={thS}>REG</th>
              <th style={thS}>DEP</th><th style={thS}>ARR</th>
              <th style={{ ...thS, color: "var(--cb-ok)" }}>P1</th>
              <th style={{ ...thS, color: "var(--cb-danger)" }}>P1 U/S</th>
              <th style={{ ...thS, color: "var(--cb-warn)" }}>P2</th>
              <th style={{ ...thS, color: "var(--cb-accent)" }}>P1</th>
              <th style={{ ...thS, color: "var(--cb-danger)" }}>P1 U/S</th>
              <th style={{ ...thS, color: "var(--cb-accent)" }}>P2</th>
            </tr>
          </thead>
          <tbody>
            <tr style={{ background: "var(--cb-surface-0)" }}>
              <td style={{ ...tdS, color: "var(--cb-ink-dim)" }}>1</td>
              <td style={{ ...tdS, color: TXT }}>15</td>
              <td style={{ ...tdS, color: TXT }}>B737-8</td>
              <td style={{ ...tdS, color: TXT }}>9M-XXX</td>
              <td style={{ ...tdS, color: TXT }}>SELF</td>
              <td style={tdS}>{capBadge("P1", "var(--cb-ok)", "color-mix(in srgb, var(--cb-ok) 12%, transparent)", "color-mix(in srgb, var(--cb-ok) 30%, transparent)")}</td>
              <td style={tdS}>{chkYes}</td>
              <td style={{ ...tdS, color: TXT }}>WMKK</td>
              <td style={{ ...tdS, color: TXT }}>WBKK</td>
              <td style={{ ...tdS, color: DIM }}>08:30</td>
              <td style={{ ...tdS, color: DIM }}>10:45</td>
              <td style={{ ...tdS, color: "var(--cb-ok)" }}>02:15</td>
              <td style={{ ...tdS, color: MUT }}>—</td>
              <td style={{ ...tdS, color: MUT }}>—</td>
              <td style={{ ...tdS, color: MUT }}>—</td>
              <td style={{ ...tdS, color: MUT }}>—</td>
              <td style={{ ...tdS, color: MUT }}>—</td>
              <td style={{ ...tdS, color: A, fontWeight: 700 }}>02:15</td>
            </tr>
            <tr style={{ background: "var(--cb-surface-1)" }}>
              <td style={{ ...tdS, color: "var(--cb-ink-dim)" }}>2</td>
              <td style={{ ...tdS, color: TXT }}>18</td>
              <td style={{ ...tdS, color: TXT }}>B737-8</td>
              <td style={{ ...tdS, color: TXT }}>9M-XYZ</td>
              <td style={{ ...tdS, color: TXT }}>TAN J</td>
              <td style={tdS}>{capBadge("P2", "var(--cb-warn)", "color-mix(in srgb, var(--cb-warn) 12%, transparent)", "color-mix(in srgb, var(--cb-warn) 30%, transparent)")}</td>
              <td style={tdS}>{chkNo}</td>
              <td style={{ ...tdS, color: TXT }}>WBKK</td>
              <td style={{ ...tdS, color: TXT }}>WMKK</td>
              <td style={{ ...tdS, color: DIM }}>23:30</td>
              <td style={{ ...tdS, color: DIM }}>01:45</td>
              <td style={{ ...tdS, color: MUT }}>—</td>
              <td style={{ ...tdS, color: MUT }}>—</td>
              <td style={{ ...tdS, color: MUT }}>—</td>
              <td style={{ ...tdS, color: "var(--cb-accent)" }}>01:30</td>
              <td style={{ ...tdS, color: MUT }}>—</td>
              <td style={{ ...tdS, color: MUT }}>—</td>
              <td style={{ ...tdS, color: A, fontWeight: 700 }}>01:30</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div style={{ padding: "8px 14px", background: "var(--cb-surface-1)", borderTop: "1px solid var(--cb-line)" }}>
        <span style={{ background: "transparent", border: `1px solid ${BDR}`, borderRadius: 4, color: A, fontFamily: F, fontSize: 10, letterSpacing: "0.15em", padding: "5px 14px", fontWeight: 700 }}>✚ ADD SECTOR</span>
      </div>
    </div>
  );
}

function HOCMockup() {
  const opts = [
    { label: "P1",     desc: "Pilot in Command",                       color: "var(--cb-ok)", bg: "color-mix(in srgb, var(--cb-ok) 12%, transparent)",  bdr: "color-mix(in srgb, var(--cb-ok) 30%, transparent)" },
    { label: "P2",     desc: "Co-Pilot / Second in Command",           color: "var(--cb-warn)", bg: "color-mix(in srgb, var(--cb-warn) 12%, transparent)",  bdr: "color-mix(in srgb, var(--cb-warn) 30%, transparent)" },
    { label: "P1 U/S", desc: "Pilot in Command Under Supervision",     color: "var(--cb-danger)", bg: "color-mix(in srgb, var(--cb-danger) 12%, transparent)",  bdr: "color-mix(in srgb, var(--cb-danger) 30%, transparent)" },
  ];
  return (
    <div style={{ margin: "14px 0 20px", background: BG, border: `1px solid ${BDR}`, borderRadius: 4, padding: "14px 16px" }}>
      <div style={{ fontSize: 9, letterSpacing: "0.16em", color: DIM, fontFamily: F, marginBottom: 12 }}>HOLDER OPERATING CAPACITY</div>
      {opts.map(o => (
        <div key={o.label} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <span style={{ background: o.bg, border: `1px solid ${o.bdr}`, color: o.color, borderRadius: 4, padding: "3px 8px", fontSize: 10, fontFamily: F, fontWeight: 700, minWidth: 56, textAlign: "center" }}>{o.label}</span>
          <span style={{ fontSize: 11, color: TXT, fontFamily: F }}>{o.desc}</span>
        </div>
      ))}
    </div>
  );
}

// ── Section 5 mockups — Remarks ──────────────────────────────────────────────

function NumberColumnMockup() {
  const thS = { background: "var(--cb-surface-1)", color: MUT, fontSize: 9, letterSpacing: "0.12em", fontWeight: 700, padding: "5px 8px", borderBottom: "1px solid var(--cb-surface-0)", fontFamily: F, textAlign: "center", whiteSpace: "nowrap" };
  const tdS = { padding: "4px 8px", fontFamily: F, fontSize: 12, color: TXT, textAlign: "center", whiteSpace: "nowrap" };
  const rows = [
    { num: 1, color: "var(--cb-ink-dim)", ul: false, date: "12 JUN 26", dep: "DXB", arr: "LHR" },
    { num: 2, color: "var(--cb-warn)", ul: true,  date: "13 JUN 26", dep: "LHR", arr: "DXB" },
    { num: 3, color: "#a855f7", ul: true,  date: "14 JUN 26", dep: "DXB", arr: "SIN" },
    { num: 4, color: "#ec4899", ul: true,  date: "15 JUN 26", dep: "SIN", arr: "DXB" },
  ];
  return (
    <div style={{ margin: "14px 0 20px", border: `1px solid ${BDR}`, borderRadius: 4, overflow: "hidden" }}>
      <table style={{ borderCollapse: "collapse", width: "100%", fontFamily: F }}>
        <thead>
          <tr>
            <th style={{ ...thS, width: 40 }}>#</th>
            <th style={thS}>DATE</th>
            <th style={thS}>TYPE</th>
            <th style={thS}>DEP</th>
            <th style={thS}>ARR</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.num} style={{ background: i % 2 === 0 ? "var(--cb-surface-0)" : "var(--cb-surface-1)" }}>
              <td style={{ ...tdS, padding: 0 }}>
                <button style={{
                  width: "100%", minHeight: 30, background: "transparent", border: "none",
                  cursor: "pointer", color: r.color, fontSize: 16, fontWeight: 700, fontFamily: F,
                  textDecoration: r.ul ? "underline" : "none", textUnderlineOffset: 3,
                  display: "flex", alignItems: "center", justifyContent: "center", padding: "4px 2px",
                }}>{r.num}</button>
              </td>
              <td style={tdS}>{r.date}</td>
              <td style={tdS}>B777</td>
              <td style={tdS}>{r.dep}</td>
              <td style={tdS}>{r.arr}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ background: "var(--cb-surface-1)", borderTop: "1px solid var(--cb-line)", padding: "8px 14px", display: "flex", gap: 16, flexWrap: "wrap" }}>
        <span style={{ fontSize: 10, color: "var(--cb-ink-dim)", fontFamily: F }}>● none</span>
        <span style={{ fontSize: 10, color: "var(--cb-warn)", fontFamily: F }}>● remarks</span>
        <span style={{ fontSize: 10, color: "#a855f7", fontFamily: F }}>● autoland</span>
        <span style={{ fontSize: 10, color: "#ec4899", fontFamily: F }}>● remarks + autoland</span>
      </div>
    </div>
  );
}

function RemarksPanelMockup() {
  return (
    <div style={{ background: "rgba(0,0,0,0.45)", borderRadius: 4, padding: 20, display: "flex", alignItems: "center", justifyContent: "center", margin: "14px 0 20px", minHeight: 300 }}>
      <div style={{ background: "var(--cb-surface-1)", border: `1px solid ${BDR}`, borderTop: "2px solid var(--cb-accent)", borderRadius: 4, padding: "20px 22px 18px", maxWidth: 420, width: "100%", fontFamily: F }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 10, letterSpacing: "0.16em", color: "var(--cb-accent)", marginBottom: 5 }}>ROW 2 · DATE 13 JUN 26</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--cb-ink)", letterSpacing: "0.07em" }}>REMARKS</div>
          </div>
          <div style={{ background: "transparent", border: `1px solid ${BDR}`, borderRadius: 4, color: "var(--cb-ink-dim)", fontSize: 12, width: 22, height: 22, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>✕</div>
        </div>
        <div style={{ height: 1, background: BDR, marginBottom: 14 }} />
        <div style={{ background: "var(--cb-surface-0)", border: `1px solid ${BDR}`, borderRadius: 4, color: MUT, fontFamily: F, fontSize: 12, padding: "10px 12px", lineHeight: 1.6, minHeight: 90, boxSizing: "border-box", fontStyle: "italic" }}>Enter remarks for this sector…</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, marginBottom: 6 }}>
          <div style={{ width: 14, height: 14, border: `1px solid ${BDR}`, borderRadius: 2, flexShrink: 0 }} />
          <span style={{ fontSize: 11, color: "var(--cb-ink-2)", letterSpacing: "0.08em" }}>AUTOLAND</span>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
          <div style={{ background: "transparent", border: `1px solid ${BDR}`, borderRadius: 4, color: "var(--cb-ink-dim)", fontSize: 11, letterSpacing: "0.12em", padding: "6px 16px" }}>CANCEL</div>
          <div style={{ background: "color-mix(in srgb, var(--cb-accent) 8%, transparent)", border: "1px solid var(--cb-accent)", borderRadius: 4, color: "var(--cb-accent)", fontSize: 11, letterSpacing: "0.12em", padding: "6px 20px", fontWeight: 700 }}>SAVE REMARKS</div>
        </div>
      </div>
    </div>
  );
}

// ── Section 6 mockups ─────────────────────────────────────────────────────────

function DayNightSettingMockup() {
  return (
    <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, padding: "16px 20px", margin: "14px auto 20px", maxWidth: 400 }}>
      <div style={{ fontSize: 9, letterSpacing: "0.12em", color: DIM, marginBottom: 12, fontFamily: F }}>SETTINGS → LOGBOOK · DAY/NIGHT METHOD</div>
      {[
        { label: "Fixed bands",  desc: "Night: 11:30 to 23:30 UTC.", selected: false },
        { label: "Dynamic",      desc: "Sun below −6° along the great-circle route.", selected: true },
      ].map(opt => (
        <div key={opt.label} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "10px 12px", background: opt.selected ? "color-mix(in srgb, var(--cb-accent) 6%, transparent)" : BG2, border: `1px solid ${opt.selected ? A : BDR}`, borderRadius: 4, marginBottom: 8 }}>
          <div style={{ width: 13, height: 13, borderRadius: "50%", border: `2px solid ${opt.selected ? A : DIM}`, background: opt.selected ? A : "transparent", flexShrink: 0, marginTop: 2 }} />
          <div>
            <div style={{ fontSize: 11, color: opt.selected ? A : TXT, fontFamily: F, letterSpacing: "0.06em", marginBottom: 2 }}>{opt.label}</div>
            <div style={{ fontSize: 9, color: DIM, fontFamily: F }}>{opt.desc}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function DayNightSplitMockup() {
  const cols = [
    { label: "STD",        value: "23:00", hi: false },
    { label: "STA",        value: "01:30", hi: false },
    { label: "☀ DAY P1",  value: "00:30", hi: true, color: "var(--cb-ok)" },
    { label: "☾ NIGHT P1",value: "02:00", hi: true, color: "var(--cb-accent)" },
    { label: "TOTAL",      value: "02:30", hi: true, color: A },
  ];
  return (
    <div style={{ overflowX: "auto", margin: "14px 0 20px", border: `1px solid ${BDR}`, borderRadius: 4 }}>
      <table style={{ borderCollapse: "collapse", fontFamily: F, fontSize: 11, width: "100%" }}>
        <thead>
          <tr style={{ background: BG }}>
            {cols.map(c => (
              <th key={c.label} style={{ padding: "6px 10px", color: c.hi ? c.color : DIM, letterSpacing: "0.1em", fontWeight: 700, borderBottom: `2px solid ${c.hi ? c.color : BDR}`, borderRight: "1px solid var(--cb-line)", whiteSpace: "nowrap", textAlign: "center" }}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr style={{ background: BG2 }}>
            {cols.map(c => (
              <td key={c.label} style={{ padding: "7px 10px", color: c.hi ? c.color : TXT, borderRight: "1px solid var(--cb-line)", textAlign: "center", whiteSpace: "nowrap", fontWeight: c.hi ? 600 : 400 }}>{c.value}</td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// ── Section 7 mockups ─────────────────────────────────────────────────────────

function SyncStatusMockup() {
  const states = [
    { label: "✓ SAVED",       color: "var(--cb-ok)", desc: "Saved to this device" },
    { label: "● PENDING",     color: "var(--cb-warn)", desc: "Saved here, not uploaded yet" },
    { label: "SYNCING",       color: "var(--cb-ink-dim)", desc: "Upload in progress" },
    { label: "✓ UPDATED",     color: "var(--cb-ok)", desc: "Cloud and Duty Log both done" },
    { label: "✗ FAILED",      color: "var(--cb-danger)", desc: "Tap to retry" },
    { label: "OFFLINE",     color: "var(--cb-warn)", desc: "No network, local only" },
  ];
  return (
    <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, padding: "16px 20px", margin: "14px 0 20px" }}>
      <div style={{ fontSize: 9, letterSpacing: "0.14em", color: DIM, fontFamily: F, marginBottom: 12 }}>SYNC STATUS</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {states.map(s => (
          <div key={s.label} style={{ display: "flex", alignItems: "center", gap: 8, background: BG2, border: `1px solid ${BDR}`, borderRadius: 4, padding: "8px 10px" }}>
            <div style={{ width: 28, height: 28, border: `1px solid ${s.color}`, borderRadius: 4, display: "flex", alignItems: "center", justifyContent: "center", color: s.color, fontSize: 11, flexShrink: 0, fontFamily: F, fontWeight: 700 }}>↻</div>
            <div>
              <div style={{ fontSize: 10, color: s.color, fontFamily: F, fontWeight: 700, letterSpacing: "0.08em" }}>{s.label}</div>
              <div style={{ fontSize: 9, color: DIM, fontFamily: F }}>{s.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SyncConflictMockup() {
  return (
    <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, padding: "18px 20px", margin: "14px auto 20px", maxWidth: 380 }}>
      <div style={{ fontSize: 10, letterSpacing: "0.14em", color: "var(--cb-warn)", fontWeight: 700, marginBottom: 6, fontFamily: F }}>SYNC CONFLICT</div>
      <div style={{ fontSize: 11, color: MUT, fontFamily: F, marginBottom: 14, lineHeight: 1.6 }}>Your local data and cloud data differ. Choose which version to keep.</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 14 }}>
        {[
          { label: "LOCAL", date: "13 JUN 2026", time: "14:32 UTC", rows: "84 entries" },
          { label: "CLOUD", date: "13 JUN 2026", time: "09:15 UTC", rows: "81 entries" },
        ].map(opt => (
          <div key={opt.label} style={{ background: BG2, border: `1px solid ${BDR}`, borderRadius: 4, padding: "10px 12px" }}>
            <div style={{ fontSize: 9, color: A, letterSpacing: "0.12em", fontFamily: F, fontWeight: 700, marginBottom: 6 }}>{opt.label}</div>
            <div style={{ fontSize: 10, color: TXT, fontFamily: F }}>{opt.date}</div>
            <div style={{ fontSize: 10, color: MUT, fontFamily: F }}>{opt.time}</div>
            <div style={{ fontSize: 9, color: DIM, fontFamily: F, marginTop: 4 }}>{opt.rows}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <div style={{ padding: "8px 0", border: `1px solid ${A}`, borderRadius: 4, textAlign: "center", fontSize: 11, color: A, fontFamily: F, fontWeight: 700, background: "color-mix(in srgb, var(--cb-accent) 8%, transparent)" }}>KEEP LOCAL</div>
        <div style={{ padding: "8px 0", border: `1px solid ${BDR}`, borderRadius: 4, textAlign: "center", fontSize: 11, color: MUT, fontFamily: F }}>KEEP CLOUD</div>
      </div>
    </div>
  );
}

// ── Section 8 mockups ─────────────────────────────────────────────────────────

// Two or more choices side by side, one highlighted.
function MockSeg({ options, value }) {
  return (
    <div style={{ display: "flex", border: `1px solid ${BDR}`, borderRadius: 4, overflow: "hidden", marginBottom: 12 }}>
      {options.map((o, i) => (
        <div key={o} style={{
          flex: 1, textAlign: "center", padding: "7px 4px", fontSize: 10, letterSpacing: "0.1em", fontFamily: F,
          color: o === value ? A : MUT, background: o === value ? "color-mix(in srgb, var(--cb-accent) 10%, transparent)" : "transparent",
          borderLeft: i ? `1px solid ${BDR}` : "none", fontWeight: o === value ? 700 : 400,
        }}>{o}</div>
      ))}
    </div>
  );
}

function ExportModalMockup({ format = "xlsx" }) {
  const pdf = format === "pdf";
  const label = (text) => <div style={{ fontSize: 9, letterSpacing: "0.12em", color: DIM, marginBottom: 4, fontFamily: F }}>{text}</div>;
  return (
    <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, overflow: "hidden", margin: "14px auto 20px", maxWidth: 380 }}>
      <div style={{ background: BG2, borderBottom: `1px solid ${BDR}`, padding: "10px 16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div style={{ fontSize: 11, color: A, letterSpacing: "0.14em", fontFamily: F, fontWeight: 700 }}>EXPORT / IMPORT</div>
        </div>
        <span style={{ color: DIM, fontSize: 14 }}>✕</span>
      </div>
      <div style={{ display: "flex", borderBottom: `1px solid ${BDR}` }}>
        {["EXPORT", "IMPORT", "BACKUP"].map((tab, i) => (
          <div key={tab} style={{ padding: "8px 20px", fontSize: 10, fontFamily: F, letterSpacing: "0.1em", color: i === 0 ? A : DIM, borderBottom: i === 0 ? `2px solid ${A}` : "none" }}>{tab}</div>
        ))}
      </div>
      <div style={{ padding: "16px 20px" }}>
        {label("FORMAT")}
        <MockSeg options={["EXCEL", "PDF"]} value={pdf ? "PDF" : "EXCEL"} />
        {pdf ? (
          <>
            {label("PAPER SIZE")}
            <MockSeg options={["A4", "US LETTER"]} value="A4" />
            {label("ORIENTATION")}
            <MockSeg options={["LANDSCAPE", "PORTRAIT"]} value="LANDSCAPE" />
            <MockBtn label="EXPORT PDF" primary />
            <div style={{ fontSize: 10, color: DIM, fontFamily: F, letterSpacing: "0.05em", marginTop: 2, lineHeight: 1.5 }}>The PDF always covers your whole logbook, so it has no date range.</div>
          </>
        ) : (
          <>
            {label("INCLUDE")}
            <MockSeg options={["ALL FLIGHTS", "DATE RANGE"]} value="DATE RANGE" />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 14 }}>
              <MockField label="FROM" value="01 JAN 2026" />
              <MockField label="TO" value="13 JUN 2026" />
            </div>
            <MockBtn label="EXPORT EXCEL" primary />
            <div style={{ fontSize: 10, color: DIM, fontFamily: F, letterSpacing: "0.05em", marginTop: 2, lineHeight: 1.5 }}>All flights is the default and exports every flight in your logbook. The From and To dates appear when you choose Date range.</div>
          </>
        )}
      </div>
    </div>
  );
}

function ExcelSheetsMockup() {
  const tabs = ["Profile", "Carry Forward", "Flights", "Summary"];
  return (
    <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, overflow: "hidden", margin: "14px auto 20px" }}>
      <div style={{ background: "var(--cb-surface-1)", padding: "16px 16px 12px" }}>
        <div style={{ fontSize: 9, color: "var(--cb-ink-dim)", fontFamily: F, marginBottom: 8 }}>ClaudeBorne_eLogBook_Export_2026.xlsx</div>
        <div style={{ height: 28, background: "var(--cb-surface-2)", borderRadius: 2, opacity: 0.5 }} />
      </div>
      <div style={{ display: "flex", borderTop: `2px solid ${BDR}`, background: "var(--cb-surface-2)" }}>
        {tabs.map((tab, i) => (
          <div key={tab} style={{ padding: "7px 12px", fontSize: 10, fontFamily: F, letterSpacing: "0.05em", color: i === 2 ? "var(--cb-surface-0)" : MUT, background: i === 2 ? A : "transparent", borderRight: `1px solid ${BDR}`, whiteSpace: "nowrap" }}>{tab}</div>
        ))}
      </div>
    </div>
  );
}

// ── Section 9 mockups ─────────────────────────────────────────────────────────

function CarryForwardMockup() {
  return (
    <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, overflow: "hidden", margin: "14px auto 20px", maxWidth: 420 }}>
      {/* Settings-style shell */}
      <div style={{ background: BG2, borderBottom: `1px solid ${BDR}`, padding: "10px 16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 10, color: A, letterSpacing: "0.14em", fontFamily: F, fontWeight: 700 }}>SETTINGS</div>
        <span style={{ color: DIM, fontSize: 14 }}>✕</span>
      </div>
      {/* 4-tab bar */}
      <div style={{ display: "flex", borderBottom: `1px solid ${BDR}`, background: "var(--cb-surface-0)" }}>
        {["PROFILE", "APPEARANCE", "LOGBOOK", "OFFLINE MAPS", "ABOUT"].map((t, i) => (
          <div key={t} style={{ flex: 1, padding: "7px 4px", fontSize: 8, fontFamily: F, letterSpacing: "0.06em", color: i === 2 ? A : DIM, borderBottom: i === 2 ? `2px solid ${A}` : "none", textAlign: "center", fontWeight: i === 2 ? 700 : 400 }}>{t}</div>
        ))}
      </div>
      {/* Logbook tab content — carry forward sub-section */}
      <div style={{ padding: "14px 16px" }}>
        <div style={{ fontSize: 9, letterSpacing: "0.14em", color: A, fontWeight: 700, fontFamily: F, marginBottom: 12 }}>CARRY-FORWARD HOURS · Hours flown before this logbook, by aircraft type</div>
        <div style={{ border: "1px solid var(--cb-warn)", borderLeft: "3px solid var(--cb-warn)", borderRadius: 4, background: "color-mix(in srgb, var(--cb-warn) 14%, transparent)", color: "var(--cb-warn)", padding: "8px 10px", marginBottom: 10, fontSize: 10, fontWeight: 700, fontFamily: "var(--cb-font-mono)", lineHeight: 1.5 }}>⚠ Don't include hours for flights that are already in this logbook.</div>
        <div style={{ background: BG2, border: `1px solid ${BDR}`, borderRadius: 4, padding: "10px 12px", marginBottom: 10 }}>
          <div style={{ fontSize: 11, color: TXT, fontFamily: F, letterSpacing: "0.1em", marginBottom: 10, fontWeight: 700 }}>B737-8</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 16px" }}>
            {[["☀ Day P1", "1200:00"], ["☀ Day P1 U/S", "340:00"], ["☾ Night P1", "60:00"], ["☾ Night P2", "12:00"]].map(([label, val]) => (
              <div key={label} style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ fontSize: 10, color: DIM, fontFamily: F }}>{label}</span>
                <span style={{ fontSize: 10, color: TXT, fontFamily: F }}>{val}</span>
              </div>
            ))}
          </div>
        </div>
        <MockBtn label="+ ADD AIRCRAFT TYPE" />
      </div>
    </div>
  );
}

// ── Section 10 mockups ────────────────────────────────────────────────────────

function SettingsMockup() {
  // The shared ClaudeBorne Settings window: tabs down the left, the chosen tab on the right.
  const tabs = [
    { label: "PROFILE",    hint: "pilot · licence · airline" },
    { label: "APPEARANCE", hint: "theme · text · table · motion" },
    { label: "LOGBOOK",    hint: "display · hours · duty · sync" },
    { label: "OFFLINE MAPS", hint: "map · terrain" },
    { label: "ABOUT",      hint: "help · update · changelog" },
  ];
  return (
    <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, overflow: "hidden", margin: "14px auto 20px" }}>
      <div style={{ background: BG2, borderBottom: `1px solid ${BDR}`, padding: "10px 16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 10, color: A, letterSpacing: "0.14em", fontFamily: F, fontWeight: 700 }}>SETTINGS</div>
        <span style={{ color: DIM, fontSize: 14 }}>✕</span>
      </div>
      <div style={{ display: "flex" }}>
        <div style={{ width: "42%", borderRight: `1px solid ${BDR}`, background: "var(--cb-surface-0)", padding: "6px 0" }}>
          {tabs.map((t, i) => (
            <div key={t.label} style={{ padding: "7px 12px", fontFamily: F, borderLeft: i === 0 ? `2px solid ${A}` : "2px solid transparent", background: i === 0 ? BG2 : "transparent" }}>
              <div style={{ fontSize: 8, letterSpacing: "0.08em", color: i === 0 ? A : DIM, fontWeight: i === 0 ? 700 : 400 }}>{t.label}</div>
              <div style={{ fontSize: 7, color: i === 0 ? DIM : "var(--cb-line-2)", marginTop: 2 }}>{t.hint}</div>
            </div>
          ))}
        </div>
        <div style={{ flex: 1, padding: "12px 14px", fontSize: 9, color: DIM, fontFamily: F, letterSpacing: "0.08em", lineHeight: 1.7 }}>
          Pick a tab to see its settings.<br />Changes save as you go.
        </div>
      </div>
    </div>
  );
}

function DangerZoneMockup() {
  return (
    <div style={{ background: BG, border: `1px solid ${BDR}`, borderRadius: 4, overflow: "hidden", margin: "14px auto 20px", maxWidth: 400 }}>
      <div style={{ background: "rgba(220,50,50,0.06)", borderBottom: "1px solid rgba(220,50,50,0.2)", padding: "10px 16px", display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ fontSize: 10, color: "var(--cb-danger)", letterSpacing: "0.14em", fontFamily: F, fontWeight: 700 }}>ACCOUNT</div>
      </div>
      <div style={{ padding: "16px 20px" }}>
        <div style={{ fontSize: 11, color: MUT, fontFamily: F, lineHeight: 1.7, marginBottom: 14 }}>
          Delete your account and all its data for good. You can't undo this.
        </div>
        <div style={{ padding: "9px 0", border: "1px solid rgba(220,50,50,0.4)", borderRadius: 4, textAlign: "center", fontSize: 11, color: "var(--cb-danger)", fontFamily: F, fontWeight: 700, letterSpacing: "0.1em", background: "rgba(220,50,50,0.06)" }}>
          DELETE ACCOUNT
        </div>
      </div>
    </div>
  );
}

// ── Sections ──────────────────────────────────────────────────────────────────

const SECTIONS = [
  {
    id: 1, title: "Getting started",
    Content: () => (
      <div className="htg-content" data-steps="">
        <p>You can use ClaudeBorne eLogBook with or without an account. An account backs your logbook up to the cloud.</p>
        <LandingMockup />
        <h4>Creating an account</h4>
        <p>Online accounts are coming soon.</p>
        <h4>Signing in with Google</h4>
        <ul>
          <li>Tap <strong>Continue with Google</strong></li>
          <li>Pick your Google account. You don't need to verify your email.</li>
        </ul>
        <h4>First-time setup</h4>
        <ul>
          <li>After signing in, open <strong>Settings → Profile</strong> and fill in your name, licence number, licence type, and airline</li>
          <li>Your exported logbook and the app header show these details</li>
        </ul>
        <PilotProfileMockup />
        <h4>Using it without an account</h4>
        <ul>
          <li>Tap <strong>Try without account</strong> on the landing page</li>
          <li>Your flights are saved <strong>on this device only</strong>. There is no cloud copy, so use <strong>Export / Import → Backup</strong> now and then</li>
          <li>Guest mode is free: logging flights and remarks, the logbook and calendar, totals with Fixed bands, duty hours, backup and restore, and appearance</li>
          <li>Anything with a lock or marked <strong>Paid plan</strong> belongs to a paid yearly plan that is coming: cloud sync, search, export and import, other periods and playback on the route map, other years and periods in Flight Summary, Year in Review, limit and currency checks, the Dynamic day and night method, pilot profile, carry-forward hours and offline maps. The Duty Log link comes later</li>
          <li>Tap <strong>Sign in</strong> in the toolbar to use an account. The two are kept apart: nothing is moved or copied between them. Flights made without an account stay on this device, and are there again when you sign out and tap <strong>Try without account</strong></li>
          <li>On iPhone and iPad, flights entered in Safari don't appear in the Home Screen app. Install first, or make a <strong>Backup</strong> and restore it in the app</li>
        </ul>
      </div>
    ),
  },
  {
    id: 2, title: "Installing the app",
    Content: () => (
      <div className="htg-content" data-steps="">
        <p>ClaudeBorne eLogBook is a Progressive Web App, so you can install it straight from your browser without an app store. Once installed, it works offline.</p>
        <h4>On iPhone / iPad</h4>
        <ul>
          <li>Open <strong>claudeborne.my</strong> in <strong>Safari</strong></li>
          <li>Tap the <strong>Share</strong> button (box with arrow) at the bottom of the screen</li>
          <li>Scroll down and tap <strong>Add to Home Screen</strong></li>
          <li>Tap <strong>Add</strong>. The ClaudeBorne icon appears on your home screen</li>
        </ul>
        <IOSShareMockup />
        <h4>On Android</h4>
        <ul>
          <li>Open <strong>claudeborne.my</strong> in <strong>Chrome</strong></li>
          <li>Tap the <strong>three-dot menu</strong> in the top right</li>
          <li>Tap <strong>Add to Home Screen</strong> or <strong>Install App</strong></li>
          <li>Tap <strong>Install</strong></li>
        </ul>
        <AndroidInstallMockup />
        <Note>Use Safari on iPhone and Chrome on Android.</Note>
        <HomeScreenMockup />
      </div>
    ),
  },
  {
    id: 3, title: "App overview",
    Content: () => (
      <div className="htg-content" data-steps="">
        <p>The app has three main tabs and a toolbar.</p>
        <AppOverviewMockup />
        <h4>Main tabs</h4>
        <ul>
          <li><strong>Logbook</strong>: your month-by-month flight records. This is where you enter and edit individual sectors.</li>
          <li><strong>Flight Summary</strong>: has two views, Annual Overview (hours by month for the selected year) and Grand Total (hours by aircraft type for any period).</li>
          <li><strong>Play your story</strong>: once a year is over (from 1 January for the year before), the Annual Overview heading turns into a <strong>▶ Play your story</strong> button with CLICK TO PLAY under it. It plays your year as a film of about 80 seconds with music: a globe for your routes, longest and shortest flights and the countries you flew to, and moving numbers for your flights, hours, months, passengers and aircraft. Chapters with nothing to show are left out. Tap the right side or swipe left for the next chapter, tap the left side to go back, and hold to pause. The video is made on your own device while you watch, and <strong>Share video</strong> appears at the end (a moment later if you skipped ahead). It is kept on that device for 30 days and plays straight away next time; if your logbook or font changes, it is made again.</li>
          <li><strong>Compliance</strong>: tracks flight time limits, duty hour limits and takeoff/landing recency per aircraft type.</li>
        </ul>
        <h4>Toolbar</h4>
        <ul>
          <li><strong>↻ Sync</strong>: upload your data to the cloud, and refresh your linked Duty Log at the same time. The status chip shows the result.</li>
          <li><strong>Search</strong>: find any logged flight by airport, markings, captain, crew, or remarks (see Section 4).</li>
          <li><strong>⬡ Export / Import</strong>: export your logbook to Excel or PDF, or import from a previous Excel export.</li>
          <li><strong>⚙ Settings</strong>: profile, appearance, logbook options, and app help and updates. A badge appears if you have hidden columns.</li>
          <li><strong>⏻ Sign Out</strong>: sign out of your account.</li>
        </ul>
        <h4>Period selector</h4>
        <ul>
          <li>The month and year dropdowns (at the right end of the tabs row; under the title on a phone) control which month is shown in the Logbook tab</li>
          <li>The current month is selected by default on each login</li>
        </ul>
        <Tip>The status chip by the toolbar shows what is happening: SAVING then SAVED on your device when you edit, and PENDING (amber dot) until your edits reach the cloud. Tap it for the details, or tap a red FAILED to retry. Sync is separate: it pushes saved data to the cloud.</Tip>
      </div>
    ),
  },
  {
    id: 4, title: "Search",
    Content: () => (
      <div className="htg-content" data-steps="">
        <p>Search finds any flight already in your logbook.</p>
        <ul>
          <li>Tap <strong>Search</strong> in the toolbar</li>
          <li>Type an airport code, markings, captain, crew name, or remarks text. Results update as you type and cover every logged flight</li>
          <li>Results show 25 per page. Use the page numbers under the list to move between pages</li>
          <li>Use <strong>↑ / ↓</strong> to move between results (this also moves across pages), <strong>Enter</strong> to jump straight to that flight's month, <strong>Esc</strong> to close (on a phone or iPad, tap a result to jump. The keyboard hides when you scroll the list or change page)</li>
        </ul>
        <SearchMockup />
      </div>
    ),
  },
  {
    id: 5, title: "The logbook",
    Content: () => (
      <div className="htg-content" data-steps="">
        <p>The Logbook tab shows all flight sectors for the selected month. Each row is one sector. Tap any cell to start editing.</p>
        <LogbookTableMockup />
        <h4>Sectors, Calendar and Map views</h4>
        <ul>
          <li>Use the <strong>SECTORS | CALENDAR | MAP</strong> switch above the table. Sectors is where you enter and edit your flights.</li>
          <li>The calendar is view only: each day shows its sectors as colour-coded chips on a 24 h UTC timeline, with the route listed below. A sector that lands the next day runs across both days.</li>
          <li>The total hours at the top right of a day are for the sectors that land that day.</li>
          <li>Tap a chip or route to jump to that sector in Sectors. The week can start on Monday or Sunday in Settings → Logbook.</li>
          <li>The map shows where you flew in the selected <strong>MONTH</strong> or <strong>YEAR</strong>, or between any two dates with <strong>RANGE</strong> (set FROM and TO). Press play to fly the sectors one at a time in the order you logged them, or drag the timeline to step through them. Each bar on the timeline is one sector, and a taller bar is a longer flight (hover to see the route and time).</li>
          <li>Longer flights play for longer. The countdown under the route shows how much time is left, and it recalculates when you change the period or the speed. Tap the speed button for a slider from 0.25× to 2×. Tap the crosshair to make the camera follow the aircraft, and the small arrow beside it to choose the camera: Cinematic (close for take-off and landing, wide in between), Chase (stays close on the aircraft) or Tail Cam (flies behind the aircraft over a 3D globe with terrain).</li>
          <li>Tap an airport or route to list its flights, then tap one to open it in Sectors.</li>
          <li>With no signal, the map uses the World map from Settings → Offline maps if you downloaded it. Otherwise it shows a simple outline of the countries.</li>
          <li>Tap the <strong>download</strong> button next to the crosshair to export the map. Pick a FROM / TO range (it starts as the period on the map), choose Image, PDF or Interactive, optionally include stats, then tap <strong>Export</strong> to download it.</li>
        </ul>
        <h4>Adding a flight</h4>
        <ul>
          <li>Navigate to the correct month using the period selector</li>
          <li>Tap an empty row and fill in the columns from left to right</li>
          <li>The day/night split and TOTAL fill in on their own once STD, STA, DEP and ARR are set</li>
          <li>To add more rows, tap <strong>✚ ADD SECTOR</strong> at the bottom of the table</li>
        </ul>
        <h4>Column guide</h4>
        <ul>
          <li><strong>Date</strong>: day of the month (e.g. 15)</li>
          <li><strong>Type</strong>: aircraft type (e.g. B737-8, ATR72-600)</li>
          <li><strong>Markings</strong>: aircraft registration (e.g. 9M-XXX)</li>
          <li><strong>Captain</strong>: captain's name, or SELF if you were the captain</li>
          <li><strong>H.O.C</strong>: Holder Operating Capacity, your legal role for this sector</li>
          <li><strong>P.F.</strong>: Pilot Flying checkbox. Tick it if you were the handling pilot</li>
          <li><strong>DEP / ARR</strong>: ICAO codes for departure and arrival airports</li>
          <li><strong>STD / STA</strong>: scheduled departure and arrival in UTC. Accepts HH:MM or HHMM. On phones the numeric keypad opens and a colon is inserted as you type (type 0830 and it becomes 08:30)</li>
          <li><strong>☀ Day / ☾ Night columns</strong>: auto-calculated; broken into P1, P1 U/S, and P2</li>
          <li><strong>Total</strong>: auto-calculated sum of all day and night columns</li>
        </ul>
        <h4>Navigating &amp; managing rows</h4>
        <ul>
          <li>Press <strong>Tab</strong> or <strong>Enter</strong> to move to the next cell</li>
          <li>Tap the <strong>row number</strong> to open remarks &amp; the AUTOLAND checkbox. The colour shows the state: grey none, gold remarks, purple autoland, magenta both</li>
          <li>Use <strong>✕</strong> on any row to delete it</li>
        </ul>
        <h4>Holder Operating Capacity (H.O.C)</h4>
        <p>Your role decides which column the flight hours go into. The badge colour changes with the selection.</p>
        <HOCMockup />
        <Tip>You can hide columns you don't use via Settings → Appearance. Hidden columns leave a narrow stub in the header. Click the stub to restore them.</Tip>
      </div>
    ),
  },
  {
    id: 6, title: "Remarks",
    Content: () => (
      <div className="htg-content" data-steps="">
        <p>Each row has a remarks panel for free-text notes and autoland flagging. Tap the row number in the <strong>#</strong> column to open it. The number changes colour and gets underlined when remarks or an autoland flag are recorded.</p>
        <NumberColumnMockup />
        <h4>Adding remarks</h4>
        <ul>
          <li>Tap the row number in the <strong>#</strong> column for the sector you want to annotate</li>
          <li>Type your notes. There's no length limit</li>
          <li>Tick <strong>AUTOLAND</strong> if you flew an autoland on this sector</li>
          <li>Tap <strong>SAVE REMARKS</strong> to confirm, or <strong>CANCEL</strong> to discard changes</li>
          <li>To delete remarks, open the panel, clear the text, untick AUTOLAND if set, then save</li>
        </ul>
        <RemarksPanelMockup />
        <h4>Row number colour states</h4>
        <ul>
          <li><strong style={{ color: "var(--cb-ink-dim)" }}>Slate</strong>: no remarks, no autoland</li>
          <li><strong style={{ color: "var(--cb-warn)" }}>Gold</strong>: remarks entered, no autoland</li>
          <li><strong style={{ color: "#a855f7" }}>Purple</strong>: autoland flagged, no remarks text</li>
          <li><strong style={{ color: "#ec4899" }}>Magenta</strong>: both remarks and autoland</li>
        </ul>
        <Tip>Ticked autolands appear in the autoland log on the Compliance tab.</Tip>
      </div>
    ),
  },
  {
    id: 7, title: "Day / night calculation",
    Content: () => (
      <div className="htg-content" data-steps="">
        <p>The app splits your block time into day and night from your STD, STA and airport codes, so you don't have to work it out.</p>
        <h4>Methods</h4>
        <ul>
          <li><strong>Fixed bands</strong>: Night is 11:30 to 23:30 UTC everywhere, in every season.</li>
          <li><strong>Dynamic</strong>: Night is counted whenever the sun is below civil twilight (−6°), tracked minute by minute along the great-circle route between your DEP and ARR airports. A sector that lands into sunrise logs only the part before sunrise as night.</li>
        </ul>
        <h4>How to change the method</h4>
        <ul>
          <li>Go to <strong>Settings → Logbook</strong></li>
          <li>Under <strong>Day / night</strong>, choose a <strong>Method</strong></li>
        </ul>
        <DayNightSettingMockup />
        <Note>Dynamic needs valid ICAO codes for both airports. If only the arrival is missing, day and night are worked out from the departure airport. If the departure is missing, that sector uses Fixed bands.</Note>
        <DayNightSplitMockup />
      </div>
    ),
  },
  {
    id: 8, title: "Cloud sync",
    Content: () => (
      <div className="htg-content" data-steps="">
        <p>Your flights save to your device as you type. Use the Sync button to back up to the cloud and keep your devices matching.</p>
        <h4>To sync</h4>
        <ul>
          <li>When you sign in or reload, the app checks the cloud for newer data from another device. It never uploads by itself</li>
          <li>Uploading is manual. Tap the <strong>↻ Sync</strong> icon in the toolbar whenever you want to push new entries to the cloud. The chip shows PENDING until you do, even after a reload</li>
          <li>The chip shows SYNCING, then UPDATED when both the upload and the Duty Log check worked. If one failed it shows FAILED with a green icon for what worked and a red one for what did not</li>
        </ul>
        <SyncStatusMockup />
        <h4>Using on multiple devices</h4>
        <ul>
          <li>Sign in with the same account on each device</li>
          <li>Tap Sync on the second device to pull the latest cloud data down</li>
          <li>Sync before you switch devices so you don't get conflicts</li>
        </ul>
        <h4>If a sync conflict is detected</h4>
        <ul>
          <li>A prompt appears asking you to choose between <strong>Keep Local</strong> and <strong>Keep Cloud</strong></li>
          <li>Both options show entry counts and timestamps to help you decide</li>
          <li>The version you keep overwrites the other, and you can't undo that</li>
        </ul>
        <SyncConflictMockup />
        <Tip>The app also checks for a new version about every 30 minutes. When one is ready, a banner asks you to refresh. That's about the app itself, not your flight data.</Tip>
      </div>
    ),
  },
  {
    id: 9, title: "Export & import",
    Content: () => (
      <div className="htg-content" data-steps="">
        <p>ClaudeBorne eLogBook exports your logbook to Excel (.xlsx) or to a printable PDF.</p>
        <h4>To export</h4>
        <ul>
          <li>Tap the <strong>⬡ Export / Import</strong> icon in the toolbar</li>
          <li>Use the <strong>Format</strong> toggle to choose <strong>Excel</strong> or <strong>PDF</strong></li>
        </ul>
        <h4>Excel</h4>
        <ul>
          <li><strong>All flights</strong> (the default) exports every flight in your logbook</li>
          <li>To export a specific period, choose <strong>Date range</strong>, then set the <strong>From</strong> and <strong>To</strong> dates</li>
          <li>Tap <strong>Export Excel</strong>. The .xlsx file downloads to your device</li>
        </ul>
        <ExportModalMockup format="xlsx" />
        <h4>PDF</h4>
        <ul>
          <li>Choose the <strong>Paper size</strong> (A4 or US Letter) and the <strong>Orientation</strong> (Landscape or Portrait). It starts on A4 landscape</li>
          <li>Tap <strong>Export PDF</strong>. The PDF always covers your whole logbook, so it has no date range</li>
        </ul>
        <ExportModalMockup format="pdf" />
        <h4>What's in the Excel file</h4>
        <ul>
          <li><strong>Profile</strong>: your pilot details (name, licence, airline)</li>
          <li><strong>Carry Forward</strong>: your pre-app hours by aircraft type</li>
          <li><strong>Flights</strong>: all flight entries in the exported range</li>
          <li><strong>Summary</strong>: monthly hour totals across all categories</li>
        </ul>
        <ExcelSheetsMockup />
        <h4>What's in the PDF</h4>
        <ul>
          <li><strong>Cover</strong>: your name, licence, operator and the dates your logbook covers</li>
          <li><strong>Profile</strong>: your pilot details, your pre-app hours by aircraft type (carry forward), an hours summary, and a certification box to sign and date. With many aircraft types it continues on a second page</li>
          <li><strong>One page per month</strong>: each page starts with the previous total and ends with the total for the page and the grand total. A busy month continues on the next page, and each page carries its own totals</li>
          <li>On the month pages, a flight where you were pilot flying shows its capacity (P1, P2 or P1 U/S) in <strong>bold and underlined</strong>. The legend is at the foot of each page</li>
        </ul>
        <Tip>Print the PDF and sign the certification on the profile page. Long captain names and remarks shrink or wrap to fit, and are shortened with … only when they still don't fit.</Tip>
        <h4>Importing data</h4>
        <ul>
          <li>Tap the <strong>Import</strong> tab in the same window</li>
          <li>Select a .xlsx file previously exported from ClaudeBorne eLogBook</li>
          <li>Review the import preview (valid rows and errors)</li>
          <li>Tap <strong>Import</strong>, then answer the three warnings. The file <strong>replaces your whole logbook</strong>: flights that aren't in the file are deleted</li>
          <li>Back up first (<strong>Backup</strong> tab). After the last warning there are a few seconds to press <strong>Cancel</strong></li>
        </ul>
        <Note>You can only import Excel files exported from ClaudeBorne eLogBook. PDF exports are for printing and filing, and files from other logbook apps aren't supported.</Note>
      </div>
    ),
  },
  {
    id: 10, title: "Carry forward hours",
    Content: () => (
      <div className="htg-content" data-steps="">
        <p>Carry forward hours are the flight hours you logged before you started using ClaudeBorne eLogBook. Add them so your grand totals and lifetime hours are right.</p>
        <h4>Setting up carry forward hours</h4>
        <ul>
          <li>Go to <strong>Settings → Logbook</strong></li>
          <li>Scroll down to the <strong>Carry-forward hours</strong> section</li>
          <li>Tap <strong>+ Add Aircraft Type</strong></li>
          <li>Enter the aircraft type and your previous hours for each category (Day P1, Day P1 U/S, Day P2, Night P1, Night P1 U/S, Night P2)</li>
          <li>Add a separate entry for each aircraft type you have prior hours on</li>
        </ul>
        <CarryForwardMockup />
        <Note>Don't include hours for flights that are already in this logbook. Carry forward hours don't count towards the flight time limits.</Note>
        <Tip>Carry forward hours are added to your logged hours in the Flight Summary tab and the grand total. They don't appear as rows in the Logbook.</Tip>
      </div>
    ),
  },
  {
    id: 11, title: "Settings",
    Content: () => (
      <div className="htg-content" data-steps="">
        <p>Open Settings with the <strong>⚙ Settings</strong> icon in the toolbar to manage your pilot profile, display, offline maps and app behaviour. The tabs are down the left (a column of icons on a phone); the chosen tab's settings show on the right. Changes save as you go, and <strong>Restore defaults</strong> at the bottom of Appearance and Logbook puts that tab back as it came (it asks first).</p>
        <SettingsMockup />
        <h4>Profile</h4>
        <ul>
          <li>Update your full name, date of birth, staff ID, licence number, licence type, airline, home base, and default rank</li>
          <li>Set defaults for aircraft type, markings, and captain name. These pre-fill new rows automatically</li>
        </ul>
        <h4>Appearance</h4>
        <ul>
          <li><strong>Accent colour</strong>: choose from 5 presets (ClaudeBorne gradient, Emerald, Gold, Rose and Violet)</li>
          <li><strong>Font</strong>: JetBrains Mono, IBM Plex Mono, Roboto Mono, Space Mono, or Courier New</li>
          <li><strong>Table density</strong>: Compact or Relaxed row spacing, and Narrow or Wide columns</li>
          <li><strong>Column visibility</strong>: hide columns you don't need. Hidden columns leave a narrow stub in the header; click the stub to restore them</li>
        </ul>
        <h4>Logbook</h4>
        <ul>
          <li>Manage <strong>Carry Forward Hours</strong> per aircraft type (see Section 10)</li>
          <li><strong>Day/Night calculation method</strong>: Fixed bands or Dynamic (see Section 7)</li>
          <li><strong>Duty buffers</strong>: pre-flight and post-flight time added around each sector for cumulative duty (FTL) calculations. Toggle off to set duty = flight time exactly</li>
          <li><strong>Duty Log Link</strong>: enter a sync code from the companion Duty Log app (Duty Log → Backup) to pull in crew and remarks automatically. It matches sectors by date and departure/arrival and is read-only, so it never overwrites your own entries</li>
          <li><strong>Date format</strong> and <strong>rows per page</strong> defaults</li>
        </ul>
        <h4>Offline maps</h4>
        <ul>
          <li>Download the <strong>World map</strong> to keep a detailed map on this device, so the Map view works without a signal. The app shows its size before you start, and you can pause and continue a download</li>
          <li>Add the optional <strong>World terrain</strong> if you want hills and mountains in Tail Cam offline. Without it the ground looks flat</li>
          <li>Download on Wi-Fi well before a trip</li>
          <li>When a newer map is available the app tells you when it opens, a dot shows on <strong>Settings</strong>, and the pack shows <strong>New version</strong>. Tap <strong>Update</strong> on Wi-Fi: the old map can't be used offline until the update finishes</li>
          <li>Use <strong>Check files</strong> if a map looks wrong, and <strong>Remove</strong> to free the space (it asks you to tap twice)</li>
          <li>iOS may clear stored maps if you don't open the app for a long time. Open the app now and then, and check this page before a trip. <strong>About → Storage</strong> shows whether your device agreed to keep your data and maps</li>
        </ul>
        <h4>About</h4>
        <ul>
          <li>Open this guide</li>
          <li>Send feedback or report a bug</li>
          <li>See the changelog and check for updates</li>
        </ul>
        <h4>Deleting your account</h4>
        <ul>
          <li>Go to <strong>Settings → Profile → Account</strong></li>
          <li>Tap <strong>Delete Account</strong></li>
          <li>You must re-enter your password or re-confirm with Google before anything is deleted</li>
          <li>If you cancel the authentication prompt, nothing is deleted</li>
        </ul>
        <DangerZoneMockup />
      </div>
    ),
  },
];

// ── Modal ─────────────────────────────────────────────────────────────────────


export default function HowToGuideModal({ open, onClose, version }) {
  const [active, setActive] = useState(0);
  const { mounted, closing } = useExitAnim(open);
  useScrollLock(mounted);

  // back to the first chapter on opening, during render so the last one never shows first
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) { setWasOpen(open); if (open) setActive(0); }

  useEscClose(open, onClose);

  if (!mounted) return null;

  const { icon, title, Content } = SECTIONS[active];
  const vLabel = (version || "").toUpperCase();
  const exitCls = closing ? " elb-closing" : "";

  return (
    <div
      className={"elb-fade" + exitCls}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", backdropFilter: "blur(3px)", zIndex: 2200, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <ChamferFrame className={"elb-pop" + exitCls} face="var(--cb-surface-0)" style={{ width: "100%", maxWidth: 860, height: "90vh" }}>

        {/* Header */}
        <div style={{
          display: "flex", alignItems: "flex-start", justifyContent: "space-between", padding: "14px 20px",
          borderBottom: `1px solid ${BDR}`, background: "linear-gradient(180deg, color-mix(in srgb, var(--cb-accent) 4%, transparent), transparent)", flexShrink: 0,
        }}>
          <div>
            <div style={{ fontSize: 10, letterSpacing: "0.2em", color: MINT, marginBottom: 4, fontFamily: F, textTransform: "uppercase" }}>
              // guide{vLabel ? ` · ${vLabel}` : ""}
            </div>
            <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, letterSpacing: "0.03em", color: "var(--cb-ink)" }}>How-to guide</div>
          </div>
          <button
            onClick={onClose}
            style={{ background: "transparent", border: `1px solid ${BDR}`, color: DIM, cursor: "pointer", width: 28, height: 28, fontSize: 16, lineHeight: 1, transition: "color 0.12s, border-color 0.12s" }}
            onMouseEnter={e => { e.currentTarget.style.color = MINT; e.currentTarget.style.borderColor = MINT; }}
            onMouseLeave={e => { e.currentTarget.style.color = DIM; e.currentTarget.style.borderColor = BDR; }}
          >✕</button>
        </div>

        {/* Phone-only chapter picker (the sidebar is hidden at this width) */}
        <Select
          className="htg-select"
          value={active}
          onChange={setActive}
          aria-label="Chapter"
          style={{ margin: "10px 16px 0", padding: "8px 10px", background: "color-mix(in srgb, var(--cb-accent) 7%, transparent)", border: `1px solid ${A}`, borderRadius: 0, color: A, fontSize: 12, letterSpacing: "0.08em", fontFamily: F }}
          options={SECTIONS.map((s, i) => ({ value: i, label: s.title }))}
        />

        {/* Body */}
        <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>

          {/* Sidebar */}
          <div className="htg-side" style={{ width: 210, borderRight: `1px solid ${BDR}`, overflowY: "auto", overscrollBehavior: "contain", flexShrink: 0 }}>
            {SECTIONS.map((s, i) => (
              <button
                key={s.id}
                onClick={() => setActive(i)}
                style={{
                  display: "flex", alignItems: "center", gap: 10,
                  width: "100%", padding: "11px 16px",
                  background: active === i ? "color-mix(in srgb, var(--cb-accent) 7%, transparent)" : "transparent",
                  borderLeft: `3px solid ${active === i ? A : "transparent"}`,
                  border: "none", borderBottom: `1px solid var(--cb-line)`,
                  color: active === i ? A : MUT,
                  cursor: "pointer", textAlign: "left",
                  fontSize: 11, letterSpacing: "0.08em", fontFamily: F,
                  transition: "all 0.12s",
                }}
              >
                <span>{s.title}</span>
              </button>
            ))}
          </div>

          {/* Content */}
          <div className="htg-pane" style={{ flex: 1, overflowY: "auto", overscrollBehavior: "contain", padding: "24px 28px" }}>
            <PageSwitch inWindow pageKey={active}>
              <div style={{ fontSize: 12, letterSpacing: "0.14em", color: A, fontWeight: 700, marginBottom: 18, textTransform: "uppercase", fontFamily: F }}>
                {title}
              </div>
              <Content />
            </PageSwitch>
          </div>
        </div>

        {/* Footer */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 20px", borderTop: `1px solid ${BDR}`, flexShrink: 0 }}>
          <button
            onClick={() => setActive(p => Math.max(0, p - 1))}
            disabled={active === 0}
            style={{ background: "transparent", border: `1px solid ${BDR}`, borderRadius: 0, color: active === 0 ? BDR : DIM, padding: "5px 14px", cursor: active === 0 ? "default" : "pointer", fontSize: 11, letterSpacing: "0.08em", fontFamily: F }}
          >← PREV</button>
          <span style={{ fontSize: 10, color: DIM, letterSpacing: "0.1em", fontFamily: F }}>{active + 1} / {SECTIONS.length}</span>
          <button
            onClick={() => active === SECTIONS.length - 1 ? onClose() : setActive(p => p + 1)}
            style={{ background: active === SECTIONS.length - 1 ? "color-mix(in srgb, var(--cb-accent) 10%, transparent)" : "transparent", border: `1px solid ${active === SECTIONS.length - 1 ? A : BDR}`, borderRadius: 0, color: active === SECTIONS.length - 1 ? A : DIM, padding: "5px 14px", cursor: "pointer", fontSize: 11, letterSpacing: "0.08em", fontFamily: F }}
          >{active === SECTIONS.length - 1 ? "FINISH ✓" : "NEXT →"}</button>
        </div>
      </ChamferFrame>

      <style>{`
        .htg-content { text-align: left; }
        .htg-content p { margin: 0 0 14px; line-height: 1.75; font-size: 13px; color: var(--cb-ink); font-family: var(--cb-font-mono); }
        .htg-content h4 { font-size: 10px; letter-spacing: 0.16em; color: var(--elb-accent, #3FE0C5); font-weight: 700; text-transform: uppercase; margin: 22px 0 8px; font-family: var(--cb-font-mono); }
        .htg-content ul { margin: 0 0 10px; padding-left: 20px; }
        .htg-content li { margin-bottom: 7px; line-height: 1.65; font-size: 13px; color: var(--cb-ink); font-family: var(--cb-font-mono); }
        .htg-content strong { color: var(--cb-ink); font-weight: 600; }
        .htg-select { display: none; }
        @media (max-width: 560px) {
          .htg-side { display: none; }
          .htg-select { display: block; }
          .htg-pane { padding: 16px !important; min-width: 0; }
        }
      `}</style>
    </div>
  );
}
