import { useEffect, useRef, useState } from "react";
import ChamferFrame from "@brand/ChamferFrame";
import DrawnLoader from "@brand/DrawnLoader";
import { calcTotal, parseHHMM, toHHMM } from "./logbookCalculations";
import { logbookFlights } from "./logbookRules";
import { useExitAnim, exitMs } from "./useExitAnim";
import { useEscClose } from "./useEscClose";

const mono = { fontFamily: "var(--cb-font-mono)" };
const body = { fontFamily: "var(--cb-font-body)", fontSize: 13, lineHeight: 1.6, color: "var(--cb-ink-2)" };
// the two buttons of "Delete this row?"; the safe one is wider than the red one (30 / 70)
const btn = { ...mono, minWidth: 0, fontSize: 10.5, padding: "5px 9px", borderRadius: 4, cursor: "pointer", boxShadow: "var(--elb-key)" };
const safeBtn = { ...btn, flex: "7 1 0", background: "var(--cb-surface-2)", border: "1px solid var(--cb-line-2)", color: "var(--cb-ink)" };
const dangerBtn = { ...btn, flex: "3 1 0", background: "var(--cb-danger)", border: "1px solid var(--cb-danger)", color: "#fff", fontWeight: 700 }; /* brand-ok: white on red, as on Delete row */

// not autoFocus: that scrolls a tall warning down to the button, hiding its title on a phone
const focusInPlace = (el) => el?.focus({ preventScroll: true });
const plural = (n) => `${n} ${n === 1 ? "flight" : "flights"}`;
const shortDate = (d) => d ? d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const CantUndo = () => (
  <span style={{ display: "block", textAlign: "center", color: "var(--cb-danger)", fontWeight: 800 }}>
    ⚠️ <u style={{ textTransform: "uppercase" }}>This can't be undone.</u> ⚠️
  </span>
);

function Totals({ title, sub, colour, data, method }) {
  const { flights, from, to } = logbookFlights(data);
  const mins = flights.reduce((sum, f) => sum + parseHHMM(calcTotal(f.row, method, f.year, f.monthIdx)), 0);
  return (
    <section style={{ flex: "1 1 240px", minWidth: 0, border: `1px solid ${colour}`, borderRadius: 4, background: "var(--cb-surface-0)", padding: 10 }}>
      <div style={{ ...mono, fontSize: 11, letterSpacing: "0.1em", fontWeight: 700, color: colour }}>{title}</div>
      <div style={{ ...mono, fontSize: 10, letterSpacing: "0.1em", color: "var(--cb-ink-dim)", marginTop: 2, marginBottom: 6 }}>{sub}</div>
      {[["Flights", flights.length], ["From", shortDate(from)], ["To", shortDate(to)], ["Flight hours", toHHMM(mins) || "00:00"]].map(([k, v]) => (
        <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 0", borderBottom: "1px dashed var(--cb-line)", fontSize: 12 }}>
          <span style={{ color: "var(--cb-ink-2)" }}>{k}</span><b style={mono}>{v}</b>
        </div>
      ))}
    </section>
  );
}

