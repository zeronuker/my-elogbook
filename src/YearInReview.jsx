import { Component, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import "./yearReview.css";
import { MONTHS, calcFlightTimes, parseHHMM, toHHMM } from "./logbookCalculations";
import { getCoords } from "./airportCoords";
import { computeYearStats, EARTH_KM, KM_PER_NM, MOON_KM, ROUND_KM } from "./yearStats.js";
import { FLIGHT_MS, makeFlight } from "./moonFlight.js";
import { ORBIT, TAU, lapRings, orbitMs, orbitPoint, orbitState } from "./earthOrbit.js";
import { BODY, FLAT_TEXTURES, bodyRotation, makeGlobe, makeMilkyWay, makeStars, starLook } from "./planets.js";
import { loadPlanetTextures } from "./planetTextures.js";

// Year in Review: a collapsible summary of a finished year, shown under the Annual Overview table.
// Colours: more = further along a scale (blue to teal in the dark theme); Earth, Moon and time each have their own hue.
const TOKENS = {
  dark: { "--yir-day": "#f5c542", "--yir-night": "#3B8DFF", "--yir-pm": "#a393ff", "--yir-lo": "#3a5f9e", "--yir-mid": "#4fc3f7", "--yir-hi": "#3FE0C5", "--yir-sh": "#e8ecf5", "--yir-al": "#8a6a1e", "--yir-ah": "#f5c542" },
  light: { "--yir-day": "#b7860b", "--yir-night": "#2563eb", "--yir-pm": "#6d5be0", "--yir-lo": "#9db8e0", "--yir-mid": "#2a9bd6", "--yir-hi": "#0e9f8a", "--yir-sh": "#3d4666", "--yir-al": "#e8c872", "--yir-ah": "#b7860b" },
};
const STOPS = { dark: [[0x3a, 0x5f, 0x9e], [0x4f, 0xc3, 0xf7], [0x3f, 0xe0, 0xc5]], light: [[0x9d, 0xb8, 0xe0], [0x2a, 0x9b, 0xd6], [0x0e, 0x9f, 0x8a]] };
const makeScale = stops => t => {
  const x = Math.max(0, Math.min(1, t)) * 2, i = Math.min(1, Math.floor(x)), f = x - i;
  return `rgb(${stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * f))})`;
};
const nf = n => Math.round(n).toLocaleString("en-US");
const norm = (v, min, max) => (max === min ? 1 : (v - min) / (max - min));
const plural = (n, word) => `${nf(n)} ${word}${n === 1 ? "" : "s"}`;

// ── small pieces ──
function Bars({ rows, fmt, scale }) {
  const vals = rows.map(r => r[1]), max = Math.max(...vals), min = Math.min(...vals);
  return (
    <div className="yir-bars">
      {rows.map(([n, v]) => (
        <div className="yir-bar-row" key={n}>
          <span className="n">{n}</span>
          <span className="tr"><i style={{ width: `${v / max * 100}%`, background: scale(norm(v, min, max)) }} /></span>
          <span className="c">{fmt(v)}</span>
        </div>
      ))}
    </div>
  );
}

const Rec = ({ label, route, meta }) => (
  <div className="yir-rec"><div><div className="yir-lbl">{label}</div><div className="r">{route}</div></div><div className="m">{meta}</div></div>
);

const SectHead = ({ label, value, color }) => (
  <div className="yir-sect-h"><span className="yir-lbl">{label}</span><span className="v" style={{ color }}>{value}</span></div>
);

function YearRuler({ year, blockDays, share, daysInYear }) {
  const dim = [31, daysInYear === 366 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let cum = 0;
  const marks = dim.map((d, i) => { const mid = (cum + d / 2) / daysInYear * 100; cum += d; return { edge: cum / daysInYear * 100, mid, c: "JFMAMJJASOND"[i] }; });
  return (
    <div className="yir-sect">
      <SectHead label="Block time vs the year" value={`${(share * 100).toFixed(1)}%`} color="var(--yir-ah)" />
      <div aria-hidden="true">
        <div className="yir-yt"><b style={{ width: `${share * 100}%` }} />{marks.slice(0, -1).map((m, i) => <i key={i} style={{ left: `${m.edge}%` }} />)}</div>
        <div className="yir-yml">{marks.map((m, i) => <span key={i} style={{ left: `${m.mid}%` }}>{m.c}</span>)}</div>
      </div>
      <span className="yir-sub">{blockDays.toFixed(1)} days of block time out of {daysInYear} in {year} · each divider is a month</span>
    </div>
  );
}

// ── the two animations ──
// Both play once their card is on screen (the section sits below a long table), Replay plays again at once, and a finished
// picture shows instead when animations are off or the device asks for reduced motion.
// build(root) returns { draw(t), ms }: draw(t) shows the scene t ms into the animation.
function usePlayOnView(animate, build) {
  const root = useRef(null), [run, setRun] = useState(0);
  const still = !animate || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  useLayoutEffect(() => {
    const a = build(root.current);
    if (!a) return;
    if (still) { a.draw(Infinity); return; }
    a.draw(0);
    let raf = 0, io = null;
    const play = () => {
      const t0 = performance.now();
      const tick = now => { const t = Math.max(0, Math.min(a.ms, now - t0)); a.draw(t); if (t < a.ms) raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    };
    if (run > 0 || typeof IntersectionObserver !== "function") play();
    else { io = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { io.disconnect(); play(); } }, { threshold: 0.6 }); io.observe(root.current); }
    return () => { cancelAnimationFrame(raf); if (io) io.disconnect(); };
  }, [still, run, build]);
  return { root, still, replay: () => setRun(r => r + 1) };
}

// ── the space behind both scenes: twinkling stars, a faint Milky Way, and the Earth and Moon turning on their axes ──
// A canvas sits under the drawn flight. It only runs while it is on screen, at up to 30 frames a second. When animations are
// off, or the device asks for reduced motion, it shows one still picture instead.
function SpaceCanvas({ h, bodies, still }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current, ctx = cv.getContext("2d");
    if (!ctx) return undefined;
    const stars = makeStars(340, h, 7 + h);
    let textures = null, built = null, gone = false, visible = typeof IntersectionObserver !== "function", raf = 0, clock = 0, lastTick = 0, lastDraw = 0;

    const build = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2), W = Math.max(2, Math.round(cv.clientWidth * dpr)), k = W / 340;
      cv.width = W; cv.height = Math.round(W * h / 340);
      const mw = makeMilkyWay(170, Math.round(170 * h / 340)), milky = document.createElement("canvas");
      milky.width = mw.width; milky.height = mw.height;
      milky.getContext("2d").putImageData(new ImageData(mw.data, mw.width, mw.height), 0, 0);
      built = {
        W, H: cv.height, k, milky,
        globes: bodies.map(b => {
          const g = makeGlobe(b.r * k, { ...BODY[b.kind], tex: (textures || FLAT_TEXTURES)[b.kind] }), c = document.createElement("canvas");
          c.width = c.height = g.S;
          const cx = c.getContext("2d");
          return { b, g, c, cx, img: cx.createImageData(g.S, g.S) };
        }),
      };
    };
    const draw = () => {
      if (!built) return;
      const { W, H, k } = built, t = still ? 1.3 : clock;
      ctx.fillStyle = "#04060d"; ctx.fillRect(0, 0, W, H);
      ctx.drawImage(built.milky, 0, 0, W, H);
      for (const s of stars) {
        const { a, tw } = starLook(s, t), [r, g, b] = s.c, x = s.x * k, y = s.y * k;
        ctx.fillStyle = `rgba(${r},${g},${b},${a.toFixed(3)})`;
        ctx.beginPath(); ctx.arc(x, y, s.r * k * (0.85 + 0.25 * tw), 0, TAU); ctx.fill();
        if (s.r > 1 && tw > 0.7) {   // the brightest stars glint
          const L = s.r * 3.2 * k * tw;
          ctx.strokeStyle = `rgba(${r},${g},${b},${(a * 0.45).toFixed(3)})`; ctx.lineWidth = 0.6 * k;
          ctx.beginPath(); ctx.moveTo(x - L, y); ctx.lineTo(x + L, y); ctx.moveTo(x, y - L); ctx.lineTo(x, y + L); ctx.stroke();
        }
      }
      for (const o of built.globes) {
        const x = o.b.x * k, y = o.b.y * k, R = o.b.r * k, rot = bodyRotation(o.b.kind, still ? 0 : clock);
        if (o.b.kind === "earth") {   // a blue glow round the air
          const gr = ctx.createRadialGradient(x, y, R * 0.96, x, y, R * 1.38);
          gr.addColorStop(0, "rgba(90,160,255,0.38)"); gr.addColorStop(0.45, "rgba(60,120,230,0.12)"); gr.addColorStop(1, "rgba(40,90,220,0)");
          ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, R * 1.38, 0, TAU); ctx.fill();
        }
        o.g.draw(o.img.data, rot.ground, rot.clouds);
        o.cx.putImageData(o.img, 0, 0);
        ctx.drawImage(o.c, x - o.g.S / 2, y - o.g.S / 2);
      }
    };
    const loop = now => {
      raf = 0;
      if (!visible || document.hidden) { lastTick = 0; return; }
      if (lastTick) clock += Math.min(0.1, (now - lastTick) / 1000);
      lastTick = now;
      if (now - lastDraw >= 33) { lastDraw = now; draw(); }
      raf = requestAnimationFrame(loop);
    };
    const wake = () => { if (!still && visible && !document.hidden && !raf) raf = requestAnimationFrame(loop); };

    const io = typeof IntersectionObserver === "function" ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }) : null;
    const ro = new ResizeObserver(() => { build(); draw(); });
    if (io) io.observe(cv);
    ro.observe(cv);
    document.addEventListener("visibilitychange", wake);
    loadPlanetTextures().then(tx => { if (gone) return; textures = tx; build(); draw(); wake(); });
    wake();
    return () => { gone = true; cancelAnimationFrame(raf); if (io) io.disconnect(); ro.disconnect(); document.removeEventListener("visibilitychange", wake); };
  }, [h, bodies, still]);
  return <canvas ref={ref} className="yir-space" aria-hidden="true" />;
}

