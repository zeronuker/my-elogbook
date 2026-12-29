import { useState } from "react";
import ChamferFrame from "@brand/ChamferFrame";
import { db } from "./firebase";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { CHANGELOG } from "./changelog";
import { currentVersion } from "@brand/Changelog";
import { useExitAnim } from "./useExitAnim";
import { useTransitionAnim } from "./useTransitionAnim";
import AutoTextarea from "./AutoTextarea";
import { useEscClose } from "./useEscClose";
import { useScrollLock } from "./useScrollLock";

// ════════════════════════════════════════════════════════════════════
//  FeedbackModal — in-app bug report / feature request → Firestore
// ════════════════════════════════════════════════════════════════════

const APP_VERSION = currentVersion(CHANGELOG);
const RATE_LIMIT_MS = 60_000;
const LS_KEY = "elb_last_feedback_at";
const getLastFeedbackAt = () => parseInt(localStorage.getItem(LS_KEY) || "0", 10);
const setLastFeedbackAt = () => localStorage.setItem(LS_KEY, String(Date.now()));

// ── Google Form dual-write (fire-and-forget) ─────────────────────────────────
const GF_URL = "https://docs.google.com/forms/d/e/1FAIpQLSdUR2dmIbFXxalz29VkWfHZbIJlJq7sHHjZwZvm1741OCsgzA/formResponse";
const GF_FIELDS = {
  type:    "entry.1726619161",
  subject: "entry.1516881691",
  message: "entry.1999386103",
  version: "entry.247546104",
  email:   "entry.1988935079",
};

function submitToGoogleForm({ type, subject, message, version, email }) {
  const body = new URLSearchParams();
  body.append(GF_FIELDS.type,    type);
  body.append(GF_FIELDS.subject, subject);
  body.append(GF_FIELDS.message, message);
  body.append(GF_FIELDS.version, version);
  body.append(GF_FIELDS.email,   email || "not signed in");
  return fetch(GF_URL, { method: "POST", mode: "no-cors", body }); // rejects only when it could not be sent at all
}

