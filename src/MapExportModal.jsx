import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ChamferFrame from "@brand/ChamferFrame";
import { getCoords } from "./airportCoords";
import { parseHHMM } from "./logbookCalculations";
import { collectSectors } from "./mapViewData";
import { useExitAnim } from "./useExitAnim";
import { useEscClose } from "./useEscClose";
import { useScrollLock } from "./useScrollLock";
import Select from "@brand/Select";
import DatePicker from "@brand/DatePicker";

// Export the map as an Image, a PDF or an Interactive file, for any range of dates. The dates start as the period the
// map shows. The file is drawn from the logbook data, not from the map on screen, so it works with any basemap and offline.

const THEME = {
  bg: "var(--elb-bg, #0a0d12)",
  bgInput: "var(--elb-bginput, #0b1828)",
  border: "var(--elb-border, #1e3a5f)",
  text: "var(--elb-txt, #ffffff)",
  textMuted: "var(--elb-txt-muted, #b8d6e5)",
};
const MINT = "#3FE0C5";
const MINT_LIGHT = "#0b8a78";  // readable on white
const FONT_DISPLAY = "'Tourney', system-ui, sans-serif";

const EXPORT_KINDS = [["image", "Image"], ["pdf", "PDF"], ["html", "Interactive"]];
const IMAGE_SIZE_OPTIONS = [["wide", "Wide 16:9"], ["square", "Square 1:1"], ["portrait", "Portrait 4:5"]];
const PAPER_OPTIONS = [["a4", "A4"], ["a3", "A3"], ["letter", "US Letter"]];
const ORIENT_OPTIONS = [["landscape", "Landscape"], ["portrait", "Portrait"]];
const pairOptions = pairs => pairs.map(([value, label]) => ({ value, label }));

// The flights the export draws, with day and night minutes from the logbook's own calculation.
function toExportFlights(sectors, computeFlightTimes) {
  const mins = (ft, keys) => keys.reduce((t, k) => t + parseHHMM(ft[k] || ""), 0);
  return sectors.map(s => {
    const ft = computeFlightTimes ? computeFlightTimes(s.row, s.year, s.month) : {};
    return {
      dep: s.dep, arr: s.arr, from: s.from, to: s.to, date: s.date, type: s.row.type,
      dayMins: mins(ft, ["dayP1", "dayP1US", "dayP2"]), nightMins: mins(ft, ["nightP1", "nightP1US", "nightP2"]),
    };
  });
}

