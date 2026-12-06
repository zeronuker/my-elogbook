import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./yearStory.css";
import { deal } from "./deal.js";
import { POOL } from "./storyPhotos.js";
import { createBackground } from "./storyBackground.js";
import { Intro, Sectors, Hours, DayNight, PfPm, Earth, Moon, Months, Passengers, Records, Routes, Aircraft, Away, Summary } from "./storySlides.jsx";

// Year in Review as a full-screen story: swipe up or left for the next slide, down or right to go back (a tap on the left third
// goes back, anywhere else goes forward). Each slide plays, then a 3 s timer fills the top bar and moves on. Any swipe or tap takes
// control and switches the timer off. A real space photo, dealt at random each time, moves behind every slide.
const WAIT_MS = 3000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// The slides for this year, with a colour each (it tints the photo behind). Slides with nothing to show are left out.
function buildSlides(st) {
  const hasTime = st.totalMins > 0, hasKm = st.km > 0;
  return [
    { Comp: Intro, tint: "#3FE0C5" },
    { Comp: Sectors, tint: "#3FE0C5" },
    hasTime && { Comp: Hours, tint: "#4fc3f7" },
    hasTime && { Comp: DayNight, tint: "#f5c542" },
    { Comp: PfPm, tint: "#a393ff" },
    hasKm && { Comp: Earth, tint: "#4fc3f7" },
    hasKm && { Comp: Moon, tint: "#e8ecf5" },
    hasTime && { Comp: Months, tint: "#3FE0C5" },
    st.pax.sectors > 0 && { Comp: Passengers, tint: "#f5c542" },
    (st.longest || st.longestTime || st.busiestDay) && { Comp: Records, tint: "#f5c542" },
    st.routes.length > 0 && { Comp: Routes, tint: "#4fc3f7" },
    st.types.length > 0 && { Comp: Aircraft, tint: "#a393ff" },
    (st.away.airports > 0 || st.away.countries.length > 0) && { Comp: Away, tint: "#3FE0C5" },
    { Comp: Summary, tint: "#3FE0C5" },
  ].filter(Boolean);
}

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