// Three warnings, then a 5 second countdown, before an import replaces the whole logbook.
// `current` and `incoming` are logbooks ({ "monthIdx-year": rows }). `onReplace` does the replacing and
// resolves to true when it worked; it runs only after 4 of the 5 seconds, so Cancel still stops it until then.
export default function ImportReplaceFlow({ open, current, incoming, method, errorCount, missingColumns, onCancel, onReplace, onDone }) {
  const [step, setStep] = useState(1);
  const [locked, setLocked] = useState(false); // the replacing has started, nothing left to cancel
  const { mounted, closing } = useExitAnim(open);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) { setWasOpen(open); if (open) { setStep(1); setLocked(false); } }

  const calls = useRef({});
  useEffect(() => { calls.current = { onReplace, onDone }; });
  useEffect(() => {
    if (!open || step !== 4) return;
    let replaced;
    const start = setTimeout(() => { setLocked(true); replaced = calls.current.onReplace(); }, 4000);
    const end = setTimeout(() => Promise.resolve(replaced).then(ok => calls.current.onDone(ok)), 5000);
    return () => { clearTimeout(start); clearTimeout(end); };
  }, [open, step]);

  useEscClose(open, locked ? null : onCancel);

  if (!mounted) return null;

  const cls = closing ? " elb-closing" : "";
  const incomingCount = logbookFlights(incoming).flights.length;
  const title = ["Replace your logbook?", "Back up first", "Are you sure?", "Replacing your logbook"][step - 1];
  const heading = { ...mono, fontSize: 13, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--cb-danger)", marginBottom: 12 };
  const strong = { color: "var(--cb-ink)" };

  return (
    <div className={"elb-fade" + cls} style={{ position: "fixed", inset: 0, background: "var(--cb-scrim)", zIndex: 3000, display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
      <style>{`
        .imf-btns{width:50%}
        .imf-btns.wide{min-width:425px}
        @media (max-width:560px){.imf-btns,.imf-btns.wide{width:100%;min-width:0}}
        @keyframes imf-fill{from{width:0}to{width:100%}}
      `}</style>
      <ChamferFrame key={step} className={"elb-pop" + cls} role="alertdialog" aria-modal="true" aria-label={title} color={step === 4 ? undefined : "var(--cb-danger)"} pad="0" style={{ width: "100%", maxWidth: step < 3 ? 660 : step === 3 ? 420 : 380 }}>
        <div style={{ padding: "20px 20px 18px", maxHeight: "82vh", overflowY: "auto", color: "var(--cb-ink)", textAlign: "left", fontFamily: "var(--cb-font-body)" }}>
          {step < 4 && <div style={heading}>⚠ {title}</div>}

          {step === 1 && (
            <>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                <Totals title="YOUR LOGBOOK" sub="WILL BE DELETED" colour="var(--cb-danger)" data={current} method={method} />
                <Totals title="IMPORT FILE" sub="WILL REPLACE IT" colour="var(--cb-accent)" data={incoming} method={method} />
              </div>
              {(errorCount > 0 || missingColumns.length > 0) && (
                <div style={{ ...body, color: "var(--cb-warn)", border: "1px solid var(--cb-warn)", borderRadius: 4, padding: "8px 10px", marginTop: 10 }}>
                  {errorCount > 0 && <div><b>{errorCount} {errorCount === 1 ? "row" : "rows"}</b> in the file can't be read and will not be imported.</div>}
                  {missingColumns.length > 0 && <div>Missing columns: <b>{missingColumns.join(", ")}</b>. These will be blank.</div>}
                </div>
              )}
              <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.45, marginTop: 14 }}>
                <CantUndo />
                Are you sure you want to replace your entire logbook data with the data on the import file?
              </div>
            </>
          )}

          {step === 2 && (
            <div style={body}>
              Save a copy of your current logbook before you replace it.
              <ol style={{ margin: "8px 0", paddingLeft: 20, color: "var(--cb-ink)" }}>
                <li>Press <b>Cancel</b>.</li>
                <li>Open the <b>Backup</b> tab.</li>
                <li>Press <b>Download .json</b> and keep the file.</li>
                <li>Go back to <b>Import</b> and press Import again.</li>
              </ol>
              To get your old logbook back: Backup tab, Restore from backup, choose that file.
            </div>
          )}

          {step === 3 && (
            <div style={body}>
              <b style={strong}>{plural(logbookFlights(current).flights.length)}</b> will be deleted and replaced with <b style={strong}>{plural(incomingCount)}</b> from the file.
              <div style={{ marginTop: 10, fontSize: 16 }}><CantUndo /></div>
            </div>
          )}

          {step === 4 ? (
            <div style={{ textAlign: "center" }}>
              <DrawnLoader art="sync" message="Replacing your logbook" />
              {exitMs() > 0 && (
                <div style={{ height: 4, borderRadius: 2, background: "var(--cb-surface-3)", overflow: "hidden", margin: "14px 0 0" }}>
                  <div style={{ height: "100%", background: "var(--cb-grad)", animation: "imf-fill 5s linear forwards" }} />
                </div>
              )}
              <div style={{ ...mono, fontSize: 11, color: "var(--cb-ink-dim)", margin: "8px 0 14px" }}>Keep the app open.</div>
              <div style={{ display: "flex" }}>
                <button type="button" className="elb-dlgbtn" ref={focusInPlace} disabled={locked} onClick={onCancel}
                  style={locked ? { ...safeBtn, opacity: 0.45, cursor: "default", boxShadow: "none" } : safeBtn}>Cancel</button>
              </div>
            </div>
          ) : (
            <div className={"imf-btns" + (step === 2 ? " wide" : "")} style={{ display: "flex", gap: 6, alignItems: "stretch", marginLeft: "auto", marginTop: 16 }}>
              <button type="button" className="elb-dlgbtn" ref={focusInPlace} onClick={onCancel} style={safeBtn}>{step === 2 ? "Cancel" : "No"}</button>
              <button type="button" className="elb-dlgbtn" onClick={() => setStep(step + 1)} style={dangerBtn}>
                {step === 2 ? <>I have backed up.<br />Proceed</> : "Yes"}
              </button>
            </div>
          )}
        </div>
      </ChamferFrame>
    </div>
  );
}
