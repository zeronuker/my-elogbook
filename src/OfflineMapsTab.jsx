import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SettingsSection, SettingsRow, SettingsNote, Switch } from "@brand/SettingsWindow";
import * as packs from "./offlinePacks";
import { formatBytes } from "./offlinePacksCore";

// The Settings → Offline maps tab: download, pause, check and remove the map and terrain packs (src/offlinePacks.js does the work).

const PACKS = [
  { id: "map", heading: "Map", title: "World map", blurb: "Roads, borders and place names for flying offline." },
  { id: "terrain", heading: "Terrain (optional)", title: "World terrain", blurb: "Hills and mountains in Tail Cam. Without it, the ground looks flat." },
];
const CHIPS = {   // status -> [text, colour class]
  none: ["Not downloaded", ""], partial: ["Paused", ""], downloading: ["Downloading", "acc"], verifying: ["Checking", "acc"],
  ready: ["Ready", "ok"], update: ["New version", "warn"], damaged: ["Damaged", "danger"],
};
const niceDate = v => (v && /^\d{8}$/.test(v) ? new Date(Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6))).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : v || "");
const pct = s => (s.total ? Math.min(100, Math.floor((s.bytes / s.total) * 100)) : 0);

export default function OfflineMapsTab() {
  const state = useSyncExternalStore(packs.subscribe, packs.getState);
  const [space, setSpace] = useState(null);   // { left, kept }
  const [debug, setDebug] = useState(() => localStorage.getItem("elb_map_debug") === "1");
  const busy = packs.PACK_IDS.some(id => state[id].status === "downloading" || state[id].status === "verifying");
  const used = packs.PACK_IDS.reduce((sum, id) => sum + (state[id].status === "none" ? 0 : state[id].bytes), 0);

  useEffect(() => { packs.refresh(); }, []);
  useEffect(() => {   // re-read after every download, check or removal
    if (!navigator.storage?.estimate) return;
    Promise.all([navigator.storage.estimate(), navigator.storage.persisted?.() ?? false])
      .then(([e, kept]) => setSpace({ left: Math.max(0, (e.quota || 0) - (e.usage || 0)), kept }));
  }, [busy, state.map.status, state.terrain.status]);

  if (!packs.supported()) {
    return <SettingsSection title="Storage"><SettingsRow hint="This browser can't keep maps on the device. Try Safari 16 or later, or Chrome." full /></SettingsSection>;
  }
  return (
    <>
      <style>{css}</style>
      <SettingsSection title="Storage">
        <SettingsRow label="Used by maps"><span className="om-val">{used ? formatBytes(used) : "0 MB"}</span></SettingsRow>
        <SettingsRow label="Space left" hint="The most this app can store on the device."><span className="om-val">{space ? formatBytes(space.left) : "…"}</span></SettingsRow>
        <SettingsRow label="Kept safe" hint={space?.kept ? "Your device agreed not to clear them." : "We'll ask when you download."}>
          <span className={"om-chip" + (space?.kept ? " ok" : "")}>{space?.kept ? "Yes" : "Not yet"}</span>
        </SettingsRow>
        <SettingsNote>iOS may clear these files if you don't open the app for a long time. We'll tell you if that happens. Without a map, places you looked at recently are kept for 30 days.</SettingsNote>
      </SettingsSection>
      {PACKS.map(p => <Pack key={p.id} {...p} s={state[p.id]} otherBusy={busy && state[p.id].status !== "downloading" && state[p.id].status !== "verifying"} />)}
      <SettingsSection title="Diagnostics">
        <Switch label="Show map diagnostics" on={debug} onChange={v => { setDebug(v); localStorage.setItem("elb_map_debug", v ? "1" : "0"); }} />
        <SettingsNote>A small box on the map showing how tiles are loading. It starts the next time you open the Map.</SettingsNote>
      </SettingsSection>
    </>
  );
}

