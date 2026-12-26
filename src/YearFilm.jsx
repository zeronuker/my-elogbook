import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./yearFilm.css";
import DrawnLoader from "@brand/DrawnLoader";
import { getCoords } from "./airportCoords";
import { FONT_FAMILIES } from "./logbookConstants";
import cities from "./airportCities.json";
import { H, LOGO_FONT, W } from "./yearFilm/lib.js";
import { freePlanets, holdPlanets, loadPlanets } from "./yearFilm/gl.js";
import { makeFilm } from "./yearFilm/film.js";
import { makeMusic } from "./yearFilm/music.js";
import { loadFlags } from "./yearFilm/flags.js";
import earth from "./assets/film/film-earth.jpg";
import land from "./assets/film/film-land.jpg";
import lights from "./assets/film/film-lights.jpg";
import moon from "./assets/film/film-moon.jpg";
import relief from "./assets/film/film-relief.jpg";

// Year in Review as a film. Tap the right side or swipe up or left for the next chapter, tap the left third or swipe back,
// hold to pause. When it ends it is made into a video on this device, ready to share. Nothing is uploaded.
// audio: an AudioContext made while the play button was pressed, because iPad and iPhone allow sound only from a press.
const PLANETS = { earth, land, lights, moon, relief };
const HOLD_MS = 250, SWIPE_PX = 40;
const cityOf = icao => cities[icao] || icao;
const canMake = async () => typeof VideoEncoder !== "undefined"
  && (await VideoEncoder.isConfigSupported({ codec: "avc1.4d0028", width: 720, height: 1280, bitrate: 3.5e6 }).catch(() => ({}))).supported === true;

