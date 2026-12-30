import { useState, useEffect, useRef } from "react";
import { useExitAnim } from "./useExitAnim";

// Header status chip — ONE chip for everything the app does with your data. It only animates what is really
// happening: saving to the device, uploading to the cloud, checking the Duty Log, or the sync icon doing the last
// two together. Resting, it shows the last cloud sync time, or an amber dot + PENDING while saved edits have not
// reached the cloud. Tap it for the three real status lines (DEVICE / CLOUD / DUTY LOG); tap a red one to retry.
//
// `job`: null, or { k: "save" | "cloud" | "duty" | "both", st: "busy" | "ok" | "bad", parts? }.
//   For k "both" in the "bad" state, `parts` is [[ "cloud", failed? ], [ "duty", failed? ]] so the icon that
//   worked shows green on the left and the one that failed shows red next to the ✗.
// `rest`: { pending, time } for when there is no job.  `lines`: [{ name, color, text }] for the tap card.
const Svg = ({ children }) => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const ICON = {
  save: <Svg><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></Svg>,
  cloud: <Svg><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></Svg>,
  phone: <Svg><rect x="7" y="2" width="10" height="20" rx="2"/><line x1="11" y1="18" x2="13" y2="18"/></Svg>,
  duty: <Svg><rect x="4" y="3" width="16" height="18" rx="2"/><line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="12" y2="16"/></Svg>,
  sync: <Svg><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></Svg>,
};
const WORDS = {
  save:  { busy: "SAVING",   ok: "SAVED",   bad: "FAILED" },
  cloud: { busy: "SYNCING",  ok: "SYNCED",  bad: "FAILED" },
  duty:  { busy: "CHECKING", ok: "LINKED",  bad: "FAILED" },
  both:  { busy: "WORKING",  ok: "UPDATED", bad: "FAILED" },
};
const RED = "var(--cb-danger)", GREEN = "var(--cb-ok)", AMBER = "var(--cb-warn)", ORANGE = "#fb923c";

function iconsOf(job) {
  if (job.k !== "both") return ICON[job.k];
  if (job.st === "busy") return ICON.sync;
  if (job.st === "bad") {
    return [...job.parts].sort((a, b) => a[1] - b[1]).map(([k, failed]) => (
      <span key={k} style={{ display: "inline-flex", color: failed ? RED : GREEN }}>{ICON[k]}</span>
    ));
  }
  return <>{ICON.cloud}{ICON.duty}</>;
}

