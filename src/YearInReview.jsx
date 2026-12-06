import { Component, Suspense, lazy, useMemo, useState } from "react";
import "./yearReview.css";
import { useExitAnim } from "./useExitAnim";
import { calcFlightTimes, parseHHMM } from "./logbookCalculations";
import { getCoords } from "./airportCoords";
import { computeYearStats } from "./yearStats.js";

// Year in Review: the Annual Overview heading of a finished year, styled as a button that opens the full-screen story.
// The story (with its photos and flags) loads only when someone presses play, so it adds nothing to the app's start-up.
const YearStory = lazy(() => import("./YearStory.jsx"));

function Entry({ data, year, settings, paxOf, children }) {
  const [playing, setPlaying] = useState(false);
  const story = useExitAnim(playing); // keeps the story on screen while it fades out
  const st = useMemo(() => computeYearStats(data, year, (row, m) => {
    const ft = calcFlightTimes(row, settings.dayNightMethod, year, m);
    const mins = keys => keys.reduce((t, k) => t + parseHHMM(ft[k] || ""), 0);
    return { day: mins(["dayP1", "dayP1US", "dayP2"]), night: mins(["nightP1", "nightP1US", "nightP2"]) };
  }, getCoords, settings.homeBase, (row, m) => paxOf(row, m, year)), [data, year, settings.dayNightMethod, settings.homeBase, paxOf]);
  if (!st.sectors) return <div className="yir-title">{children}</div>;
  return (
    <>
      <button className="yir-play" type="button" aria-label={`Play your ${year} story`} onClick={() => setPlaying(true)}>
        <span className="yir-title">{children}</span>
        <span className="yir-hint">
          <svg viewBox="0 0 24 24" width="8" height="8" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor" /></svg>
          CLICK TO PLAY
        </span>
      </button>
      <Suspense fallback={null}>{story.mounted && <YearStory st={st} year={year} settings={settings} closing={story.closing} onClose={() => setPlaying(false)} />}</Suspense>
    </>
  );
}

// If anything in the story fails, the rest of Flight Summary keeps working.
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err) { console.error("Year in Review failed:", err); }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function YearInReview(props) {
  return <Boundary key={props.year}><Entry {...props} /></Boundary>;
}