// A scene: the space canvas underneath, and the drawn flight (paths, ships, labels) on top.
const Scene = ({ h, label, bodies, still, children }) => (
  <div className="yir-scene" style={{ aspectRatio: `340 / ${h}` }}>
    <SpaceCanvas h={h} bodies={bodies} still={still} />
    <svg className="yir-sky" viewBox={`0 0 340 ${h}`} role="img" aria-label={label}>{children}</svg>
  </div>
);
const MOON_BODIES = [{ kind: "earth", x: 36, y: 72, r: 18 }, { kind: "moon", x: 300, y: 70, r: 9 }];
const ORBIT_BODIES = [{ kind: "earth", x: ORBIT.cx, y: ORBIT.cy, r: 31 }];
const Odo = ({ still, onReplay }) => (
  <div className="yir-odo">
    <span className="yir-chip" data-n="stat" />
    <span className="yir-km" data-n="km" />
    {!still && <button className="yir-replay" type="button" onClick={onReplay}>↻ REPLAY</button>}
  </div>
);

// ── Around the Earth: an airliner spirals outwards round a tilted Earth, one ring per lap ──
const PLANE = "M8 0 L3 -1 L0 -7 L-2 -7 L-1 -1 L-5 -1 L-6.5 -3.5 L-7.5 -3.5 L-6.8 0 L-7.5 3.5 L-6.5 3.5 L-5 1 L-1 1 L-2 7 L0 7 L3 1 Z";
const Airliner = ({ n }) => <path data-n={n} d={PLANE} fill="#e8ecf5" stroke="#0a1020" strokeWidth="0.4" />;
const DARK_SCALE = makeScale(STOPS.dark);   // the sky is dark in both themes, so the rings always use the dark colours