const Icon = ({ d }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const SPEAKER = "M4 9.5h3.5L12 5.5v13l-4.5-4H4z", SOUND_ON = `${SPEAKER}M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11`, SOUND_OFF = `${SPEAKER}M16 9.5l5 5M21 9.5l-5 5`;

export default function YearFilm({ st, year, settings, audio, closing, onClose }) {
  const still = settings.animEnabled === false || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const face = FONT_FAMILIES[settings.fontType] || FONT_FAMILIES.jetbrains;
  const [flags] = useState(() => new Map());       // filled while the film loads
  const film = useMemo(() => makeFilm(st, { getCoords, cityOf, flags, face }), [st, flags, face]);
  const [file, setFile] = useState(null);          // the video, kept when the film is watched again
  const [able, setAble] = useState(null);          // can this device make a video?
  useEffect(() => { canMake().then(setAble); }, []);
  const stops = useMemo(() => film.chapters.flatMap(c => c.stops), [film]);
  const [phase, setPhase] = useState("loading");   // loading, playing, paused, ended, failed
  const [muted, setMuted] = useState(false);
  const [name, setName] = useState("");            // the chapter, for screen readers

  const outer = useRef(null), canvas = useRef(null), fill = useRef(null), press = useRef(null);
  const run = useRef({ at: 0, stop: 0, node: null, gain: null, start: 0, raf: 0, music: null, gone: false });   // the playing film, changed many times a second

  const paint = useCallback(() => {
    const p = run.current;
    if (!canvas.current) return;   // closing: a frame can land after the screen is gone, before the clean-up stops it
    film.draw(canvas.current.getContext("2d", { alpha: false }), Math.min(p.at, film.dur - 0.001));
    fill.current.style.transform = `scaleX(${still ? (p.stop + 1) / stops.length : Math.min(1, p.at / film.dur)})`;
    setName(film.chapters.findLast(c => Math.min(p.at, film.dur - 0.001) >= c.start).name);
  }, [film, still, stops]);

  const halt = useCallback(() => { const p = run.current; cancelAnimationFrame(p.raf); if (p.node) { p.node.onended = null; p.node.stop(); p.node = null; } }, []);
  const play = useCallback(async () => {
    const p = run.current;
    halt();
    try { await loadPlanets(PLANETS); } catch { setPhase("failed"); return; }   // the device may have dropped the globe while the app was away
    if (p.gone || audio.state === "closed") return;   // closed while the globe was loading
    await Promise.race([audio.resume(), new Promise(r => setTimeout(r, 400))]);
    if (p.gone || p.node) return;
    if (audio.state !== "running") { setPhase("paused"); return; }   // sound needs one more press
    if (p.at >= film.dur) p.at = 0;
    const from = p.at;
    p.node = audio.createBufferSource(); p.node.buffer = p.music; p.node.connect(p.gain);
    p.start = audio.currentTime + 0.06 - from; p.node.start(audio.currentTime + 0.06, from);
    const tick = () => {
      p.at = Math.max(from, audio.currentTime - p.start);   // the sound is the clock, so picture and beat stay together
      paint();
      if (p.at >= film.dur) { halt(); setPhase("ended"); return; }
      p.raf = requestAnimationFrame(tick);
    };
    p.raf = requestAnimationFrame(tick);
    setPhase("playing");
  }, [audio, film, halt, paint]);
  const pause = useCallback(() => { if (run.current.node) { halt(); setPhase("paused"); } }, [halt]);

  // step to another chapter (or, with animations off, to another picture)
  const go = useCallback(by => {
    const p = run.current;
    if (still) {
      p.stop = Math.max(0, Math.min(stops.length - 1, p.stop + by)); p.at = stops[p.stop]; paint();
      setPhase(p.stop === stops.length - 1 ? "ended" : "paused");
      return;
    }
    const list = film.chapters, i = list.findLastIndex(c => p.at >= c.start), to = by < 0 && p.at - list[i].start > 1.5 ? i : i + by;   // back first returns to the start of this chapter
    if (to >= list.length) return;
    halt(); p.at = list[Math.max(0, to)].start; paint(); play();
  }, [film, halt, paint, play, still, stops]);
  const again = () => { run.current.at = 0; run.current.stop = 0; if (still) go(0); else play(); };

  useEffect(() => {
    const p = run.current;
    let live = true;
    p.gone = false; holdPlanets();
    p.gain = audio.createGain(); p.gain.connect(audio.destination);
    canvas.current.width = W; canvas.current.height = H;
    outer.current.focus();
    const was = document.body.style.overflow; document.body.style.overflow = "hidden";
    globalThis.caches?.delete("story-media").catch(() => {});   // the old story's photos, kept on the device until now
    const words = [year, ...film.words, "0123456789"].join("");   // so letters outside plain Latin are fetched too
    Promise.all([loadPlanets(PLANETS), makeMusic(film), document.fonts.load(`500 40px ${face}`, words), document.fonts.load(LOGO_FONT, "C"), loadFlags(st.away.countries.map(c => c.name)).then(got => got.forEach((v, k) => flags.set(k, v)))])
      .then(([, music]) => { if (!live) return; p.music = music; if (still) go(0); else { paint(); play(); } })
      .catch(err => { console.error("Year in Review film:", err); if (live) setPhase("failed"); });
    const away = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", away);
    return () => { live = false; p.gone = true; halt(); document.removeEventListener("visibilitychange", away); document.body.style.overflow = was; freePlanets(); };
  }, [audio, face, film, flags, go, halt, paint, pause, play, st, still, year]);

  // a button that goes away takes the keyboard with it, so hand it back to the film
  useEffect(() => { if (!outer.current.contains(document.activeElement)) outer.current.focus(); }, [phase]);

  const mute = () => { run.current.gain.gain.value = muted ? 1 : 0; setMuted(!muted); };
  const ready = phase === "playing" || phase === "paused" || phase === "ended";

  // press: a short tap steps, holding pauses until let go, a swipe steps
  const onPointerDown = e => {
    if (!ready || e.target.closest("button, .yf-panel")) return;
    const g = press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, held: false };
    e.currentTarget.setPointerCapture(e.pointerId);
    g.timer = setTimeout(() => { if (run.current.node) { g.held = true; halt(); } }, HOLD_MS);
  };
  const onPointerEnd = e => {
    const g = press.current;
    if (!g || e.pointerId !== g.id) return;
    press.current = null; clearTimeout(g.timer);
    if (g.held) { play(); return; }
    if (e.type !== "pointerup") return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y, far = Math.abs(dx) > Math.abs(dy) ? dx : dy, box = canvas.current.getBoundingClientRect();
    if (Math.abs(far) > SWIPE_PX) go(far < 0 ? 1 : -1);
    else if (phase === "paused" && !still) play();
    else go(e.clientX - box.left < box.width / 3 ? -1 : 1);
  };
  const onKeyDown = e => {
    if (e.key === "Escape") { onClose(); return; }
    if (!ready || e.target.closest("button")) return;
    if (e.key === " " && !still) { e.preventDefault(); if (run.current.node) pause(); else play(); }
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (by) { e.preventDefault(); go(by); }
  };

  return createPortal(
    <div ref={outer} className={`yf elb-fade${closing ? " elb-closing" : ""}`} role="dialog" aria-modal="true" aria-label={`${year} Year in Review`} tabIndex={-1} onKeyDown={onKeyDown}>
      <div className="yf-stage" onPointerDown={onPointerDown} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
        <canvas ref={canvas} role="img" aria-label={name} />
        <div className="yf-bar" aria-hidden="true"><i ref={fill} /></div>
        <div className="yf-head">
          <button type="button" aria-label={muted ? "Sound on" : "Sound off"} aria-pressed={muted} onClick={mute} style={still ? { visibility: "hidden" } : undefined}><Icon d={muted ? SOUND_OFF : SOUND_ON} /></button>
          <button type="button" aria-label="Close" onClick={onClose}><Icon d="M6 6l12 12M18 6L6 18" /></button>
        </div>
        {phase === "loading" && <div className="yf-mid"><DrawnLoader art="book" message="Loading your year" /></div>}
        {phase === "failed" && <div className="yf-mid"><p>This device could not show the film. Close it and try again.</p></div>}
        {phase === "paused" && !still && <div className="yf-mid"><button type="button" className="cb-btn cb-btn--primary" onClick={play}>Play</button></div>}
        {phase === "ended" && <EndPanel able={able} film={film} music={run} year={year} file={file} onFile={setFile} onAgain={again} />}
      </div>
    </div>,
    document.body,
  );
}

