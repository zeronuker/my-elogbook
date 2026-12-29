import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ChamferFrame from "@brand/ChamferFrame";
import { Seg } from "@brand/SettingsWindow";
import { useExitAnim } from "./useExitAnim";
import { useEscClose } from "./useEscClose";
import { useScrollLock } from "./useScrollLock";
import { useTransitionAnim } from "./useTransitionAnim";
import { TERMS, PRIVACY } from "./legalText";

const LANGS = ["en", "ms"];
const Z = 2300; // above Settings (2090) and the how-to guide (2200)

// The reading window for the Terms and the Privacy Notice: the kit's Settings window look (.cbs-*),
// so it is full screen on a phone and animates like Settings.  `doc` is "terms", "privacy" or null.
export default function LegalModal({ doc, onClose, animStyle }) {
  const { mounted, closing, payload } = useExitAnim(!!doc, doc);
  useScrollLock(mounted);
  useEscClose(!!doc, onClose);
  if (!mounted) return null;
  return createPortal(<LegalWindow doc={payload} closing={closing} onClose={onClose} animStyle={animStyle} />, document.body);
}

function LegalWindow({ doc, closing, onClose, animStyle }) {
  const [lang, setLang] = useState("en");
  const frame = useRef(null);
  const anim = useTransitionAnim(lang, LANGS, animStyle);
  const text = doc === "privacy" ? PRIVACY[lang] : TERMS;

  useEffect(() => {
    const before = document.activeElement;
    frame.current?.focus({ preventScroll: true });
    return () => before?.focus?.();
  }, []);

  // Keys stop here: Settings, which may be open underneath, must not act on them.
  const onKeyDown = (e) => {
    e.stopPropagation();
    if (e.key === "Escape") { onClose(); return; }
    if (e.key !== "Tab") return;
    const els = [...frame.current.querySelectorAll("button, [tabindex='0']")];
    const first = els[0], last = els[els.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === frame.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const exit = closing ? " is-closing" : "";
  const dur = { "--cbs-dur": "var(--elb-dur, 260ms)" };
  return (
    <>
      <div className={"cbs-scrim" + exit} style={{ zIndex: Z, ...dur }} onClick={onClose} />
      <ChamferFrame ref={frame} role="dialog" aria-modal="true" aria-label={text.title} tabIndex={-1} onKeyDown={onKeyDown}
        className={"cbs legal" + exit} style={{ zIndex: Z + 1, ...dur }}>
        <header className="cbs-head">
          <div className="cbs-title"><h2>{text.title}</h2><div>{text.date}</div></div>
          <button type="button" className="cbs-x" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>
        {doc === "privacy" && (
          <div className="legal-lang">
            <Seg label="Language" value={lang} onChange={setLang}
              options={[{ value: "en", label: "English" }, { value: "ms", label: "Bahasa Malaysia" }]} />
          </div>
        )}
        <div className="cbs-pane" tabIndex={0} key={lang}>
          <div className={"cbs-pane-in " + (anim.className || "")} style={anim.style} lang={doc === "privacy" ? lang : "en"}>
            {text.intro && <p>{text.intro}</p>}
            {text.sections.map(([heading, blocks]) => (
              <section key={heading}>
                <h3>{heading}</h3>
                {blocks.map((b, i) => typeof b === "string" ? <p key={i}>{b}</p> : (
                  <ul key={i}>
                    {b.ul.map((item, j) => <li key={j}>{Array.isArray(item) ? <><strong>{item[0]}</strong> {item[1]}</> : item}</li>)}
                  </ul>
                ))}
              </section>
            ))}
          </div>
        </div>
      </ChamferFrame>
      <style>{`
        .legal .cbs-title h2 { line-height: 1.2; }
        .legal .legal-lang { flex-shrink: 0; padding: 12px 22px 0; }
        .legal .legal-lang .cbs-seg { display: flex; }
        .legal .legal-lang .cbs-seg button { flex: 1; }
        .legal .cbs-pane-in { padding-top: 14px; font-size: 13.5px; line-height: 1.65; color: var(--cbs-ink-2); }
        .legal h3 { margin: 18px 0 6px; font: 700 13px var(--cb-font-mono); letter-spacing: 0.04em; color: var(--cbs-ink); }
        .legal p { margin: 0 0 10px; }
        .legal ul { margin: 0 0 10px; padding-left: 20px; }
        .legal li { margin-bottom: 6px; }
        .legal strong { color: var(--cbs-ink); }
      `}</style>
    </>
  );
}