const css = `
  .fb-backdrop, .fb-modal {
    --cb-mint: var(--cb-accent);
    --cb-font-display: 'Tourney', system-ui, sans-serif;
  }
  .fb-backdrop {
    position: fixed; inset: 0;
    background: rgba(0,0,0,0.45);
    backdrop-filter: blur(3px);
    z-index: 4000;
    display: flex; align-items: center; justify-content: center;
    padding: 20px;
    font-family: var(--elb-font, 'Courier New', monospace);
  }
  .fb-modal {
    width: 100%; max-width: 480px;
    max-height: 90vh;
  }
  .fb-head {
    padding: 14px 22px;
    border-bottom: 1px solid var(--elb-border, #1a3050);
    background: linear-gradient(180deg, color-mix(in srgb, var(--cb-accent) 4%, transparent), transparent);
    display: flex; align-items: flex-start; justify-content: space-between;
    gap: 12px;
    flex-shrink: 0;
  }
  .fb-eyebrow {
    font-size: 10px; letter-spacing: 0.12em;
    color: var(--cb-mint);
    text-transform: uppercase; margin-bottom: 4px;
  }
  .fb-title {
    font-family: var(--cb-font-display);
    font-size: 17px; font-weight: 700; letter-spacing: 0.03em;
    color: var(--elb-text, #e8eaf6); margin: 0;
  }
  .fb-close {
    background: none; border: 1px solid var(--elb-border, #1a3050); cursor: pointer;
    color: var(--elb-text-dim, #8899aa);
    font-size: 16px; line-height: 1; width: 28px; height: 28px;
    border-radius: 0; flex-shrink: 0;
    transition: color 0.12s, border-color 0.12s;
  }
  .fb-close:hover { color: var(--cb-mint); border-color: var(--cb-mint); }
  .fb-body {
    padding: 20px 22px;
    overflow-y: auto; overscroll-behavior: contain; flex: 1 1 auto; min-height: 0;
    display: flex; flex-direction: column; gap: 16px;
  }
  .fb-field { display: flex; flex-direction: column; gap: 6px; }
  .fb-label {
    font-size: 10px; letter-spacing: 0.1em;
    color: var(--elb-text, #e8eaf6); text-transform: uppercase;
  }
  .fb-type-row { display: flex; gap: 8px; }
  .fb-type-btn {
    flex: 1; padding: 8px 10px;
    background: var(--elb-bg3, #0d1322);
    border: 1px solid var(--elb-border, #1a3050);
    border-radius: 0; cursor: pointer;
    color: var(--elb-text-dim, #8899aa);
    font-family: var(--elb-font, 'Courier New', monospace);
    font-size: 12px; letter-spacing: 0.06em;
    text-align: center; transition: all 0.15s;
    text-transform: uppercase;
  }
  .fb-type-btn:hover {
    border-color: var(--cb-mint);
    color: var(--elb-text, #e8eaf6);
  }
  .fb-type-btn.active {
    border-color: var(--cb-mint);
    color: var(--cb-mint);
    background: color-mix(in srgb, var(--cb-accent) 7%, transparent);
  }
  .fb-textarea {
    background: var(--elb-bg3, #0d1322);
    border: 1px solid var(--elb-border, #1a3050);
    border-radius: 0;
    color: var(--elb-text, #e8eaf6);
    font-family: var(--elb-font, 'Courier New', monospace);
    font-size: 13px;
    padding: 10px 12px;
    width: 100%; box-sizing: border-box;
    line-height: 1.5;
    outline: none;
    transition: border-color 0.15s;
  }
  .fb-textarea:focus { border-color: var(--cb-mint); }
  .fb-textarea::placeholder { color: var(--elb-text-dim, #8899aa); opacity: 0.6; }
  .fb-hint {
    font-size: 11px; color: var(--elb-text-dim, #8899aa);
    opacity: 0.7; letter-spacing: 0.02em;
  }
  .fb-foot {
    padding: 14px 22px;
    border-top: 1px solid var(--elb-border, #1a3050);
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    flex-shrink: 0;
  }
  .fb-meta {
    font-size: 10px; color: var(--elb-text-dim, #8899aa);
    opacity: 0.6; letter-spacing: 0.04em;
  }
  .fb-btn-row { display: flex; gap: 8px; }
  .fb-btn {
    padding: 8px 18px;
    font-family: var(--elb-font, 'Courier New', monospace);
    font-size: 12px; letter-spacing: 0.08em;
    text-transform: uppercase; border-radius: 0;
    cursor: pointer; border: 1px solid transparent;
    transition: all 0.15s;
  }
  .fb-btn-cancel {
    background: transparent;
    border-color: var(--elb-border, #1a3050);
    color: var(--elb-text-dim, #8899aa);
  }
  .fb-btn-cancel:hover {
    border-color: var(--cb-mint);
    color: var(--cb-mint);
  }
  .fb-btn-submit {
    background-image: linear-gradient(135deg, var(--cb-accent), #3B8DFF);
    color: var(--cb-surface-0); border-color: transparent;
    font-weight: 700;
  }
  .fb-btn-submit:hover { filter: brightness(1.1); }
  .fb-btn-submit:disabled { opacity: 0.4; cursor: not-allowed; }
  .fb-success {
    padding: 32px 22px;
    display: flex; flex-direction: column;
    align-items: center; justify-content: center;
    gap: 12px; text-align: center;
  }
  .fb-success-icon { font-size: 36px; }
  .fb-success-title {
    font-size: 14px; font-weight: 700;
    letter-spacing: 0.1em; color: var(--cb-mint);
    text-transform: uppercase;
  }
  .fb-success-sub {
    font-size: 12px; color: var(--elb-text-dim, #8899aa);
    letter-spacing: 0.04em;
  }
  .fb-error {
    font-size: 11px; color: #f87171;
    letter-spacing: 0.04em;
  }

  /* Phones: the 3 type buttons share the row in equal thirds (labels wrap);
     footer stacks so SUBMIT stays inside the window. */
  @media (max-width: 520px) {
    .fb-backdrop { padding: 12px; }
    .fb-head, .fb-body, .fb-foot { padding-left: 16px; padding-right: 16px; }
    .fb-type-row { gap: 6px; }
    .fb-type-btn {
      flex: 1 1 0; min-width: 0; padding: 8px 4px; font-size: 11px; letter-spacing: 0.03em;
      display: flex !important; flex-direction: column; align-items: center; justify-content: center; gap: 2px !important;
    }
    .fb-type-btn span { white-space: normal !important; }
    .fb-foot { flex-direction: column; align-items: stretch; gap: 10px; }
    .fb-btn-row { justify-content: flex-end; }
  }
`;

const TYPE_ORDER = ["bug", "feature", "general"];

