import { Component, Suspense, lazy, useMemo, useState } from "react";
import "./yearReview.css";
import { useExitAnim } from "./useExitAnim";
import { calcFlightTimes, parseHHMM } from "./logbookCalculations";
import { getCoords } from "./airportCoords";
import { computeYearStats } from "./yearStats.js";

// Year in Review: the Annual Overview heading of a finished year, styled as a button that opens the full-screen film.
// The film loads only when someone presses play, so it adds nothing to the app's start-up.
const YearFilm = lazy(() => import("./YearFilm.jsx"));

function Entry({ data, year, settings, paxOf, uid, children }) {
  const [open, setOpen] = useState(null);   // { audio, id } while the film shows. iPad and iPhone allow sound only when it starts inside the press.
  const film = useExitAnim(!!open, open); // keeps the film on screen while it fades out
  const play = () => { const ac = new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); setOpen({ audio: ac, id: Date.now() }); };
  const close = () => { open?.audio.close(); setOpen(null); };
  const latest = useMemo(() => computeYearStats(data, year, (row, m) => {
    const ft = calcFlightTimes(row, settings.dayNightMethod, year, m);
    const mins = keys => keys.reduce((t, k) => t + parseHHMM(ft[k] || ""), 0);
    return { day: mins(["dayP1", "dayP1US", "dayP2"]), night: mins(["nightP1", "nightP1US", "nightP2"]) };
  }, getCoords, settings.homeBase, (row, m) => paxOf(row, m, year)), [data, year, settings.dayNightMethod, settings.homeBase, paxOf]);
  // The app reloads its data whenever its window comes back. Keep the same numbers object unless a number really changed,
  // or the film starts over and takes Share video away.
  const [st, setSt] = useState(latest);
  if (st !== latest && JSON.stringify(st) !== JSON.stringify(latest)) setSt(latest);
  if (!st.sectors) return <div className="yir-title">{children}</div>;
  return (
    <>
      <button className="yir-play" type="button" aria-label={`Play your ${year} story`} onClick={play}>
        <span className="yir-title">{children}</span>
        <span className="yir-hint">
          <svg viewBox="0 0 24 24" width="8" height="8" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor" /></svg>
          CLICK TO PLAY
        </span>
      </button>
      <Suspense fallback={null}>{film.mounted && <YearFilm key={film.payload.id} st={st} year={year} uid={uid} settings={settings} audio={film.payload.audio} closing={film.closing} onClose={close} />}</Suspense>
    </>
  );
}

// If anything in the film fails, the rest of Flight Summary keeps working.
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err) { console.error("Year in Review failed:", err); }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function YearInReview(props) {
  return <Boundary key={props.year}><Entry {...props} /></Boundary>;
}