// Under the last picture: watch again, or share. The video is started as soon as the film ends, because iPad and iPhone open the
// share options only for a few seconds after a tap: once the video is ready, a tap opens them at once.
function EndPanel({ able, film, music, year, file, onFile, onAgain }) {
  const [done, setDone] = useState(0);             // 0 to 1 while the video is being made
  const [wanted, setWanted] = useState(false);     // Share video was tapped before the video was ready
  const [note, setNote] = useState("");
  const want = useRef(false);

  const share = useCallback(async f => {
    want.current = false; setWanted(false); setNote("");
    if (navigator.canShare?.({ files: [f] })) {
      try { await navigator.share({ files: [f] }); } catch (err) { if (err.name !== "AbortError") setNote("Your video is ready. Tap Share video."); }   // the tap was too long ago
      return;
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    setNote("Saved to your downloads.");
  }, []);

  const make = useCallback(async live => {
    try {
      const [{ makeVideo }] = await Promise.all([import("./yearFilm/video.js"), loadPlanets(PLANETS)]);
      const blob = live() && await makeVideo(film, music.current.music, v => { if (live()) setDone(v); return live(); });
      if (!blob || !live()) return;
      const f = new File([blob], `year-in-review-${year}.mp4`, { type: "video/mp4" });
      onFile(f); if (want.current) share(f);
    } catch (err) {
      console.error("Year in Review video:", err);
      if (live()) { setDone(null); if (want.current) setNote("The video could not be made. Close other apps and try again."); want.current = false; setWanted(false); }
    }
  }, [film, music, onFile, share, year]);

  const on = useRef(false);
  useEffect(() => {
    let here = true; on.current = true;
    if (able && !file) make(() => here);   // eslint-disable-line react-hooks/set-state-in-effect -- it sets state only later, as the video grows
    return () => { here = false; on.current = false; };
  }, [able]); // eslint-disable-line react-hooks/exhaustive-deps -- once, when the film ends

  const press = () => {
    if (file) { share(file); return; }
    want.current = true; setWanted(true); setNote("");
    if (done === null) { setDone(0); make(() => on.current); }   // it failed before: try again
  };
  return (
    <div className="yf-panel">
      {wanted && <div className="yf-make" role="progressbar" aria-label="Making the video" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(done * 100)}><i style={{ transform: `scaleX(${done})` }} /></div>}
      <div className="yf-btns">
        <button type="button" className="cb-btn" onClick={onAgain}>Watch again</button>
        {able && <button type="button" className="cb-btn cb-btn--primary" onClick={press} disabled={wanted}>{wanted ? `Making ${Math.round(done * 100)}%` : "Share video"}</button>}
      </div>
      {able === false && <p>This device cannot make a video to share. Try a newer phone, iPad or computer.</p>}
      {wanted && <p>Keep this screen open until it finishes.</p>}
      <p role="status">{note}</p>
    </div>
  );
}