function EarthOrbit({ laps, animate }) {
  const rings = useMemo(() => lapRings(laps), [laps]);
  const uid = useId().replace(/\W/g, "");
  const build = useCallback(root => {
    const q = n => root.querySelector(`[data-n="${n}"]`);
    const front = q("front"), back = q("back"), stat = q("stat"), km = q("km"), trails = rings.map((_, i) => q(`lap${i}`));
    const draw = t => {
      const { angle, lap, done } = orbitState(t, laps);
      rings.forEach((r, i) => trails[i].setAttribute("stroke-dasharray", `${Math.max(0, Math.min(1, (angle - r.a0) / (r.a1 - r.a0))) * 100} 100`));
      const [x, y, depth] = orbitPoint(angle, laps), [x1, y1] = orbitPoint(angle + 0.02, laps), [x0, y0] = orbitPoint(angle - 0.02, laps);
      const at = s => `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI).toFixed(1)}) scale(${s})`;
      front.setAttribute("transform", at(1.15)); front.setAttribute("visibility", depth > 0 ? "visible" : "hidden");
      back.setAttribute("transform", at(0.8)); back.setAttribute("visibility", depth > 0 ? "hidden" : "visible");
      stat.textContent = done ? "LAPS COMPLETE" : `LAP ${lap} OF ${Math.ceil(laps)}`;
      km.textContent = `${nf(angle / TAU * EARTH_KM)} km`;
    };
    return { draw, ms: orbitMs(laps) };
  }, [rings, laps]);
  const { root, still, replay } = usePlayOnView(animate, build);
  const { cx, cy, h, tilt } = ORBIT, R = ORBIT_BODIES[0].r;
  const behind = `M0 0H340V${h}H0Z M${cx - R} ${cy}a${R} ${R} 0 1 0 ${2 * R} 0a${R} ${R} 0 1 0 ${-2 * R} 0Z`;   // everything except the Earth's disc

  return (
    <div ref={root}>
      <Scene h={h} label={`Animation of an airliner flying ${laps.toFixed(1)} laps round the Earth`} bodies={ORBIT_BODIES} still={still}>
        <defs>
          <clipPath id={`front${uid}`}><rect x="0" y={cy} width="340" height={h} transform={`rotate(${tilt * 180 / Math.PI} ${cx} ${cy})`} /></clipPath>
          <clipPath id={`behind${uid}`}><path clipRule="evenodd" d={behind} /></clipPath>
        </defs>
        <g opacity="0.45" clipPath={`url(#behind${uid})`}><g id={`trail${uid}`}>
          {rings.map((r, i) => <path key={i} data-n={`lap${i}`} d={r.d} fill="none" stroke={DARK_SCALE(rings.length > 1 ? i / (rings.length - 1) : 1)} strokeWidth="1.6" strokeLinecap="round" pathLength="100" strokeDasharray="0 100" />)}
        </g></g>
        <g clipPath={`url(#behind${uid})`}><Airliner n="back" /></g>
        <use href={`#trail${uid}`} clipPath={`url(#front${uid})`} />
        <Airliner n="front" />
      </Scene>
      <Odo still={still} onReplay={replay} />
    </div>
  );
}

