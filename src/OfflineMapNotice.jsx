// Shown at app start when the offline map was installed on this device and is now gone (iOS clears a web app's storage
// when the device runs low). The online map still works, so this only offers the way back to Settings.
import { useEffect, useState, useSyncExternalStore } from "react";
import * as packs from "./offlinePacks";
import { useExitAnim } from "./useExitAnim";

export default function OfflineMapNotice({ onDownload }) {
  const state = useSyncExternalStore(packs.subscribe, packs.getState);
  const [checked, setChecked] = useState(false), [later, setLater] = useState(false);
  useEffect(() => { packs.refresh().then(() => setChecked(true)); }, []);
  const gone = checked && !later && state.map.status === "none" && packs.wasInstalled();
  const ex = useExitAnim(gone);
  if (!ex.mounted) return null;
  return (
    <>
      <style>{CSS}</style>
      <div className={"omn elb-fade" + (ex.closing ? " elb-closing" : "")} role="alert">
        <div className="omn-text"><b>Your offline map is gone.</b> iOS may have cleared it. The online map still works.</div>
        <div className="omn-btns">
          <button type="button" className="cb-btn cb-btn--primary" onClick={() => { setLater(true); onDownload(); }}>Download again</button>
          <button type="button" className="cb-btn" onClick={() => setLater(true)}>Not now</button>
        </div>
      </div>
    </>
  );
}

const CSS = `
  .omn { position: fixed; z-index: 2500; left: 12px; right: 12px; bottom: calc(12px + env(safe-area-inset-bottom)); max-width: 640px; margin: 0 auto;
    display: flex; align-items: center; gap: 12px; padding: 10px 14px; font-size: 13px; line-height: 1.5; color: var(--cb-ink-2);
    border-left: 2px solid var(--cb-danger); background: color-mix(in srgb, var(--cb-danger) 9%, var(--cb-surface-2)); box-shadow: var(--cb-sh1); }
  .omn-text { flex: 1; min-width: 0; }
  .omn-text b { color: var(--cb-ink); font-weight: 600; }
  .omn-btns { display: flex; gap: 8px; flex-shrink: 0; }
  .omn .cb-btn { font-family: inherit; font-size: 12px; padding: 7px 12px; color: var(--cb-ink); cursor: pointer; }
  .omn .cb-btn--primary { color: var(--cb-on-acc); }
  @media (max-width: 520px) { .omn { flex-direction: column; align-items: stretch; } .omn-btns .cb-btn { flex: 1; } }
`;
