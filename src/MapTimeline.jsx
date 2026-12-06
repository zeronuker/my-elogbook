import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MONTHS, parseHHMM } from "./logbookCalculations";
import { useExitAnim } from "./useExitAnim";

// The timeline under the Logbook map: play, speed, follow, a rail with one tick per sector, and a readout
// (date on a departure board, route typed in letter by letter).

const MON3 = MONTHS.map(m => m.slice(0, 3).toUpperCase());
const pad2 = n => String(n).padStart(2, "0");
const TICK_H = 32;   // height of the tallest bar; each bar's height shows how long its sector is
const hm = m => (m ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : "");
const PLANE = "M8 0L-2 -1.6L-3 -6L-5 -6L-4 -1.4L-8 -1.2L-9 -3L-10.5 -3L-9.5 0L-10.5 3L-9 3L-8 1.2L-4 1.4L-5 6L-3 6L-2 1.6Z";

// Split-flap readout: a cell rolls down to its new character whenever it changes.
function Flap({ text }) {
  const ref = useRef(null);
  useEffect(() => {
    const host = ref.current;
    const cs = host.children;
    while (cs.length > text.length) host.lastChild.remove();
    while (cs.length < text.length) { const c = document.createElement("span"); c.className = "c"; host.appendChild(c); }
    [...text].forEach((ch, i) => {
      const c = cs[i];
      c.classList.toggle("sp", ch === " ");
      if (c.dataset.v === ch) return;
      c.dataset.v = ch;
      c.querySelectorAll(".o").forEach(x => x.remove());
      const old = c.querySelector(".n");
      if (old) { old.className = "o"; setTimeout(() => old.remove(), 320); }
      const n = document.createElement("span");
      n.className = "n";
      n.textContent = ch.trim();
      c.appendChild(n);
    });
  }, [text]);
  return <div ref={ref} className="mv-flap" aria-label={text} />;
}

// Route readout. An outbound sector is typed left to right (departure, arrow, arrival). A return leg (the reverse of
// the sector before it) is typed right to left with a left arrow, so the airports stay where they were.
// While playing, the typing is squeezed to fit inside 80% of the sector; a sector too short to read (< 350 ms) just swaps.
function RouteReadout({ sector, avail }) {
  const ref = useRef(null);
  const availRef = useRef(avail);
  useEffect(() => { availRef.current = avail; }, [avail]);
  useEffect(() => {
    const host = ref.current, f = sector;
    const n = f ? f.dep.length + 1 + f.arr.length : 0, full = 450 + 130 * n;
    const instant = availRef.current < 350;
    const k = instant ? 0 : Math.min(1, availRef.current * 0.8 / full);
    host.querySelectorAll(".rt:not(.out)").forEach(o => {
      if (instant) { o.remove(); return; }
      o.style.setProperty("--k", k);
      o.classList.add("out");
      setTimeout(() => o.remove(), 470 * k);
    });
    if (!f) return;
    const rev = f.isReturn, a = rev ? f.arr : f.dep, b = rev ? f.dep : f.arr;
    const chars = [...a, rev ? "←" : "→", ...b];
    const r = document.createElement("span");
    r.className = instant ? "rt" : "rt in";
    r.style.setProperty("--k", k);
    chars.forEach((c, j) => {
      const t = document.createElement("i");
      t.textContent = c;
      if (j === a.length) t.className = "ar";
      t.style.animationDelay = instant ? "0ms" : `${k * (450 + (rev ? chars.length - 1 - j : j) * 130)}ms`;
      r.appendChild(t);
    });
    host.appendChild(r);
  }, [sector]);
  return <span ref={ref} className="mv-route" aria-live="polite" />;
}