// ── the Moon flight: a capsule leaves the far side of the Earth, flies to the Moon, round it and home as far as the year's distance goes ──
const PATH_O = "M18 70 C8 40 40 22 100 30 C160 38 250 50 300 50", PATH_A = "M300 50 A20 20 0 0 1 300 90", PATH_B = "M300 90 C250 90 130 132 54 82";

function MoonFlight({ km, animate }) {
  const build = useCallback(root => {
    const q = n => root.querySelector(`[data-n="${n}"]`);
    const e = Object.fromEntries(["po", "pa", "pb", "to", "ta", "tb", "ship", "flame", "ring", "stat", "km"].map(n => [n, q(n)]));
    const seg = { o: e.po, a: e.pa, b: e.pb }, tr = { o: e.to, a: e.ta, b: e.tb };
    const len = { o: seg.o.getTotalLength(), a: seg.a.getTotalLength(), b: seg.b.getTotalLength() };
    if (!len.o) return null;
    const fl = makeFlight(len.o, len.a, len.b, km);
    const draw = t => {
      const st = fl(t), k = st.k, s = st.u * len[k];
      tr.o.setAttribute("stroke-dasharray", `${k === "o" ? s : len.o} 9999`);
      tr.a.setAttribute("stroke-dasharray", `${k === "o" ? 0 : k === "a" ? s : len.a} 9999`);
      tr.b.setAttribute("stroke-dasharray", `${k === "b" ? s : 0} 9999`);
      const path = seg[k], pt = path.getPointAtLength(s), a = path.getPointAtLength(Math.max(0, s - 1)), b = path.getPointAtLength(Math.min(len[k], s + 1));
      e.ship.setAttribute("transform", `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)}) rotate(${(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI).toFixed(1)})`);
      e.flame.setAttribute("visibility", st.flame ? "visible" : "hidden");
      e.ring.setAttribute("visibility", st.done ? "visible" : "hidden");
      e.ring.setAttribute("cx", pt.x.toFixed(1)); e.ring.setAttribute("cy", pt.y.toFixed(1));
      e.stat.textContent = st.stat;
      e.km.textContent = `${nf(st.km)} km`;
    };
    return { draw, ms: FLIGHT_MS };
  }, [km]);
  const { root, still, replay } = usePlayOnView(animate, build);

  return (
    <div ref={root}>
      <Scene h={140} label={`Animation of a capsule flying to the Moon and back, ${nf(km)} kilometres in total`} bodies={MOON_BODIES} still={still}>
        <text x="36" y="102" textAnchor="middle" fontSize="7" fill="#7c87a3" letterSpacing="1" style={{ fontFamily: "var(--elb-font)" }}>EARTH</text>
        <text x="300" y="108" textAnchor="middle" fontSize="7" fill="#7c87a3" letterSpacing="1" style={{ fontFamily: "var(--elb-font)" }}>MOON</text>
        <text x="334" y="135" textAnchor="end" fontSize="6" fill="#56608a" style={{ fontFamily: "var(--elb-font)" }}>NOT TO SCALE</text>
        <path d={`${PATH_O} ${PATH_A.replace("M300 50", "")} ${PATH_B.replace("M300 90", "")}`} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1" strokeDasharray="2 4" />
        <path data-n="po" d={PATH_O} fill="none" stroke="none" /><path data-n="pa" d={PATH_A} fill="none" stroke="none" /><path data-n="pb" d={PATH_B} fill="none" stroke="none" />
        {[["to", PATH_O], ["ta", PATH_A], ["tb", PATH_B]].map(([n, d]) => <path key={n} data-n={n} d={d} fill="none" stroke="#cfd6ee" strokeWidth="2" strokeDasharray="0 9999" />)}
        <circle data-n="ring" className="yir-ping" r="6" fill="none" stroke="#3FE0C5" strokeWidth="1.5" visibility="hidden" />
        <g data-n="ship">
          <path data-n="flame" d="M-10 -2 L-20 0 L-10 2 Z" fill="#f5c542" />
          <path d="M-10 -1.6 L-6.5 -2.8 L-6.5 2.8 L-10 1.6 Z" fill="#8892b8" />
          <rect x="-7" y="-3" width="7" height="6" fill="#cfd6ee" />
          <rect x="-6" y="-6.6" width="5" height="2" fill="#3B8DFF" /><rect x="-6" y="4.6" width="5" height="2" fill="#3B8DFF" />
          <path d="M0 -3 L7.5 -1.5 L7.5 1.5 L0 3 Z" fill="#e8ecf5" /><circle cx="3.6" cy="0" r="0.9" fill="#3B8DFF" />
        </g>
      </Scene>
      <Odo still={still} onReplay={replay} />
    </div>
  );
}

