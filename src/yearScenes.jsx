import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import "./yearScenes.css";
import { EARTH_KM, nf } from "./yearStats.js";
import { FLIGHT_MS, makeFlight } from "./moonFlight.js";
import { ORBIT, TAU, lapRings, orbitMs, orbitPoint, orbitState } from "./earthOrbit.js";
import { BODY, FLAT_TEXTURES, bodyRotation, makeGlobe, makeMilkyWay, makeStars, starLook } from "./planets.js";
import { loadPlanetTextures } from "./planetTextures.js";

// The Earth and Moon scenes of the Year in Review story: an airliner spiralling round a turning Earth, one ring per lap, and a capsule
// flying to the Moon and back. They sit on a drawn night sky. The colours are the Year in Review ones (see yearStory.css).
const STOPS = { dark: [[0x3a, 0x5f, 0x9e], [0x4f, 0xc3, 0xf7], [0x3f, 0xe0, 0xc5]] };
const makeScale = stops => t => {
  const x = Math.max(0, Math.min(1, t)) * 2, i = Math.min(1, Math.floor(x)), f = x - i;
  return `rgb(${stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * f))})`;
};

// ── the two animations ──
// Both play once they are on screen, Replay plays again at once, and a finished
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

// The stars and the Milky Way are drawn faint (STAR_ALPHA) and dissolve toward the edges: solid out to FADE_SOLID of the way to the
// edge of the picture, then gone. The Earth, the Moon and the flights are not part of that, so they stay at full strength.
const STAR_ALPHA = 0.45, FADE_SOLID = 0.65;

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
      const sky = document.createElement("canvas");
      sky.width = W; sky.height = cv.height;
      built = {
        W, H: cv.height, k, milky, sky, sc: sky.getContext("2d"),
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
      const { W, H, k, sc } = built, t = still ? 1.3 : clock;
      // the sky (Milky Way and stars) is drawn on its own layer, so the edge fade can leave the planets alone
      sc.clearRect(0, 0, W, H);
      sc.globalAlpha = STAR_ALPHA;
      sc.drawImage(built.milky, 0, 0, W, H);
      for (const s of stars) {
        const { a, tw } = starLook(s, t), [r, g, b] = s.c, x = s.x * k, y = s.y * k;
        sc.fillStyle = `rgba(${r},${g},${b},${a.toFixed(3)})`;
        sc.beginPath(); sc.arc(x, y, s.r * k * (0.85 + 0.25 * tw), 0, TAU); sc.fill();
        if (s.r > 1 && tw > 0.7) {   // the brightest stars glint
          const L = s.r * 3.2 * k * tw;
          sc.strokeStyle = `rgba(${r},${g},${b},${(a * 0.45).toFixed(3)})`; sc.lineWidth = 0.6 * k;
          sc.beginPath(); sc.moveTo(x - L, y); sc.lineTo(x + L, y); sc.moveTo(x, y - L); sc.lineTo(x, y + L); sc.stroke();
        }
      }
      sc.globalAlpha = 1;
      sc.save();   // an oval fade: opaque in the middle, gone at the edges
      sc.globalCompositeOperation = "destination-in";
      sc.translate(W / 2, H / 2); sc.scale(1, H / W);
      const fade = sc.createRadialGradient(0, 0, 0, 0, 0, W / 2);
      fade.addColorStop(FADE_SOLID, "#000"); fade.addColorStop(1, "rgba(0,0,0,0)");
      sc.fillStyle = fade; sc.fillRect(-W / 2, -W / 2, W, W);
      sc.restore();
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(built.sky, 0, 0);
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

export function EarthOrbit({ laps, animate }) {
  const rings = useMemo(() => lapRings(laps), [laps]);
  const uid = useId().replace(/\W/g, "");
  const build = useCallback(root => {
    const q = n => root.querySelector(`[data-n="${n}"]`);
    const front = q("front"), back = q("back"), stat = q("stat"), km = q("km"), trails = rings.map((_, i) => q(`lap${i}`));
    const draw = t => {
      const { angle, lap, done } = orbitState(t, laps);
      rings.forEach((r, i) => {
        const done = Math.max(0, Math.min(1, (angle - r.a0) / (r.a1 - r.a0)));
        trails[i].setAttribute("stroke-dasharray", `${done * 100} 100`);
        trails[i].setAttribute("visibility", done > 0 ? "visible" : "hidden");   // a zero-length dash still draws a dot with round ends
      });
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

export function MoonFlight({ km, animate }) {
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