export default function YearStory({ st, year, settings, closing, onClose }) {
  const still = settings.animEnabled === false || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const slides = useMemo(() => buildSlides(st), [st]);
  const N = slides.length;
  const [photos] = useState(() => deal(POOL, N));
  const [seed] = useState(() => Math.random() * 50);

  const [cur, setCur] = useState(0);
  const [auto, setAuto] = useState(!still);
  const [settled, setSettled] = useState(false);
  const [visits, setVisits] = useState(() => slides.map((_, i) => (i === 0 ? 1 : 0)));
  const [credit, setCredit] = useState(0);
  const [toast, setToast] = useState(false);
  const [leaving, setLeaving] = useState(-1);   // the slide that just left stays fully drawn while it slides away
  const leaveT = useRef(0);

  const outer = useRef(null), root = useRef(null), photoCv = useRef(null), starCv = useRef(null), els = useRef([]), bg = useRef(null);
  const curRef = useRef(0), axis = useRef("x"), drag = useRef({ x: 0, y: 0 }), where = useRef({ x: 0, y: 0 }), down = useRef(null), toastT = useRef(0);

  // put every slide where it belongs: the current one in view, the others one screen away along the swipe axis
  const place = useCallback((d = 0) => {
    const r = root.current;
    if (!r) return;
    const size = axis.current === "x" ? r.clientWidth : r.clientHeight;
    els.current.forEach((el, i) => {
      if (!el) return;
      const o = i - curRef.current;
      el.style.visibility = Math.abs(o) <= 1 ? "visible" : "hidden";
      const off = o * size + d;
      el.style.transform = axis.current === "x" ? `translate3d(${off}px,0,0)` : `translate3d(0,${off}px,0)`;
    });
  }, []);

  const go = useCallback((i, ax = "x", force = false) => {
    const r = root.current, next = clamp(i, 0, N - 1), prev = curRef.current;
    if (ax !== axis.current) { r.classList.add("drag"); axis.current = ax; place(); void r.offsetWidth; }
    r.classList.remove("drag");
    void r.offsetWidth;
    curRef.current = next;
    drag.current = { x: 0, y: 0 };
    if (axis.current === "x") where.current.x -= (next - prev) * r.clientWidth; else where.current.y -= (next - prev) * r.clientHeight;
    place();
    if (next !== prev || force) {
      setCur(next); setSettled(false);
      setLeaving(prev); clearTimeout(leaveT.current); leaveT.current = setTimeout(() => setLeaving(-1), 500);
      setVisits(v => v.map((n, k) => (k === next ? n + 1 : n)));
    }
    bg.current?.invalidate();
  }, [N, place]);

  const takeControl = useCallback(() => {
    setAuto(a => { if (a) { setToast(true); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToast(false), 1800); } return false; });
  }, []);

  // the photo behind: where the slides are, and the colour of the slide (blended with its neighbour while you swipe)
  useEffect(() => {
    const getTarget = () => {
      const r = root.current, d = drag.current, dd = axis.current === "x" ? d.x : d.y;
      let tint = rgb(slides[curRef.current].tint);
      if (dd) {
        const n = clamp(curRef.current + (dd < 0 ? 1 : -1), 0, N - 1), m = clamp(Math.abs(dd) / (axis.current === "x" ? r.clientWidth : r.clientHeight), 0, 1), b = rgb(slides[n].tint);
        tint = tint.map((v, k) => v + (b[k] - v) * m);
      }
      return { x: where.current.x + d.x, y: where.current.y + d.y, tint };
    };
    bg.current = createBackground({ photoCv: photoCv.current, starCv: starCv.current, urls: photos.map(p => p.src), seed, still, getTarget, onNearest: setCredit });
    return () => { bg.current?.destroy(); bg.current = null; };
  }, [slides, photos, seed, still, N]);

  useLayoutEffect(() => {
    place();
    const ro = new ResizeObserver(() => { place(); bg.current?.invalidate(); });
    ro.observe(root.current);
    return () => ro.disconnect();
  }, [place]);

  useEffect(() => {
    outer.current.focus();
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = was; clearTimeout(toastT.current); clearTimeout(leaveT.current); };
  }, []);

  // gestures: the first 10 px decide the axis. Up or left is forward, down or right is back.
  const onPointerDown = e => { if (e.target.closest("button")) return; down.current = { x: e.clientX, y: e.clientY, t: performance.now(), dx: 0, dy: 0, ax: null, id: e.pointerId }; };
  const onPointerMove = e => {
    const g = down.current, r = root.current;
    if (!g || e.pointerId !== g.id) return;
    g.dx = e.clientX - g.x; g.dy = e.clientY - g.y;
    if (!g.ax && Math.max(Math.abs(g.dx), Math.abs(g.dy)) > 10) {
      g.ax = Math.abs(g.dx) >= Math.abs(g.dy) ? "x" : "y";
      r.setPointerCapture(e.pointerId); r.classList.add("drag");
      if (axis.current !== g.ax) { axis.current = g.ax; place(); }
    }
    if (g.ax) {
      let d = g.ax === "x" ? g.dx : g.dy;
      if ((curRef.current === 0 && d > 0) || (curRef.current === N - 1 && d < 0)) d *= 0.3;
      place(d);
      drag.current = { x: g.ax === "x" ? d : 0, y: g.ax === "y" ? d : 0 };
      bg.current?.invalidate();
    }
  };
  const onPointerEnd = e => {
    const g = down.current, r = root.current;
    if (!g || e.pointerId !== g.id) return;
    down.current = null;
    if (g.ax) {
      const d = g.ax === "x" ? g.dx : g.dy, size = g.ax === "x" ? r.clientWidth : r.clientHeight, fast = Math.abs(d) / (performance.now() - g.t) > 0.5;
      takeControl();
      go(curRef.current + (Math.abs(d) > size * 0.22 || (fast && Math.abs(d) > 30) ? (d < 0 ? 1 : -1) : 0), g.ax);
    } else if (e.type === "pointerup") {
      takeControl();
      go(curRef.current + (e.clientX - r.getBoundingClientRect().left < r.clientWidth * 0.33 ? -1 : 1), "x");
    }
  };
  const onKeyDown = e => {
    if (e.key === "Escape") { onClose(); return; }
    const k = { ArrowRight: [1, "x"], ArrowLeft: [-1, "x"], ArrowDown: [1, "y"], ArrowUp: [-1, "y"] }[e.key];
    if (!k) return;
    e.preventDefault(); takeControl(); go(curRef.current + k[0], k[1]);
  };

  const last = cur === N - 1, timerOn = auto && settled && !last;
  return createPortal(
    <div ref={outer} className={`ys elb-fade${still ? " ys-still" : ""}${closing ? " elb-closing" : ""}`} role="dialog" aria-modal="true" aria-label={`${year} Year in Review`} tabIndex={-1}
      onKeyDown={onKeyDown} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <button className="ys-arrow" type="button" aria-label="Previous slide" style={{ opacity: cur > 0 ? 1 : 0, pointerEvents: cur > 0 ? "auto" : "none" }} onClick={() => { takeControl(); go(curRef.current - 1); }}>‹</button>
      <div ref={root} className="ys-frame" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
      <canvas ref={photoCv} className="ys-photo" aria-hidden="true" />
      <canvas ref={starCv} aria-hidden="true" />
      <div className="ys-prog" aria-hidden="true">
        {slides.map((_, i) => (
          <span key={i}>
            {i === cur && timerOn
              ? <i className="fill" style={{ animationDuration: `${WAIT_MS}ms` }} onAnimationEnd={() => go(curRef.current + 1)} />
              : <i style={{ width: i < cur || (i === cur && (!auto || last)) ? "100%" : "0" }} />}
          </span>
        ))}
      </div>
      <div className="ys-head2"><span>{year} YEAR IN REVIEW</span><button className="ys-x" type="button" aria-label="Close" onClick={onClose}>✕</button></div>
      {slides.map(({ Comp, tint }, i) => (
        <section key={i} ref={el => { els.current[i] = el; }} className={`ys-slide${i === cur ? " on" : ""}${i === leaving ? " leaving" : ""}`} aria-hidden={i !== cur} style={{ "--tint": tint }}>
          <div className="ys-glow" />
          <div className="ys-col">
            <Comp key={visits[i]} st={st} active={i === cur} still={still} onDone={() => { if (curRef.current === i) setSettled(true); }}
              onAgain={() => { setAuto(false); go(0, "x", true); }} onClose={onClose} />
          </div>
        </section>
      ))}
      <div className="ys-credit">Photo: <span key={credit} className="ys-cfade">{photos[credit]?.credit}</span></div>
      <div className={`ys-toast${toast ? " show" : ""}`}>YOU'RE IN CONTROL · AUTO OFF</div>
      </div>
      <button className="ys-arrow" type="button" aria-label="Next slide" style={{ opacity: cur < N - 1 ? 1 : 0, pointerEvents: cur < N - 1 ? "auto" : "none" }} onClick={() => { takeControl(); go(curRef.current + 1); }}>›</button>
    </div>,
    document.body,
  );
}