export default function MapExportModal({ open, onClose, data, theme = "dark", from: periodFrom, to: periodTo, computeFlightTimes }) {
  const accent = theme === "light" ? MINT_LIGHT : MINT;
  const { mounted, closing } = useExitAnim(open);
  useScrollLock(mounted);
  useEscClose(open, onClose);
  const [dateFrom, setDateFrom] = useState(periodFrom);
  const [dateTo, setDateTo] = useState(periodTo);
  const [kind, setKind] = useState("image");
  const [imageSize, setImageSize] = useState("wide");
  const [paper, setPaper] = useState("a4");
  const [orient, setOrient] = useState("landscape");
  const [showStats, setShowStats] = useState(false);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  // Each time it opens, the dates start as the period the map is showing.
  useEffect(() => {
    if (!open) return;
    setDateFrom(periodFrom);
    setDateTo(periodTo);
    setError("");
  }, [open]);

  // Fields that come and go with the type animate only once the dialog is up, not as part of it opening.
  const settled = useRef(false);
  useEffect(() => { settled.current = mounted && !closing; }, [mounted, closing]);

  const sectors = useMemo(() => (mounted ? collectSectors(data, dateFrom, dateTo, getCoords).sectors : []), [mounted, data, dateFrom, dateTo]);

  if (!mounted) return null;

  const handleExport = async () => {
    setExporting(true);
    setError("");
    try {
      const { buildRouteMapFile, downloadBlob } = await import("./routeMapExport");
      const { blob, ext } = await buildRouteMapFile({ kind, flights: toExportFlights(sectors, computeFlightTimes), theme, showStats, size: imageSize, paper, orient });
      downloadBlob(blob, `route-map-${dateFrom}-to-${dateTo}.${ext}`);
    } catch (e) {
      setError(e?.message || "Export failed");
    } finally {
      setExporting(false);
    }
  };

  return createPortal(
    <div
      className={"elb-fade" + (closing ? " elb-closing" : "")}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", backdropFilter: "blur(3px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}
    >
      <ChamferFrame className={"elb-pop" + (closing ? " elb-closing" : "")} face={THEME.bg} role="dialog" aria-modal="true" aria-label="Export map" style={{
        width: "min(400px, 92vw)", maxHeight: "88vh", fontFamily: "'Courier New', monospace", textAlign: "left",
        colorScheme: theme === "light" ? "light" : "dark",
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderBottom: `1px solid ${THEME.border}`, background: "linear-gradient(180deg, rgba(63,224,197,0.04), transparent)" }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, letterSpacing: "0.03em", color: THEME.text }}>Export map</div>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{ background: "transparent", border: `1px solid ${THEME.border}`, color: THEME.textMuted, cursor: "pointer", width: 28, height: 28, fontSize: 16, lineHeight: 1, transition: "color 0.12s, border-color 0.12s" }}
            onMouseEnter={e => { e.currentTarget.style.color = accent; e.currentTarget.style.borderColor = accent; }}
            onMouseLeave={e => { e.currentTarget.style.color = THEME.textMuted; e.currentTarget.style.borderColor = THEME.border; }}
          >×</button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: 16, overflowY: "auto", overscrollBehavior: "contain" }}>
          <Field label="FROM"><DatePicker value={dateFrom} max={dateTo} onChange={setDateFrom} style={inputStyle} /></Field>
          <Field label="TO"><DatePicker value={dateTo} min={dateFrom} onChange={setDateTo} style={inputStyle} /></Field>
          <Field label="TYPE"><Select value={kind} onChange={setKind} aria-label="Export type" style={inputStyle} options={pairOptions(EXPORT_KINDS)} /></Field>
          <Collapse show={kind === "image"} animate={settled.current}>
            <Field label="SIZE"><Select value={imageSize} onChange={setImageSize} aria-label="Image size" style={inputStyle} options={pairOptions(IMAGE_SIZE_OPTIONS)} /></Field>
          </Collapse>
          <Collapse show={kind === "pdf"} animate={settled.current}>
            <Field label="PAPER"><Select value={paper} onChange={setPaper} aria-label="Paper size" style={inputStyle} options={pairOptions(PAPER_OPTIONS)} /></Field>
            <Field label="ORIENT."><Select value={orient} onChange={setOrient} aria-label="Orientation" style={inputStyle} options={pairOptions(ORIENT_OPTIONS)} /></Field>
          </Collapse>
          <label style={{ display: "flex", alignItems: "center", gap: 6, color: THEME.textMuted, fontSize: 11, cursor: "pointer" }}>
            <input type="checkbox" className="cbchk" checked={showStats} onChange={e => setShowStats(e.target.checked)} />
            Include stats
          </label>
          <div style={{ color: THEME.textMuted, fontSize: 11 }}>
            {sectors.length ? `${sectors.length} sector${sectors.length === 1 ? "" : "s"} in this range` : "No sectors in this range"}
          </div>
          {error && <span role="alert" style={{ color: "#ef4444", fontSize: 11 }}>{error}</span>}
          <button
            onClick={handleExport}
            disabled={exporting || !sectors.length}
            style={{ ...btnStyle, opacity: exporting || !sectors.length ? 0.5 : 1, cursor: exporting || !sectors.length ? "default" : "pointer" }}
          >
            {exporting ? "EXPORTING…" : "EXPORT"}
          </button>
        </div>
      </ChamferFrame>
    </div>,
    document.body
  );
}

// A group of fields that grows in and shrinks away (see .mx-collapse in mapView.css) as it comes and goes.
function Collapse({ show, animate, children }) {
  const { mounted, closing } = useExitAnim(show);
  const anim = useRef(false);
  if (!mounted) { anim.current = animate; return null; }   // read on the render where it appears, then kept for as long as it stays
  return (
    <div className={"mx-collapse" + (anim.current ? " mx-anim" : "") + (closing ? " elb-closing" : "")}>
      <div><div style={{ display: "flex", flexDirection: "column", gap: 12, paddingBottom: 12 }}>{children}</div></div>
    </div>
  );
}

// A labelled field: the label in a fixed column so the controls line up.
function Field({ label, children }) {
  return (
    <label style={{ display: "grid", gridTemplateColumns: "64px 1fr", alignItems: "center", gap: 8, minWidth: 0 }}>
      <span style={{ color: THEME.textMuted, fontSize: 11 }}>{label}</span>
      {children}
    </label>
  );
}

const inputStyle = {
  background: THEME.bgInput, border: `1px solid ${THEME.border}`, color: THEME.text, borderRadius: 0,
  fontSize: 12, padding: "4px 8px", lineHeight: "16px", fontFamily: "inherit", width: "100%", minWidth: 0, boxSizing: "border-box",
};

const btnStyle = {
  backgroundImage: `linear-gradient(135deg, ${MINT}, #3B8DFF)`, border: 0, borderRadius: 0, color: "#0a0d12",
  fontSize: 11, letterSpacing: "0.08em", padding: "9px 12px", fontWeight: 700, textTransform: "uppercase",
};