// `local`: there is no cloud to report on (guest mode), so the chip rests on "ON THIS DEVICE" and only ever shows saves.
export function SyncChip({ job, rest, lines, onRetry, local }) {
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState("right"); // which edge of the chip the tap card lines up with: the card must stay on screen
  const wrapRef = useRef(null);
  const card = useExitAnim(open); // keeps the card mounted while it fades out

  useEffect(() => {
    if (!open) return;
    const away = e => { if (!wrapRef.current?.contains(e.target)) setOpen(false); };
    const esc = e => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const bad = job?.st === "bad";
  const color = !job ? "var(--cb-ink-dim)" : bad ? RED : job.st === "ok" ? GREEN : job.k === "duty" ? ORANGE : "var(--cb-ink-2)";
  const mark = job?.st === "ok" ? "✓ " : bad ? "✗ " : "";
  const cls = !job ? "" : job.st === "ok" ? "elb-chip-pop" : job.st === "busy" ? (job.k === "both" ? "elb-sc-spin" : "elb-sc-pulse") : "";
  const label = job ? `${mark}${WORDS[job.k][job.st]}` : local ? "ON THIS DEVICE" : rest.pending ? "PENDING" : rest.time;

  return (
    <span ref={wrapRef} style={{ position: "relative", display: "inline-flex" }}>
      <button
        className={cls || undefined}
        aria-expanded={open}
        aria-label={`${local ? "Save" : "Sync"} status: ${label}`}
        onClick={() => {
          setSide(wrapRef.current.getBoundingClientRect().right - 270 < 8 ? "left" : "right"); // phones: the chip sits at the left edge
          if (bad) { onRetry?.(job); setOpen(true); } else setOpen(o => !o);
        }}
        style={{
          display: "flex", alignItems: "center", gap: 5, whiteSpace: "nowrap", minHeight: 24, // same height in every state, so the header never shifts
          background: "none", border: "none", padding: "4px 2px", fontFamily: "inherit", cursor: "pointer",
          fontSize: 11, letterSpacing: "0.08em", fontWeight: job && job.st !== "busy" ? 700 : 400,
          color, transition: "color var(--elb-dur, 200ms) ease",
        }}
      >
        <span style={{ display: "inline-flex", gap: 3 }}>{job ? iconsOf(job) : local ? ICON.phone : ICON.cloud}</span>
        {!job && !local && rest.pending && <i aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", background: AMBER, boxShadow: `0 0 6px ${AMBER}` }} />}
        <span className="elb-chip-words">{label}</span>
      </button>
      {card.mounted && (
        <div className={card.closing ? "elb-fade elb-closing" : "elb-fade"} role="status" style={{
          position: "absolute", [side]: 0, top: "calc(100% + 6px)", zIndex: 40, minWidth: 250, display: "flex", flexDirection: "column", gap: 8,
          background: "var(--cb-surface-2)", border: "1px solid var(--cb-line-2)", borderRadius: "var(--cb-radius-sm)", padding: "10px 12px",
          boxShadow: "var(--cb-sh2)", fontSize: 11, letterSpacing: "0.04em", color: "var(--cb-ink-2)", whiteSpace: "nowrap",
        }}>
          {lines.map(l => (
            <div key={l.name} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ minWidth: 66, color: "var(--cb-ink-dim)", letterSpacing: "0.1em" }}>{l.name}</span>
              <i aria-hidden="true" style={{ width: 7, height: 7, borderRadius: "50%", flex: "none", background: l.color }} />
              {l.text}
            </div>
          ))}
        </div>
      )}
    </span>
  );
}

export const TabLogbookIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="4" y="2" width="14" height="20" rx="1" fill="#dde6f0" stroke="#8a93a8" strokeWidth="0.6" />
    <polygon points="14,2 18,2 18,6" fill="#3FE0C5" />
    <line x1="7" y1="9" x2="15" y2="9" stroke="#8a93a8" strokeWidth="0.8" />
    <line x1="7" y1="12" x2="15" y2="12" stroke="#8a93a8" strokeWidth="0.8" />
    <g transform="rotate(-15 14 17)">
      <circle cx="14" cy="17" r="4.5" fill="none" stroke="#e24b4a" strokeWidth="1.6" />
      <polyline points="12,17 13.5,18.5 16.5,15" fill="none" stroke="#e24b4a" strokeWidth="1.6" strokeLinejoin="miter" />
    </g>
  </svg>
);

export const TabSummaryIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <line x1="3" y1="21" x2="21" y2="21" stroke="#5a7a9a" strokeWidth="0.8" />
    <polygon points="4,19 10,12 15,14 18,9 18,21 4,21" fill="#3B8DFF" opacity="0.28" />
    <polyline points="4,19 10,12 15,14 18,9" fill="none" stroke="#3FE0C5" strokeWidth="1.8" strokeLinejoin="miter" />
    <polygon points="18,6.5 20.5,9 18,11.5 15.5,9" fill="#FAC775" />
  </svg>
);

export const TabLimitsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="#1a2230" stroke="#4fc3f7" strokeWidth="1.2" />
    <line x1="6.70" y1="17.30" x2="5.64" y2="18.36" stroke="#22c55e" strokeWidth="1.6" />
    <line x1="4.5" y1="12" x2="3" y2="12" stroke="#22c55e" strokeWidth="1.6" />
    <line x1="6.70" y1="6.70" x2="5.64" y2="5.64" stroke="#22c55e" strokeWidth="1.6" />
    <line x1="12" y1="4.5" x2="12" y2="3" stroke="#22c55e" strokeWidth="1.6" />
    <line x1="17.30" y1="6.70" x2="18.36" y2="5.64" stroke="#f5c542" strokeWidth="1.6" />
    <line x1="19.5" y1="12" x2="21" y2="12" stroke="#f5c542" strokeWidth="1.6" />
    <line x1="17.30" y1="17.30" x2="18.36" y2="18.36" stroke="#ef4444" strokeWidth="1.6" />
    <line x1="12" y1="12" x2="17.3" y2="6.7" stroke="#ffffff" strokeWidth="1.6" />
    <circle cx="12" cy="12" r="1.5" fill="#ffffff" />
  </svg>
);
