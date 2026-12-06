import { useEffect, useRef, useState } from "react";
import { MONTHS, toHHMM } from "./logbookCalculations";
import { KM_PER_NM, EARTH_KM, moonLines, nf, plural } from "./yearStats.js";
import { orbitMs } from "./earthOrbit.js";
import { FLIGHT_MS } from "./moonFlight.js";
import { makerOf } from "./aircraftMakers.js";
import { isoOfAirport } from "./icaoCountries.js";
import Flag from "./Flag.jsx";
import { EarthOrbit, MoonFlight } from "./yearScenes.jsx";

// The slides of the Year in Review story. Each is shown once a slide becomes the current one: it counts up, draws in, and then
// calls onDone so the story can start its timer. With `still` (animations off) it shows the finished picture at once.
// A slide is built fresh every time it becomes current (the story gives it a new key), so it plays again if you come back.
const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const scale = t => { const s = [[58, 95, 158], [79, 195, 247], [63, 224, 197]], x = Math.min(1, Math.max(0, t)) * 2, i = Math.min(1, Math.floor(x)), f = x - i; return `rgb(${s[i].map((v, k) => Math.round(v + (s[i + 1][k] - v) * f))})`; };
const dayLabel = (d, m) => `${d} ${MONTHS[m].slice(0, 3)}`;
const hm = mins => `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
// a bold number followed by its noun, with the plural worked out from the rounded number
const N = ({ n, one, many = one + "s" }) => <><b>{nf(n)}</b> {Math.round(n) === 1 ? one : many}</>;

function useRun(active, ms, still, onDone) {
  const [p, setP] = useState(still ? 1 : 0);
  const cb = useRef(onDone);
  useEffect(() => { cb.current = onDone; });
  useEffect(() => {
    if (!active) return undefined;
    if (still) { cb.current(); return undefined; }
    let raf = 0;
    const t0 = performance.now();
    const tick = now => { const q = Math.min(1, (now - t0) / ms); setP(q); if (q < 1) raf = requestAnimationFrame(tick); else cb.current(); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, still, ms]);
  return p;
}

const Rise = ({ d = 0, className = "", style, children }) => <div className={`ys-rise ${className}`} style={{ "--d": `${d}s`, ...style }}>{children}</div>;
const Eyebrow = ({ children, d }) => <Rise d={d} className="ys-eyebrow">{children}</Rise>;
const Pair = ({ a, b }) => {
  const ia = isoOfAirport(a), ib = isoOfAirport(b);
  return ia ? <span className="ys-fl"><Flag iso={ia} />{ib && ib !== ia && <>›<Flag iso={ib} /></>}</span> : null;
};
const Card = ({ k, d, hero, flags, children }) => (
  <div className={`ys-card ys-pop${hero ? " hero" : ""}`} style={{ "--d": `${d}s` }}>
    <div className="ys-top"><span className="ys-k">{k}</span>{flags}</div>
    {children}
  </div>
);

// ── slides ──
export function Intro({ st, active, still, onDone }) {
  useRun(active, 1500, still, onDone);
  return (
    <>
      <Eyebrow d={0.1}>Your year in the air</Eyebrow>
      <Rise d={0.3} className="ys-huge">{st.year}</Rise>
      <Rise d={0.7} className="ys-sub">You logged <N n={st.sectors} one="sector" />{st.totalMins > 0 && <> and <N n={st.totalMins / 60} one="hour" /></>}.{st.km > 0 && <> That's <b>{st.facts.laps.toFixed(1)}</b> laps around the Earth.</>}</Rise>
      <Rise d={1.1} className="ys-hint">SWIPE UP OR LEFT ›</Rise>
    </>
  );
}

export function Sectors({ st, active, still, onDone }) {
  const p = useRun(active, 2200, still, onDone), n = Math.round(st.sectors * ease(p));
  const per = Math.max(1, Math.ceil(st.sectors / 400)), count = Math.ceil(st.sectors / per), lit = Math.round(n / per);
  return (
    <>
      <Eyebrow>Sectors flown</Eyebrow>
      <Rise d={0.05} className="ys-big" style={{ color: "var(--yir-hi)" }}>{nf(n)}</Rise>
      {st.daysFlown > 0 && <Rise d={0.2} className="ys-sub">You flew on <N n={st.daysFlown} one="day" /> in {st.year}, about <b>{(st.sectors / st.daysFlown).toFixed(1)}</b> sectors on each one.</Rise>}
      <Rise d={0.3} className="ys-dots">{Array.from({ length: count }, (_, i) => <i key={i} className={i < lit ? "on" : ""} />)}</Rise>
    </>
  );
}

export function Hours({ st, active, still, onDone }) {
  const e = ease(useRun(active, 2200, still, onDone)), share = st.facts.yearShare * 100, L = 2 * Math.PI * 80;
  return (
    <>
      <Eyebrow>Block hours</Eyebrow>
      <Rise d={0.05} className="ys-big" style={{ color: "var(--yir-mid)" }}>{toHHMM(Math.round(st.totalMins * e))}</Rise>
      <Rise d={0.3} className="ys-ring">
        <svg width="190" height="190" viewBox="0 0 190 190" aria-hidden="true">
          <circle cx="95" cy="95" r="80" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="12" />
          <circle cx="95" cy="95" r="80" fill="none" stroke="#4fc3f7" strokeWidth="12" strokeLinecap="round" transform="rotate(-90 95 95)" strokeDasharray={`${L * share / 100 * e} 999`} />
          <text x="95" y="92" textAnchor="middle" fill="#fff" stroke="rgba(0,0,0,.85)" strokeWidth="3" paintOrder="stroke" fontSize="30" fontWeight="700" style={{ fontFamily: "var(--elb-font)" }}>{share.toFixed(1)}%</text>
          <text x="95" y="114" textAnchor="middle" fill="#c9d2e8" stroke="rgba(0,0,0,.85)" strokeWidth="3" paintOrder="stroke" fontSize="11" letterSpacing="2" style={{ fontFamily: "var(--elb-font)" }}>OF THE YEAR</text>
        </svg>
      </Rise>
      <Rise d={0.5} className="ys-sub">That's <b>{st.facts.blockDays.toFixed(1)} days</b> in the air, about <b>{Math.round(share)}%</b> of {st.year}. The average sector took <b>{hm(Math.round(st.totalMins / st.sectors))}</b>.</Rise>
    </>
  );
}

export function DayNight({ st, active, still, onDone }) {
  const e = ease(useRun(active, 1900, still, onDone)), d = st.dayMins / st.totalMins * 100;
  return (
    <>
      <Eyebrow>Day and night</Eyebrow>
      <Rise d={0.05} className="ys-big"><span style={{ color: "var(--yir-day)" }}>{Math.round(d * e)}%</span><span className="ys-slash"> / </span><span style={{ color: "var(--yir-night)" }}>{Math.round((100 - d) * e)}%</span></Rise>
      <Rise d={0.2} className="ys-split"><i style={{ width: `${d * e}%`, background: "var(--yir-day)" }} /><i style={{ width: `${(100 - d) * e}%`, background: "var(--yir-night)" }} /></Rise>
      <Rise d={0.4} className="ys-row2"><span style={{ color: "var(--yir-day)" }}>☀ {toHHMM(st.dayMins)}</span><span style={{ color: "var(--yir-night)" }}>☾ {toHHMM(st.nightMins)}</span></Rise>
      <Rise d={0.6} className="ys-sub">{Math.round(d) >= 50
        ? <><b>{Math.round(d)}%</b> of your hours were in daylight and <b>{100 - Math.round(d)}%</b> after dark.</>
        : <>More of your hours came after dark: <b>{100 - Math.round(d)}%</b>, against <b>{Math.round(d)}%</b> in daylight.</>}</Rise>
    </>
  );
}

export function PfPm({ st, active, still, onDone }) {
  const e = ease(useRun(active, 1900, still, onDone)), pf = st.pf / st.sectors * 100, pfPct = Math.round(pf);
  return (
    <>
      <Eyebrow>Pilot Flying / Pilot Monitoring</Eyebrow>
      <Rise d={0.05} className="ys-big"><span style={{ color: "var(--yir-hi)" }}>{nf(st.pf * e)}</span><span className="ys-slash"> / </span><span style={{ color: "var(--yir-pm)" }}>{nf(st.pm * e)}</span></Rise>
      <Rise d={0.2} className="ys-split"><i style={{ width: `${pf * e}%`, background: "var(--yir-hi)" }} /><i style={{ width: `${(100 - pf) * e}%`, background: "var(--yir-pm)" }} /></Rise>
      <Rise d={0.4} className="ys-row2"><span style={{ color: "var(--yir-hi)" }}>PF {pfPct}%</span><span style={{ color: "var(--yir-pm)" }}>PM {100 - pfPct}%</span></Rise>
      <Rise d={0.6} className="ys-sub">{st.pm === 0 ? <>You were Pilot Flying on all <N n={st.sectors} one="sector" />.</>
        : st.pf === 0 ? <>You were Pilot Monitoring on all <N n={st.sectors} one="sector" />.</>
        : <>You were Pilot Flying on <b>{nf(st.pf)}</b> of your <N n={st.sectors} one="sector" /> and Pilot Monitoring on the other <b>{nf(st.pm)}</b>.</>}</Rise>
    </>
  );
}

// The Earth and Moon scenes are the ones from the Year in Review card, unchanged.
export function Earth({ st, active, still, onDone }) {
  useRun(active, orbitMs(st.facts.laps) + 600, still, onDone);
  return (
    <>
      <Eyebrow>Distance flown</Eyebrow>
      <Rise d={0.05} className="ys-mid" style={{ color: "var(--yir-mid)" }}>{nf(st.facts.nm)} <small>NM</small></Rise>
      <Rise d={0.2}><EarthOrbit laps={st.facts.laps} animate={!still} /></Rise>
      <Rise d={0.4} className="ys-sub">That's <b>{nf(st.facts.nm)}</b> nautical miles, {st.facts.laps >= 1 ? <>or <b style={{ color: "var(--yir-hi)" }}>{st.facts.laps.toFixed(1)} times</b> around the Earth</> : <>about <b style={{ color: "var(--yir-hi)" }}>{Math.round(st.facts.laps * 100)}%</b> of the way around the Earth</>}. Each ring is one lap of {nf(EARTH_KM)} km.</Rise>
    </>
  );
}

export function Moon({ st, active, still, onDone }) {
  useRun(active, FLIGHT_MS + 600, still, onDone);
  return (
    <>
      <Eyebrow>To the Moon and back</Eyebrow>
      <Rise d={0.05} className="ys-mid">{st.facts.moonTrips.toFixed(1)}<small> ×</small></Rise>
      <Rise d={0.2}><MoonFlight km={st.km} animate={!still} /></Rise>
      <Rise d={0.5} className="ys-cap">{moonLines(st.km).map(([, t], i) => <span key={i}>{t}</span>)}</Rise>
    </>
  );
}

export function Months({ st, active, still, onDone }) {
  const p = useRun(active, 2100, still, onDone), mx = Math.max(...st.months), mn = Math.min(...st.months), top = st.months.indexOf(mx), low = st.months.indexOf(mn);
  return (
    <>
      <Eyebrow>Block hours per month</Eyebrow>
      <Rise d={0.1} className="ys-mid"><span style={{ color: "var(--yir-hi)" }}>{MONTHS[top]}</span> <small>was your busiest month, with {Math.round(mx / 60)} hours</small></Rise>
      <Rise d={0.2} className="ys-cols">
        {st.months.map((m, i) => {
          const q = ease((p * 1.5 - i * 0.06) / 0.7);
          return <div key={i}><em style={{ opacity: Math.max(0, (q - 0.7) / 0.3) }}>{Math.round(m / 60)}</em><b style={{ height: `${m / mx * 86 * q}%`, background: scale(mx === mn ? 1 : (m - mn) / (mx - mn)) }} /><span>{MONTHS[i][0]}</span></div>;
        })}
      </Rise>
      {mx !== mn && <Rise d={0.5} className="ys-sub"><b>{MONTHS[low]}</b> was the quietest, at <N n={mn / 60} one="hour" />.</Rise>}
    </>
  );
}

export function Passengers({ st, active, still, onDone }) {
  const p = useRun(active, 2200, still, onDone), e = ease(p), x = st.pax, mx = Math.max(...x.months), mn = Math.min(...x.months.filter(v => v > 0)), top = x.months.indexOf(mx);
  return (
    <>
      <Eyebrow>Passengers flown</Eyebrow>
      <div className="ys-big" style={{ color: "var(--yir-day)" }}>{nf(x.total * e)}</div>
      <Rise d={0.2} className="ys-sub">That's about <N n={x.avgSector} one="passenger" /> on each sector and <N n={x.avgMonth} one="passenger" /> a month.</Rise>
      <Rise d={0.3} className="ys-cols">
        {x.months.map((m, i) => {
          const q = ease((p * 1.5 - i * 0.06) / 0.7);
          return <div key={i}><em style={{ opacity: Math.max(0, (q - 0.7) / 0.3) }}>{m >= 1000 ? `${(m / 1000).toFixed(1)}k` : m || ""}</em><b style={{ height: `${m / mx * 86 * q}%`, background: scale(mx === mn ? 1 : (m - mn) / (mx - mn)) }} /><span>{MONTHS[i][0]}</span></div>;
        })}
      </Rise>
      <Rise d={0.5} className="ys-sub"><b>{MONTHS[top]}</b> was the busiest month, with <N n={mx} one="passenger" />.{x.sectors < st.sectors && <> Passenger counts were recorded on <b>{nf(x.sectors)}</b> of your <b>{nf(st.sectors)}</b> sectors.</>}</Rise>
    </>
  );
}

export function Records({ st, active, still, onDone }) {
  useRun(active, 1700, still, onDone);
  const km = k => `${nf(k)} km (${nf(k / KM_PER_NM)} NM)`;
  const rows = [
    st.longest && ["Longest sector", `${st.longest.a} → ${st.longest.b}`, `${km(st.longest.km)} in one flight.`, st.longest.a, st.longest.b],
    st.shortest && ["Shortest sector", `${st.shortest.a} → ${st.shortest.b}`, `Only ${km(st.shortest.km)}.`, st.shortest.a, st.shortest.b],
    st.longestTime && ["Longest by time", `${st.longestTime.a} → ${st.longestTime.b}`, `${toHHMM(st.longestTime.mins)} in the air${st.longestTime.day > 0 ? `, on ${dayLabel(st.longestTime.day, st.longestTime.month)}` : ""}.`, st.longestTime.a, st.longestTime.b],
    st.busiestDay && ["Busiest day", dayLabel(st.busiestDay.d, st.busiestDay.m), `${plural(st.busiestDay.n, "sector")} in one day${st.busiestDay.mins > 0 ? `, ${toHHMM(st.busiestDay.mins)} of block time` : ""}.`],
  ].filter(Boolean);
  return (
    <>
      <Eyebrow>Records</Eyebrow>
      <div className="ys-cards2">
        {rows.map(([k, r, m, a, b], i) => <Card key={k} k={k} d={0.1 + i * 0.28} flags={a && <Pair a={a} b={b} />}><span className="ys-r">{r}</span><span className="ys-m">{m}</span></Card>)}
      </div>
    </>
  );
}

const barWidth = (p, i, v, mx) => v / mx * 100 * ease((p * 1.4 - i * 0.08) / 0.8);

export function Routes({ st, active, still, onDone }) {
  const p = useRun(active, 1900, still, onDone), mx = Math.max(...st.routes.map(r => r.n)), mn = Math.min(...st.routes.map(r => r.n));
  const card = (r, i) => (
    <Card key={i} k={i === 0 ? "Most flown" : "Sector"} d={0.1 + i * 0.18} hero={i === 0} flags={<Pair a={r.a} b={r.b} />}>
      <span className="ys-r">{r.a} ⇄ {r.b}</span>
      <span className="ys-m">{i === 0 ? <>You flew this one</> : <>Flown</>} <b>{nf(r.n * ease((p * 1.4 - i * 0.08) / 0.8))}</b> {r.n === 1 ? "time" : "times"}.</span>
      <span className="ys-t"><i style={{ width: `${barWidth(p, i, r.n, mx)}%`, background: scale(mx === mn ? 1 : (r.n - mn) / (mx - mn)) }} /></span>
    </Card>
  );
  return (
    <>
      <Eyebrow>Most flown sectors · either direction</Eyebrow>
      <div className="ys-cards1">{card(st.routes[0], 0)}{st.routes.length > 1 && <div className="ys-cards2">{st.routes.slice(1).map((r, j) => card(r, j + 1))}</div>}</div>
    </>
  );
}

export function Aircraft({ st, active, still, onDone }) {
  const p = useRun(active, 1700, still, onDone), types = st.types.slice(0, 4), mx = types[0][1], total = st.types.reduce((t, r) => t + r[1], 0);
  return (
    <>
      <Eyebrow>Aircraft · block hours</Eyebrow>
      <div className="ys-cards1">
        {types.map(([name, mins], i) => (
          <Card key={name} k={makerOf(name) || "Aircraft"} d={0.1 + i * 0.22} flags={null}>
            <div className="ys-head"><span className="ys-r big">{name}</span><span className="ys-v">{toHHMM(Math.round(mins * ease((p * 1.4 - i * 0.08) / 0.8)))}</span></div>
            <span className="ys-t"><i style={{ width: `${barWidth(p, i, mins, mx)}%`, background: scale(1 - i / Math.max(1, types.length)) }} /></span>
            <span className="ys-m">{Math.round(mins / total * 100)}% of your block hours.</span>
          </Card>
        ))}
      </div>
    </>
  );
}

export function Away({ st, active, still, onDone }) {
  const p = useRun(active, 2200, still, onDone), e = ease(p), a = st.away, list = a.countries.slice(0, 10);
  return (
    <>
      <Eyebrow>Away from home</Eyebrow>
      <Rise d={0.1} className="ys-three">
        <div><div className="ys-big small" style={{ color: "var(--yir-hi)" }}>{Math.round(a.airports * e)}</div><div className="ys-sub">airports</div></div>
        <div><div className="ys-big small" style={{ color: "var(--yir-hi)" }}>{Math.round(a.countries.length * e)}</div><div className="ys-sub">countries</div></div>
        {a.busiest && <div><div className="ys-big small" style={{ color: "var(--yir-mid)" }}>{a.busiest.icao}</div><div className="ys-sub">most visited · {a.busiest.n}</div></div>}
      </Rise>
      <Rise d={0.2} className="ys-sub">You landed at <N n={a.airports} one="airport" /> in <N n={a.countries.length} one="country" many="countries" /> away from home.{a.busiest && <> <b>{a.busiest.icao}</b> had the most landings, <b>{a.busiest.n}</b>.</>}</Rise>
      {list.length > 0 && <Eyebrow d={0.3}>Landings per country</Eyebrow>}
      <div className="ys-cards2">
        {list.map((c, i) => (
          <div key={c.name} className="ys-card ys-fcard ys-pop" style={{ "--d": `${0.3 + i * 0.12}s` }}>
            {c.iso ? <Flag iso={c.iso} /> : <span className="ys-flag" />}
            <span className="ys-n">{c.name}</span>
            <span className="ys-c">{Math.round(c.n * ease((p * 1.3 - i * 0.05) / 0.8))}</span>
          </div>
        ))}
      </div>
      {a.countries.length > list.length && <Rise d={1.5} className="ys-sub">and <N n={a.countries.length - list.length} one="more country" many="more countries" />.</Rise>}
    </>
  );
}

export function Summary({ st, active, still, onDone, onAgain, onClose }) {
  useRun(active, 1300, still, onDone);
  const dayPct = st.totalMins > 0 ? Math.round(st.dayMins / st.totalMins * 100) : null, pfPct = Math.round(st.pf / st.sectors * 100);
  const cells = [
    ["Sectors", nf(st.sectors), "var(--yir-hi)"],
    st.totalMins > 0 && ["Block hours", nf(st.totalMins / 60), "var(--yir-mid)"],
    st.pax.sectors > 0 && ["Passengers", nf(st.pax.total), "var(--yir-day)"],
    st.km > 0 && ["Distance", `${nf(st.facts.nm)} NM`, "var(--yir-mid)"],
    st.km > 0 && ["Around Earth", `${st.facts.laps.toFixed(1)}×`, "var(--yir-hi)"],
    dayPct !== null && ["Day / night", `${dayPct} / ${100 - dayPct}`, "var(--yir-day)"],
    ["PF / PM", `${pfPct} / ${100 - pfPct}`, "var(--yir-pm)"],
    st.away.airports > 0 && ["Airports away", nf(st.away.airports), "var(--yir-hi)"],
    st.away.countries.length > 0 && ["Countries away", nf(st.away.countries.length), "var(--yir-hi)"],
  ].filter(Boolean);
  return (
    <>
      <Eyebrow>{st.year} in the air</Eyebrow>
      <div className="ys-grid8">{cells.map(([k, v, c], i) => <div key={k} className="ys-cell ys-pop" style={{ "--d": `${i * 0.09}s` }}><span className="ys-v" style={{ color: c }}>{v}</span><span className="ys-k">{k}</span></div>)}</div>
      <Rise d={0.9} className="ys-sub">See you in {st.year + 1}. Fly safe.</Rise>
      <Rise d={1} className="ys-btns"><button type="button" onClick={onAgain}>↻ WATCH AGAIN</button><button type="button" onClick={onClose}>CLOSE</button></Rise>
    </>
  );
}