// The three lines under the Moon flight, for a year that stops short of the Moon, on the way home, or beyond a full round trip.
function moonLines(km) {
  const P = km / ROUND_KM;
  if (P < 0.5) return [["OUT →", `${nf(km)} of ${nf(MOON_KM)} km · ${Math.round(P / 0.5 * 100)}% of the way to the Moon`], [null, `${Math.round(P * 100)}% of the full ${nf(ROUND_KM)} km round trip`]];
  if (P < 1) return [["OUT →", `${nf(MOON_KM)} km · reached the Moon`], ["← BACK", `${nf(km - MOON_KM)} of ${nf(MOON_KM)} km · ${Math.round((P - 0.5) / 0.5 * 100)}% of the way home`], [null, `${Math.round(P * 100)}% of the full ${nf(ROUND_KM)} km round trip`]];
  return [["OUT →", `${nf(MOON_KM)} km · reached the Moon`], ["← BACK", `${nf(MOON_KM)} km · home again`], [null, `${P.toFixed(1)} × the full ${nf(ROUND_KM)} km round trip`]];
}

// ── the section ──
function Section({ data, year, settings }) {
  const [open, setOpen] = useState(true);
  const bodyId = useId();
  const light = settings.theme === "light";
  const scale = useMemo(() => makeScale(STOPS[light ? "light" : "dark"]), [light]);
  const st = useMemo(() => computeYearStats(data, year, (row, m) => {
    const ft = calcFlightTimes(row, settings.dayNightMethod, year, m);
    const mins = keys => keys.reduce((t, k) => t + parseHHMM(ft[k] || ""), 0);
    return { day: mins(["dayP1", "dayP1US", "dayP2"]), night: mins(["nightP1", "nightP1US", "nightP2"]) };
  }, getCoords), [data, year, settings.dayNightMethod]);
  if (!st.sectors) return null;

  const f = st.facts, hasTime = st.totalMins > 0, hasKm = st.km > 0;
  const dayPct = hasTime ? Math.round(st.dayMins / st.totalMins * 100) : null;
  const pfPct = Math.round(st.pf / st.sectors * 100);
  const maxMonth = Math.max(...st.months), minMonth = Math.min(...st.months);
  const kmMeta = km => <>{nf(km)} km<br />{nf(km / KM_PER_NM)} NM</>;
  const dayLabel = d => `${d.day} ${MONTHS[d.month].slice(0, 3)}`;
  const hasRecords = st.longest || st.longestTime || st.busiestDay;

  return (
    <section className="yir" style={TOKENS[light ? "light" : "dark"]}>
      <button className="yir-bar" type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(o => !o)}>
        <span className="yir-chev" aria-hidden="true">▾</span>
        <span className="yir-t">{year} YEAR IN REVIEW</span>
        {!open && <span className="yir-sum">{plural(st.sectors, "sector")}{hasTime && ` · ${toHHMM(st.totalMins)}`}{hasKm && ` · ${nf(f.nm)} NM · ${f.laps.toFixed(1)}× around the Earth`}</span>}
        <span className="yir-hint">{open ? "TAP TO COLLAPSE" : "TAP TO OPEN"}</span>
      </button>

      {open && (
        <div className="yir-body" id={bodyId}>
          <div className="yir-grid">
            <div className="yir-card"><span className="yir-lbl">Sectors flown</span><span className="yir-big" style={{ color: "var(--yir-hi)" }}>{nf(st.sectors)}</span><span className="yir-sub">on {plural(st.daysFlown, "different day")}</span></div>
            <div className="yir-card"><span className="yir-lbl">Block hours</span><span className="yir-big" style={{ color: "var(--yir-mid)" }}>{hasTime ? toHHMM(st.totalMins) : "—"}</span><span className="yir-sub">{hasTime ? `average ${toHHMM(Math.round(st.totalMins / st.sectors))} per sector` : "no times logged"}</span></div>
            {hasTime && (
              <div className="yir-card">
                <span className="yir-lbl">Day / night</span>
                <span className="yir-big"><span style={{ color: "var(--yir-day)" }}>{dayPct}%</span> <small>/</small> <span style={{ color: "var(--yir-night)" }}>{100 - dayPct}%</span></span>
                <div className="yir-split"><i style={{ width: `${st.dayMins / st.totalMins * 100}%`, background: "var(--yir-day)" }} /><i style={{ width: `${st.nightMins / st.totalMins * 100}%`, background: "var(--yir-night)" }} /></div>
                <span className="yir-sub"><span style={{ color: "var(--yir-day)" }}>☀ {toHHMM(st.dayMins)}</span> · <span style={{ color: "var(--yir-night)" }}>☾ {toHHMM(st.nightMins)}</span></span>
              </div>
            )}
            <div className="yir-card">
              <span className="yir-lbl">Pilot Flying / Pilot Monitoring</span>
              <span className="yir-big"><span style={{ color: "var(--yir-hi)" }}>{nf(st.pf)}</span> <small>/</small> <span style={{ color: "var(--yir-pm)" }}>{nf(st.pm)}</span></span>
              <div className="yir-split"><i style={{ width: `${st.pf / st.sectors * 100}%`, background: "var(--yir-hi)" }} /><i style={{ width: `${st.pm / st.sectors * 100}%`, background: "var(--yir-pm)" }} /></div>
              <span className="yir-sub"><span style={{ color: "var(--yir-hi)" }}>PF {pfPct}%</span> · <span style={{ color: "var(--yir-pm)" }}>PM {100 - pfPct}%</span> of sectors</span>
            </div>
          </div>

          {(hasKm || hasRecords) && (
            <div className="yir-grid wide">
              {hasKm && (
                <div className="yir-card">
                  <span className="yir-lbl">Distance flown</span>
                  <span className="yir-big" style={{ color: "var(--yir-mid)" }}>{nf(f.nm)}<small>NM</small></span>
                  <span className="yir-sub">{nf(st.km)} km · straight-line (great-circle) between airports</span>
                  <div className="yir-sect">
                    <SectHead label="Around the Earth" value={`${f.laps.toFixed(1)} ×`} color="var(--yir-hi)" />
                    <EarthOrbit laps={f.laps} animate={settings.animEnabled !== false} />
                    <span className="yir-sub">each ring = 1 lap · {nf(EARTH_KM)} km round the equator</span>
                  </div>
                  <div className="yir-sect">
                    <SectHead label="To the Moon and back" value={`${f.moonTrips.toFixed(1)} ×`} color="var(--yir-sh)" />
                    <MoonFlight km={st.km} animate={settings.animEnabled !== false} />
                    <div className="yir-cap">{moonLines(st.km).map(([b, t], i) => <span key={i}>{b && <b>{b} </b>}{t}</span>)}</div>
                  </div>
                  <YearRuler year={year} blockDays={f.blockDays} share={f.yearShare} daysInYear={f.daysInYear} />
                </div>
              )}
              {hasRecords && (
                <div className="yir-card">
                  <span className="yir-lbl">Records</span>
                  <div>
                    {st.longest && <Rec label="Longest sector" route={`${st.longest.a} → ${st.longest.b}`} meta={kmMeta(st.longest.km)} />}
                    {st.shortest && <Rec label="Shortest sector" route={`${st.shortest.a} → ${st.shortest.b}`} meta={kmMeta(st.shortest.km)} />}
                    {st.longestTime && <Rec label="Longest by time" route={`${st.longestTime.a} → ${st.longestTime.b}`} meta={<>{toHHMM(st.longestTime.mins)}{st.longestTime.day > 0 && <><br />on {dayLabel(st.longestTime)}</>}</>} />}
                    {st.busiestDay && <Rec label="Busiest day" route={dayLabel({ day: st.busiestDay.d, month: st.busiestDay.m })} meta={<>{plural(st.busiestDay.n, "sector")}{st.busiestDay.mins > 0 && <><br />{toHHMM(st.busiestDay.mins)} block</>}</>} />}
                  </div>
                </div>
              )}
            </div>
          )}

          {(st.routes.length > 0 || st.airports > 0 || st.types.length > 0) && (
            <div className="yir-grid wide">
              {st.routes.length > 0 && (
                <div className="yir-card">
                  <div className="yir-hd"><span className="yir-lbl">Most flown sectors · either direction</span><span className="yir-legend">FEWER <i /> MORE</span></div>
                  <Bars rows={st.routes.map(r => [`${r.a} ⇄ ${r.b}`, r.n])} fmt={n => plural(n, "sector")} scale={scale} />
                </div>
              )}
              {(st.airports > 0 || st.types.length > 0) && (
                <div className="yir-card">
                  {st.types.length > 0 && <><span className="yir-lbl">Aircraft · block hours</span><Bars rows={st.types} fmt={toHHMM} scale={scale} /></>}
                  {st.airports > 0 && (
                    <>
                      <span className="yir-lbl">Airports &amp; countries</span>
                      <div className="yir-stats3">
                        <div><span className="yir-big" style={{ color: "var(--yir-hi)" }}>{st.airports}</span><div className="yir-sub">airports</div></div>
                        <div><span className="yir-big" style={{ color: "var(--yir-hi)" }}>{st.countries.length}</span><div className="yir-sub">countries</div></div>
                        <div><span className="yir-big" style={{ color: "var(--yir-mid)" }}>{st.busiest.icao}</span><div className="yir-sub">most visited · {st.busiest.n}</div></div>
                      </div>
                      {st.countries.length > 0 && <div className="yir-chips">{st.countries.map(c => <span className="yir-chipc" key={c}>{c}</span>)}</div>}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {hasTime && (
            <div className="yir-card">
              <div className="yir-hd"><span className="yir-lbl">Block hours per month</span><span className="yir-legend">LESS <i /> MORE</span></div>
              <div className="yir-months">
                {st.months.map((mins, i) => (
                  <div className="yir-mo" key={i}>
                    <span className="val">{Math.round(mins / 60)}</span>
                    <div className="col" style={{ height: `${mins / maxMonth * 78}%`, background: scale(norm(mins, minMonth, maxMonth)) }} />
                    <span className="k">{MONTHS[i].slice(0, 3).toUpperCase()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="yir-note">
            {st.notCounted > 0 && `${plural(st.notCounted, "sector")} not counted for distance (airport not in the coordinates list). `}
            Hours and sector counts include every logged sector.{hasKm && ` The Moon is taken at its average distance of ${nf(MOON_KM)} km.`}
          </div>
        </div>
      )}
    </section>
  );
}

// If anything in the review fails, the rest of Flight Summary keeps working.
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err) { console.error("Year in Review failed:", err); }
  render() { return this.state.failed ? <div className="yir-fail">Year in Review could not be shown.</div> : this.props.children; }
}

export default function YearInReview(props) {
  return <Boundary key={props.year}><Section {...props} /></Boundary>;
}