// Time left to play, as a countdown: m:ss (h:mm:ss from an hour). Rounded up, so it never reads 0:00 while the last sector is still flying.
function clock(ms) {
  const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return h ? `${h}:${pad2(m)}:${pad2(s % 60)}` : `${m}:${pad2(s % 60)}`;
}
// Idle it shows what Play would run from here; while playing it counts down once a second.
function Eta({ getRemain, playing }) {
  const [txt, setTxt] = useState(() => clock(getRemain()));
  useEffect(() => {
    const tick = () => setTxt(clock(getRemain()));
    tick();
    if (!playing) return;
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [getRemain, playing]);
  return <span className="mv-eta" role="timer" aria-label={`Time left ${txt}`}>{txt}</span>;
}

// Playback speed runs from 0.25x to 2x on a log scale, so the notches (0.25, 0.5, 1, 2) sit evenly apart and any speed between them can be picked.
export const SPEED_MIN = 0.25, SPEED_MAX = 2;
const SPEED_NOTCHES = [0.25, 0.5, 1, 2];
const speedPos = v => Math.log2(v / SPEED_MIN);          // 0 at 0.25x, 3 at 2x
const speedAt = p => Math.round(SPEED_MIN * 2 ** p * 100) / 100;
const fmtSpeed = v => `${+v.toFixed(2)}×`;

const FOLLOW_MODES = [
  { id: "cruise", name: "Cinematic" },   // close for take-off and landing, wide in between
  { id: "close", name: "Chase" },        // stays close on the aircraft
  { id: "pov", name: "POV" },           // behind the aircraft on a tilted map
];

// A small panel above the bar. It fades in and out, and slides left if it would run past the bar's right edge.
function Pop({ open, className = "", label, children }) {
  const { mounted, closing } = useExitAnim(open);
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.marginLeft = "0px";
    const bar = el.closest(".mv-tl").getBoundingClientRect(), r = el.getBoundingClientRect();
    el.style.marginLeft = `${Math.min(0, bar.right - 8 - r.right)}px`;
  }, [mounted]);
  if (!mounted) return null;
  return <div ref={ref} className={`mv-pop elb-pop ${className}` + (closing ? " elb-closing" : "")} role="group" aria-label={label}>{children}</div>;
}

function SpeedPop({ open, speed, onSpeed }) {
  const kb = useRef(false);   // the notch pulls only a dragged thumb; arrow keys step off it freely
  const change = e => {
    const p = parseFloat(e.target.value), r = Math.round(p);
    onSpeed(speedAt(!kb.current && Math.abs(p - r) < 0.08 ? r : p));
  };
  return (
    <Pop open={open} className="speed" label="Playback speed">
      <div className="hd"><span>PLAYBACK SPEED</span><b>{fmtSpeed(speed)}</b></div>
      <div className="mv-spd-wrap">
        <input
          className="mv-spd" type="range" min={0} max={3} step={0.05} value={speedPos(speed)}
          onChange={change} onKeyDown={() => { kb.current = true; }} onPointerDown={() => { kb.current = false; }}
          aria-label="Playback speed" aria-valuetext={fmtSpeed(speed)}
        />
        {SPEED_NOTCHES.map(n => (
          <button key={n} type="button" className={"mv-notch" + (n === speed ? " on" : "")} style={{ "--at": speedPos(n) / 3 }} onClick={() => onSpeed(n)}>{fmtSpeed(n)}</button>
        ))}
      </div>
    </Pop>
  );
}

function FollowPop({ open, mode, onMode }) {
  return (
    <Pop open={open} className="follow" label="Camera">
      <div className="hd"><span>CAMERA</span></div>
      {FOLLOW_MODES.map(m => (
        <button key={m.id} type="button" className={"it" + (m.id === mode ? " sel" : "")} role="radio" aria-checked={m.id === mode} onClick={() => onMode(m.id)}>
          <span className="tick" aria-hidden="true">{m.id === mode ? "✓" : ""}</span>
          <b>{m.name}</b>
        </button>
      ))}
    </Pop>
  );
}