function Pack({ id, heading, title, blurb, s, otherBusy }) {
  const [armed, setArmed] = useState(false);   // Remove asks for a second tap
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const remove = () => {
    if (!armed) { setArmed(true); timer.current = setTimeout(() => setArmed(false), 3000); return; }
    clearTimeout(timer.current); setArmed(false); packs.remove(id);
  };
  const size = formatBytes(s.size);
  const [chipText, chipClass] = CHIPS[s.status] || CHIPS.none;
  const removeBtn = <button type="button" className="cbs-btn danger" onClick={remove}>{armed ? "Tap again to remove" : "Remove"}</button>;
  const install = label => <button type="button" className="cbs-btn primary" onClick={() => packs.install(id)} disabled={otherBusy}>{label}</button>;
  const working = s.status === "downloading" || s.status === "verifying";

  // a failed download keeps what it has, so the message sits above the Continue button
  const problem = s.error ? (s.status === "partial" && !/damaged/.test(s.error) ? `Download stopped (${s.error}). Tap Continue to try again.` : s.error) : s.status === "damaged" ? "This download is damaged. Download it again to fix it." : null;

  return (
    <SettingsSection title={heading}>
      <div className="om-pack">
        <div className="om-top">
          <div><div className="cbs-lab">{title}</div><div className="cbs-hint">{blurb}</div></div>
          <span className={"om-chip " + chipClass}>{chipText}</span>
        </div>
        <div key={s.status + (problem ? "!" : "")} className="om-body">
          {problem && <div className="om-banner danger" role="alert">{problem}</div>}
          {s.status === "update" && <div className="om-banner">New version available. You have {niceDate(s.version)}. It won't work offline while it updates.</div>}
          {(working || s.status === "partial") && (
            <>
              <div className={"om-bar" + (working ? " live" : "")}><i style={{ width: pct(s) + "%" }} /></div>
              <div className="om-prog">
                <span>{s.status === "verifying" ? "Checking files" : `${s.status === "partial" ? "Paused · " : ""}${formatBytes(s.bytes)} of ${formatBytes(s.total)}`}</span>
                <span>{pct(s)}%</span>
              </div>
            </>
          )}
          {s.status === "ready" && <div className="om-prog"><span>Installed · {niceDate(s.version)}</span><span>{size}</span></div>}
          <div className="om-btns">
            {s.status === "none" && install(`Download · ${size}`)}
            {s.status === "partial" && <>{install("Continue")}{removeBtn}</>}
            {s.status === "downloading" && <button type="button" className="cbs-btn" onClick={packs.cancel}>Pause</button>}
            {s.status === "ready" && <><button type="button" className="cbs-btn" onClick={() => packs.verify(id)} disabled={otherBusy}>Check files</button>{removeBtn}</>}
            {s.status === "update" && <>{install(`Update · ${size}`)}{removeBtn}</>}
            {s.status === "damaged" && <>{install(`Download again · ${size}`)}{removeBtn}</>}
          </div>
          {s.status === "none" && !problem && <div className="om-note">{otherBusy ? "Waiting for the other download to finish." : `Needs ${size} of space.`}</div>}
          {s.status === "downloading" && <div className="om-note">Safe to leave this screen. If it stops, tap Continue.</div>}
        </div>
      </div>
    </SettingsSection>
  );
}

const css = `
  .cbs .om-val { font-family: var(--cb-font-mono); font-size: 12px; letter-spacing: 0.06em; color: var(--cb-ink-2); }
  .cbs .om-pack { padding: 12px 0 4px; }
  .cbs .om-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
  .cbs .om-body { animation: cb-fade-in var(--cbs-dur, 260ms) var(--cb-ease) both; }
  .cbs .om-chip { flex-shrink: 0; font-family: var(--cb-font-mono); font-size: 10px; letter-spacing: 0.16em; text-transform: uppercase; padding: 4px 9px;
    border: 1px solid var(--cb-line-2); border-radius: var(--cb-radius-sm); color: var(--cb-ink-dim); white-space: nowrap; }
  .cbs .om-chip.ok { color: var(--cb-ok); border-color: var(--cb-ok); background: color-mix(in srgb, var(--cb-ok) 10%, transparent); }
  .cbs .om-chip.warn { color: var(--cb-warn); border-color: var(--cb-warn); background: color-mix(in srgb, var(--cb-warn) 10%, transparent); }
  .cbs .om-chip.danger { color: var(--cb-danger); border-color: var(--cb-danger); background: color-mix(in srgb, var(--cb-danger) 10%, transparent); }
  .cbs .om-chip.acc { color: var(--cbs-acc); border-color: var(--cbs-acc); background: color-mix(in srgb, var(--cbs-acc) 10%, transparent); }
  .cbs .om-bar { margin-top: 14px; height: 6px; background: var(--cb-surface-3); overflow: hidden; }
  .cbs .om-bar i { display: block; height: 100%; background: var(--cb-grad); transition: width var(--cbs-dur, 260ms) var(--cb-ease); }
  .cbs .om-bar.live i { position: relative; }
  .cbs .om-bar.live i::after { content: ""; position: absolute; inset: 0; width: 40%; background: linear-gradient(90deg, transparent, rgba(255,255,255,0.35), transparent); animation: om-sweep 1.6s linear infinite; }
  @keyframes om-sweep { from { transform: translateX(-100%); } to { transform: translateX(260%); } }
  html[data-reduce-motion="true"] .cbs .om-bar.live i::after { display: none; }
  @media (prefers-reduced-motion: reduce) { .cbs .om-bar.live i::after { display: none; } }
  .cbs .om-prog { display: flex; justify-content: space-between; gap: 12px; margin-top: 8px; font-family: var(--cb-font-mono); font-size: 11px; letter-spacing: 0.08em; color: var(--cb-ink-2); }
  .cbs .om-btns { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
  .cbs .om-btns:empty { display: none; }
  .cbs .om-banner { margin-top: 12px; padding: 10px 12px 10px 14px; border-left: 2px solid var(--cb-warn); background: color-mix(in srgb, var(--cb-warn) 9%, var(--cb-surface-2)); font-size: 12.5px; line-height: 1.5; color: var(--cb-ink-2); }
  .cbs .om-banner.danger { border-left-color: var(--cb-danger); background: color-mix(in srgb, var(--cb-danger) 9%, var(--cb-surface-2)); }
  .cbs .om-note { margin-top: 10px; font-size: 12.5px; line-height: 1.5; color: var(--cb-ink-dim); }
  @container (max-width: 470px) { .cbs .om-btns .cbs-btn { flex: 1; } .cbs .om-top { flex-direction: column; gap: 8px; } }
`;
