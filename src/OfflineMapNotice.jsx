// Shown at app start, in one of two forms: the offline map was installed on this device and is now gone (iOS clears a web
// app's storage when the device runs low), or a newer map is on offer (once per map version). The online map works either
// way, so this only offers the way to Settings. (useMapUpdate.js drives the dots on Settings and its Offline maps tab.)
import { useEffect, useState, useSyncExternalStore } from "react";
import * as packs from "./offlinePacks";
import { formatBytes } from "./offlinePacksCore";
import { useExitAnim } from "./useExitAnim";

const SEEN_KEY = "elb_map_update_seen";   // the map version this notice already showed for

export default function OfflineMapNotice({ onOpen }) {
  const state = useSyncExternalStore(packs.subscribe, packs.getState);
  const [checked, setChecked] = useState(false);
  useEffect(() => { packs.refresh().then(() => setChecked(true)); }, []);
  const m = state.map;
  return (
    <>
      <style>{CSS}</style>
      <Notice show={checked && m.status === "none" && packs.wasInstalled()} tone="danger" title="Your offline map is gone."
        text="iOS may have cleared it. The online map still works." open="Download again" later="Not now" onOpen={onOpen} />
      <Notice show={checked && m.status === "update" && m.offered !== localStorage.getItem(SEEN_KEY)} tone="warn" title="New offline map available."
        text={`Update on Wi-Fi before your trip. It won't work offline while it updates. ${formatBytes(m.size)}.`} open="Open" later="Later"
        onOpen={onOpen} onClose={() => localStorage.setItem(SEEN_KEY, m.offered)} />
    </>
  );
}

function Notice({ show, tone, title, text, open, later, onOpen, onClose }) {
  const [hidden, setHidden] = useState(false);
  const ex = useExitAnim(show && !hidden);
  if (!ex.mounted) return null;
  const close = go => { setHidden(true); onClose?.(); if (go) onOpen(); };
  return (
    <div className={`omn omn--${tone} elb-fade` + (ex.closing ? " elb-closing" : "")} role="alert">
      <div className="omn-text"><b>{title}</b> {text}</div>
      <div className="omn-btns">
        <button type="button" className="cb-btn cb-btn--primary" onClick={() => close(true)}>{open}</button>
        <button type="button" className="cb-btn" onClick={() => close(false)}>{later}</button>
      </div>
    </div>
  );
}

const CSS = `
  .omn { position: fixed; z-index: 2500; left: 12px; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom)); max-width: 640px; margin: 0 auto;
    display: flex; align-items: center; gap: 12px; padding: 10px 14px; font-size: 13px; line-height: 1.5; color: var(--cb-ink-2);
    border-left: 2px solid var(--omn-c); background: color-mix(in srgb, var(--omn-c) 9%, var(--cb-surface-2)); box-shadow: var(--cb-sh1); }
  .omn--danger { --omn-c: var(--cb-danger); }
  .omn--warn { --omn-c: var(--cb-warn); }
  .omn-text { flex: 1; min-width: 0; }
  .omn-text b { color: var(--cb-ink); font-weight: 600; }
  .omn-btns { display: flex; gap: 8px; flex-shrink: 0; }
  .omn .cb-btn { font-family: inherit; font-size: 12px; padding: 7px 12px; color: var(--cb-ink); cursor: pointer; }
  .omn .cb-btn--primary { color: var(--cb-on-acc); }
  @media (max-width: 520px) { .omn { flex-direction: column; align-items: stretch; } .omn-btns .cb-btn { flex: 1; } }
`;