export default function MapTimeline({ sectors, cut, playing, speed, follow, followMode, scope, avail, getRemain, onExport, onPlay, onSpeed, onFollow, onFollowMode, onScrub }) {
  const total = sectors.length;
  const [open, setOpen] = useState(null);   // which panel is up: "speed", "follow" or none
  const [hov, setHov] = useState(null);      // the sector under the pointer on the rail

  // Block time of each sector (STD to STA, or the logged total when there are no times). Bar height is its square root, so short hops stay visible beside long-haul.
  const mins = useMemo(() => sectors.map(s => {
    const { std, sta, total: logged } = s.row;
    const d = std && sta ? (parseHHMM(sta) - parseHHMM(std) + 1440) % 1440 : 0;
    return d || parseHHMM(logged || "");
  }), [sectors]);
  const heights = useMemo(() => {
    const top = Math.sqrt(mins.reduce((a, m) => Math.max(a, m), 1));
    return mins.map(m => Math.max(3, Math.round(TICK_H * Math.sqrt(m) / top)));
  }, [mins]);
  useEffect(() => {
    if (!open) return;
    const away = e => { if (!e.target.closest(".mv-host")) setOpen(null); };
    const esc = e => { if (e.key === "Escape") setOpen(null); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const toggle = k => setOpen(o => (o === k ? null : k));
  const frac = total ? cut / total : 0;

  // Period labels under the rail (day numbers in a month, month names in a year), thinned so they never touch.
  const labels = useMemo(() => {
    const out = [];
    let last = -1;
    const multiYear = scope === "range" && sectors.length > 0 && sectors[0].year !== sectors[sectors.length - 1].year;
    sectors.forEach((s, i) => {
      const p = sectors[i - 1];
      if (p && (scope === "month" ? p.day === s.day : p.month === s.month && p.year === s.year)) return;
      const at = (i + 0.5) / sectors.length;
      if (last >= 0 && at - last < 0.05) return;
      last = at;
      // a range can run past a year: the first label and every January carry the year
      const yr = multiYear && (!out.length || s.month === 0) ? ` ${String(s.year).slice(2)}` : "";
      out.push({ at, i: i + 1, text: scope === "month" ? pad2(s.day) : MON3[s.month] + yr });
    });
    return out;
  }, [sectors, scope]);

  const cur = cut > 0 ? sectors[cut - 1] : null;
  const shown = cur || sectors[0];
  const date = !total ? "NO FLIGHTS" : `${pad2(shown.day)} ${MON3[shown.month]} ${shown.year}`;

  return (
    <div className={"mv-tl" + (total ? "" : " off")}>
      <button className="mv-btn sq play" onClick={onPlay} aria-label={playing ? "Pause timeline" : "Play timeline"}>
        {playing
          ? <svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true"><path d="M1 1h3.5v12H1zM7.5 1H11v12H7.5z" fill="currentColor" /></svg>
          : <svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true"><path d="M1 1l10 6-10 6z" fill="currentColor" /></svg>}
      </button>
      <div className="mv-host">
        <button className={"mv-btn spd" + (open === "speed" ? " on" : "")} onClick={() => toggle("speed")} aria-expanded={open === "speed"} aria-label={`Playback speed ${fmtSpeed(speed)}`} title="Playback speed">{fmtSpeed(speed)}</button>
        <SpeedPop open={open === "speed"} speed={speed} onSpeed={onSpeed} />
      </div>
      <div className="mv-host mv-split">
        <button className={"mv-btn sq" + (follow ? " on" : "")} onClick={onFollow} aria-pressed={follow} aria-label="Follow the aircraft" title="Follow the aircraft">
          <svg width="16" height="16" viewBox="-8 -8 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
            <circle r="4.2" /><path d="M0-8V-5M0 5V8M-8 0H-5M5 0H8" /><circle r="1" fill="currentColor" stroke="none" />
          </svg>
        </button>
        <button className={"mv-btn caret" + (follow || open === "follow" ? " on" : "")} onClick={() => toggle("follow")} aria-expanded={open === "follow"} aria-label="Camera" title="Camera">
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M1 7l4-4 4 4" /></svg>
        </button>
        <FollowPop open={open === "follow"} mode={followMode} onMode={onFollowMode} />
      </div>
      <button className="mv-btn sq exp" onClick={onExport} aria-label="Export map" title="Export map">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M8 1.5v8M4.5 6.5L8 10l3.5-3.5M2 11.5v2h12v-2" />
        </svg>
      </button>
      <div className="mv-rail">
        <svg className="mv-ticks" viewBox={`0 0 ${Math.max(total, 1)} ${TICK_H}`} preserveAspectRatio="none" aria-hidden="true">
          {sectors.map((s, i) => <rect key={i} x={i + 0.15} y={TICK_H - heights[i]} width={0.7} height={heights[i]} className={i === cut - 1 ? "cur" : i < cut ? "on" : undefined} />)}
        </svg>
        {hov != null && sectors[hov] && (
          <div className="mv-hov" style={{ left: `clamp(70px, calc(7px + (100% - 14px) * ${(hov + 0.5) / total}), calc(100% - 70px))` }}>
            <b>{sectors[hov].dep} → {sectors[hov].arr}</b>{mins[hov] ? ` · ${hm(mins[hov])}` : ""}
          </div>
        )}
        <div className="mv-line"><i style={{ width: `${frac * 100}%` }} /></div>
        <div className="mv-labs">
          {labels.map(l => <b key={l.i} className={l.i <= cut ? "on" : undefined} style={{ left: `${l.at * 100}%` }}>{l.text}</b>)}
        </div>
        <div className="mv-jet" style={{ left: `calc(7px + (100% - 14px) * ${frac})` }}>
          <svg width="22" height="14" viewBox="-11 -7 22 14" aria-hidden="true"><path d={PLANE} fill="var(--mv-acc)" /></svg>
        </div>
        <input
          className="mv-range" type="range" min={0} max={total} step={1} value={cut}
          onChange={e => onScrub(+e.target.value)}
          onPointerMove={e => { const r = e.currentTarget.getBoundingClientRect(); setHov(Math.min(total - 1, Math.max(0, Math.floor((e.clientX - r.left - 7) / (r.width - 14) * total)))); }}
          onPointerLeave={() => setHov(null)}
          aria-label="Timeline: show sectors up to this one"
        />
      </div>
      <div className="mv-info">
        <Flap text={date} />
        <RouteReadout sector={cur} avail={avail} />
        <Eta getRemain={getRemain} playing={playing} />
      </div>
    </div>
  );
}