export default function FeedbackModal({ open, onClose, type: initialType = "bug", user, animStyle }) {
  const [type, setType]           = useState(initialType);
  const [description, setDesc]    = useState("");
  const [steps, setSteps]         = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError]         = useState("");

  const { mounted, closing } = useExitAnim(open);
  useScrollLock(mounted);
  const typeAnim = useTransitionAnim(type, TYPE_ORDER, animStyle);
  useEscClose(open, onClose);

  // Reset the form each time the modal opens. Done on open (not on close) so
  // the form doesn't visibly clear while the exit animation is still playing.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setType(initialType);
      setDesc("");
      setSteps("");
      setSubmitting(false);
      setSubmitted(false);
      setError("");
    }
  }

  if (!mounted) return null;

  const exitCls = closing ? " elb-closing" : "";
  const handleClose = onClose;

  const handleSubmit = async () => {
    if (!description.trim()) return;
    const cooldownRemaining = RATE_LIMIT_MS - (Date.now() - getLastFeedbackAt());
    if (cooldownRemaining > 0) {
      setError(`Wait ${Math.ceil(cooldownRemaining / 1000)}s before sending another.`);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const typeLabel = type === "bug" ? "Bug Report" : type === "feature" ? "Feature Request" : "General Feedback";
      const fullMessage = steps.trim()
        ? `${description.trim()}\n\nSteps to reproduce:\n${steps.trim()}`
        : description.trim();

      const form = {
        type:    typeLabel,
        subject: `${typeLabel} ${APP_VERSION}`,
        message: fullMessage,
        version: APP_VERSION,
        email:   user?.email || "",
      };

      if (user?.isGuest) {
        // The database only accepts signed-in users, so the Google Form is a guest's one route: wait for it.
        await submitToGoogleForm(form);
      } else {
        // Primary write → Firestore
        await addDoc(collection(db, "feedback"), {
          type,
          description: description.trim(),
          steps: steps.trim() || null,
          uid: user?.uid || null,
          email: user?.email || null,
          version: APP_VERSION,
          timestamp: serverTimestamp(),
        });

        // Secondary write → Google Form (fire-and-forget, no-cors)
        submitToGoogleForm(form).catch(() => {});
      }

      setLastFeedbackAt();
      setSubmitted(true);
    } catch (err) {
      console.error("Feedback submit error:", err);
      setError("That didn't send. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const typeLabel = type === "bug" ? "Bug Report" : type === "feature" ? "Feature Request" : "General Feedback";

  return (
    <>
      <style>{css}</style>
      <div className={"fb-backdrop elb-fade" + exitCls} onClick={handleClose}>
        <ChamferFrame className={"fb-modal elb-pop" + exitCls} role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>

          {/* HEAD */}
          <header className="fb-head">
            <div>
              <div className="fb-eyebrow">// feedback</div>
              <h2 className="fb-title">{submitted ? "Submitted" : typeLabel}</h2>
            </div>
            <button className="fb-close" onClick={handleClose} aria-label="Close">✕</button>
          </header>

          {submitted ? (
            /* SUCCESS STATE */
            <div className="fb-success elb-fade">
              <span className="fb-success-icon">✓</span>
              <div className="fb-success-title">Thank you!</div>
              <div className="fb-success-sub">
                We got your {type === "bug" ? "bug report" : type === "feature" ? "feature request" : "message"}.<br />
                We read every submission and will get back to you if we need more.
              </div>
              <button className="fb-btn fb-btn-submit" style={{ marginTop: 8 }} onClick={handleClose}>
                Close
              </button>
            </div>
          ) : (
            <>
              {/* FORM */}
              <div className="fb-body">

                {/* Type selector */}
                <div className="fb-field">
                  <div className="fb-label">Type</div>
                  <div className="fb-type-row">
                    <button
                      className={`fb-type-btn ${type === "bug" ? "active" : ""}`}
                      onClick={() => setType("bug")}
                    >
                      Bug Report
                    </button>
                    <button
                      className={`fb-type-btn ${type === "feature" ? "active" : ""}`}
                      onClick={() => setType("feature")}
                      style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 4 }}
                    >
                      <span style={{ whiteSpace: "nowrap" }}>Feature Request</span>
                    </button>
                    <button
                      className={`fb-type-btn ${type === "general" ? "active" : ""}`}
                      onClick={() => setType("general")}
                    >
                      General
                    </button>
                  </div>
                </div>

                {/* Fields below the selector re-play the transition when the type changes */}
                <div key={type} className={typeAnim.className} style={{ ...typeAnim.style, display: "flex", flexDirection: "column", gap: 16 }}>

                {/* Description */}
                <div className="fb-field">
                  <div className="fb-label">
                    {type === "bug" ? "What went wrong?" : type === "feature" ? "What would you like?" : "Your message"}
                  </div>
                  <AutoTextarea
                    className="fb-textarea"
                    rows={4}
                    placeholder={
                      type === "bug"
                        ? "What happened, and what did you expect..."
                        : type === "feature"
                        ? "What would you like the app to do..."
                        : "Type your message..."
                    }
                    value={description}
                    onChange={e => setDesc(e.target.value)}
                  />
                </div>

                {/* Steps (bug only) */}
                {type === "bug" && (
                  <div className="fb-field">
                    <div className="fb-label">Steps to reproduce <span style={{ opacity: 0.5 }}>(optional)</span></div>
                    <AutoTextarea
                      className="fb-textarea"
                      rows={3}
                      placeholder={"1. Go to...\n2. Click...\n3. See error"}
                      value={steps}
                      onChange={e => setSteps(e.target.value)}
                    />
                  </div>
                )}
                </div>

                {error && <div className="fb-error elb-fade">{error}</div>}
              </div>

              {/* FOOTER */}
              <footer className="fb-foot">
                <div className="fb-meta">
                  {user?.email || "Not signed in"} · {APP_VERSION}
                </div>
                <div className="fb-btn-row">
                  <button className="fb-btn fb-btn-cancel" onClick={handleClose}>Cancel</button>
                  <button
                    className="fb-btn fb-btn-submit"
                    onClick={handleSubmit}
                    disabled={!description.trim() || submitting}
                  >
                    {submitting ? "Sending..." : "Submit"}
                  </button>
                </div>
              </footer>
            </>
          )}

        </ChamferFrame>
      </div>
    </>
  );
}
