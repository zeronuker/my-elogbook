import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./mapView.css";
import { getCoords } from "./airportCoords";
import { MONTHS } from "./logbookCalculations";
import { MAP_COLORS, ROUTE_COLOR_ARR, BASEMAPS, defaultBasemap, createBasePanes, mountBasemap, lerpColor, mountPovMap } from "./mapBase";
import { drawSky, skyAt } from "./povSky";
import {
  collectSectors, periodRange, buildScene, posOn, heading, countUpTo, ease, routeWidth, fromUnit, toUnit,
  smoothstep, povSkyMix, povSectorPoses, povSlotMs, povCamera, povBlend, povEngage, povFlat, povEdgeZoom, povProjection, povOverview, povAltitude, povViewer,
  POV_GAP_MS, POV_ENGAGE_MS, POV_GROUND_MS,
} from "./mapViewData";
import MapTimeline, { SPEED_MIN, SPEED_MAX } from "./MapTimeline";
import MapExportModal from "./MapExportModal";
import DatePicker from "@brand/DatePicker";
import DrawnLoader from "@brand/DrawnLoader";
import { motionOff, showInner, hideInner } from "@brand/motion";
import { povTiles, flatTiles, fetchTiles } from "./povPrefetch";
import * as packs from "./offlinePacks";
import { packUsable } from "./offlinePacksCore";
import { useExitAnim } from "./useExitAnim";
import { Lockable, LockedLabel, usePaidPlan } from "./PaidPlan";

// Logbook MAP view: where you flew in a month, a year or a range of dates. Leaflet draws the basemap; one canvas on top draws the routes,
// airports, labels and the aircraft. The engine below (plain functions over one mutable object `E`) runs playback, the
// follow camera and drawing from a single animation frame loop.

const MON3 = MONTHS.map(m => m.slice(0, 3).toUpperCase());
const pad2 = n => String(n).padStart(2, "0");
const PLANE = new Path2D("M8 0L-2 -1.6L-3 -6L-5 -6L-4 -1.4L-8 -1.2L-9 -3L-10.5 -3L-9.5 0L-10.5 3L-9 3L-8 1.2L-4 1.4L-5 6L-3 6L-2 1.6Z");
const MINT = "#3FE0C5";
const SCOPES = ["month", "year", "range"];
const HOLD_MS = 1000;   // after you stop touching the map, follow takes the camera back

const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable — the choice just isn't remembered */ } },
};

// ── engine ──────────────────────────────────────────────────────────────────

const request = E => { if (!E.raf) E.raf = requestAnimationFrame(t => frame(E, t)); };
// POV: the chase view on the tilted map, while following with the POV camera picked (it needs the map tiles: online, or the
// downloaded map pack).
const povOn = E => E.follow && E.followStyle === "pov" && E.povOk;
// How long sector s plays at the current speed: longer routes get longer slots (the same curve the map export uses).
// In POV each sector plays longer, by its own distance.
const slotMs = (lenMax, speed, s, pov) => pov ? povSlotMs(s.km, speed) : (450 + 1550 * Math.sqrt(s.route.len / lenMax)) / speed;
// In POV the next take-off waits while the camera glides over when sector i (0-based) leaves from somewhere else
const povGap = (sectors, i) => i > 0 && sectors[i].dep !== sectors[i - 1].arr;
// Time left from sector index `from`: the unfinished part of the sector in the air (tail) plus every slot after it,
// and in POV the glides between them (the one before `from` too, unless it is under way or nothing has flown yet)
const remainMs = (sectors, speed, lenMax, from, tail = 0, pov = false, gapDone = true) => {
  let t = tail;
  for (let i = from; i < sectors.length; i++) {
    t += slotMs(lenMax, speed, sectors[i], pov);
    if (pov && povGap(sectors, i) && (i > from || !gapDone)) t += POV_GAP_MS / speed;
  }
  return t;
};

function setCut(E, n) {
  E.cut = n;
  E.ui.setCut(n);
  E.labelDirty = true;
  request(E);
}
function clearFlyers(E) { E.flyers = []; E.pending.clear(); }
function stopPlay(E) {
  E.pl = null;
  E.ui.setPlaying(false);
  E.pf?.ctl.abort();
  E.pf = null;
  E.ui.setLoading(false);
}
function startPlay(E) {
  if (!E.sectors.length) return;
  if (E.cut >= E.sectors.length) setCut(E, 0);
  const hold = (povOn(E) && !!E.gl) || flatAhead(E);   // following, the first tiles load before take-off
  E.pl = { next: E.cut + 1, end: 0, flown: false, gap: null, hold: hold ? performance.now() : 0 };
  E.ui.setPlaying(true);
  E.ui.setLoading(hold);
  request(E);
}

// A sector starts: the aircraft leaves. A route's first flight keeps the route itself hidden until it lands.
// When the next sector leaves from where this one lands, the last quarter of this sector's time is the aircraft turning
// on the spot from the way it landed to the way it will take off. The flight itself takes the other three quarters.
function fire(E, s, now, slot) {
  const r = s.route;
  const first = countUpTo(r.flights, s.si - 1) === 0;
  if (first) E.pending.add(r);
  const next = E.sectors[s.si];   // si counts from 1, so this is the sector after s
  const turns = !!next && next.dep === s.arr;
  const dur = turns ? slot * 0.75 : slot;
  E.flyers.push({
    s, r, rev: s.rev, t0: now, dur, life: Math.max(dur * 1.35, slot), first, landed: false,
    turn: slot - dur, from: turns ? heading(r, s.rev, 1) : 0, to: turns ? heading(next.route, next.rev, 0) : 0,
  });
}
function landed(E, F, now) {
  if (F.landed) return;
  F.landed = true;
  if (E.pending.delete(F.r)) F.r.fadeAt = now;
}

const rangeOf = r => {
  if (!r.bb) r.bb = [Math.min(...r.u), Math.max(...r.u), Math.min(...r.v), Math.max(...r.v)];
  return r.bb;
};

// The camera where everything in the period fits.
function fitView(E) {
  const { w, h } = E.view || { w: 800, h: 500 };
  const fit0 = Math.log2(w / 256);
  if (!E.scene.routes.size) return { u: 0.5, v: 0.4, z: Math.max(1, fit0) };
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  E.scene.routes.forEach(r => { const b = rangeOf(r); u0 = Math.min(u0, b[0]); u1 = Math.max(u1, b[1]); v0 = Math.min(v0, b[2]); v1 = Math.max(v1, b[3]); });
  const pad = w < 640 ? 34 : 56;
  const z = Math.log2(Math.min((w - 2 * pad) / (Math.max(u1 - u0, 1e-6) * 256), (h - 2 * pad) / (Math.max(v1 - v0, 1e-6) * 256)));
  return { u: (u0 + u1) / 2, v: (v0 + v1) / 2, z: Math.max(1, fit0, Math.min(z, fit0 + 2.8)) };
}

// Moves the camera. Leaflet's own flyTo moves the view the same way, frame by frame.
function camTo(E, u, v, z) {
  const map = E.map;
  if (!E.camBusy) { E.camBusy = true; map._moveStart(true, false); }
  const [lat, lng] = fromUnit(u, v);
  // { pinch: true } is what a pinch-zoom passes: it makes the tile layer re-anchor on every move, not only when the zoom changes
  map._move(L.latLng(lat, lng), Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), z)), { pinch: true });
  E.camMoved = true;
}
function flyTo(E, to, animate) {
  const map = E.map;
  const z0 = map.getZoom(), S = 256 * 2 ** z0, c = map.project(map.getCenter(), z0);
  if (!animate) { const [lat, lng] = fromUnit(to.u, to.v); map.setView([lat, lng], to.z, { animate: false }); E.tween = null; return; }
  E.tween = { t0: performance.now(), dur: 750, u0: c.x / S, v0: c.y / S, z0, ...to };
  request(E);
}

// Follow: "close" (shown as Chase) stays on the aircraft at a close zoom. "cruise" (Cinematic) is close at both ends of
// the flight and wide in the middle, where the whole route is in view. followTarget is where the camera looks for flight
// time fraction u of a flight lasting dur, in unit space on the aircraft's copy of the world.
const camOf = map => { const z = map.getZoom(), S = 256 * 2 ** z, c = map.project(map.getCenter(), z); return { u: c.x / S, v: c.y / S, z }; };
const tauOf = dur => Math.max(40, Math.min(220, dur * 0.10));   // how fast the camera closes a jump: quick for short sectors
function followTarget(E, r, rev, dur, u) {
  const { w, h } = E.view;
  const fit0 = Math.log2(w / 256), close = fit0 + 6;   // close: about 600 km across, at any screen width
  const p = posOn(r, rev, ease(u));
  if (E.followStyle !== "cruise") return { u: p[0], v: p[1], z: close };
  const b = rangeOf(r), pad = w < 640 ? 50 : 90;
  const fz = Math.max(fit0, Math.min(fit0 + Math.log2(12),
    Math.log2(Math.min((w - 2 * pad) / (Math.max(b[1] - b[0], 1e-6) * 256), (h - 2 * pad) / (Math.max(b[3] - b[2], 1e-6) * 256)))));
  const bu = (b[0] + b[1]) / 2, bv = (b[2] + b[3]) / 2;
  // 0 at take-off and landing, 1 mid-flight. A sector too short for the camera to get there (under 250 ms) stays close; over 700 ms it goes the full way.
  const depth = Math.max(0, Math.min(1, (dur - 250) / 450));
  const wide = ease(Math.min(1, Math.min(u, 1 - u) / 0.3)) * depth * depth * (3 - 2 * depth);
  // mid-flight shows the whole route, but never closer than 1.5 levels (about 2.8x) out from take-off, so short hops still zoom
  const wideZ = Math.min(fz, close - 1.5), z = close + (wideZ - close) * wide;
  // the centre heads for the middle of the route, but never so far that the aircraft leaves the screen
  const S = 256 * 2 ** z, lim = (d, half) => Math.max(-(half - pad), Math.min(half - pad, d * wide * S)) / S;
  return { u: p[0] + lim(bu - p[0], w / 2), v: p[1] + lim(bv - p[1], h / 2), z };
}
// The camera is locked on the target, plus an offset that fades out. The offset is taken afresh on a jump: a new sector,
// or the map moved by anything else (play starting, your hand, the fit button). Anything you do to the map hands control
// to you; a second after you stop, it eases back.
function followCam(E, now) {
  const dt = Math.min(64, now - (E.lastCam || now) || 16);
  E.lastCam = now;
  if (!E.follow || now < E.idleUntil || (E.followStyle === "pov" && E.gl)) return;
  let F = null;
  E.flyers.forEach(f => { if (now >= f.t0 && (!F || f.t0 > F.t0)) F = f; });
  if (!F || !E.view) return;
  const c = camOf(E.map), t = followTarget(E, F.r, F.rev, F.dur, Math.max(0, Math.min(1, (now - F.t0) / F.dur)));
  const tu = t.u + Math.round(c.u - t.u);   // the copy of the world nearest the camera
  const set = E.camSet;
  if (F !== E.camF || !set || set.u !== c.u || set.v !== c.v || set.z !== c.z) { E.camF = F; E.camOff = [c.u - tu, c.v - t.v, c.z - t.z]; }
  // slower to start when easing back after you let go
  const o = E.camOff, d = Math.exp(-dt / (tauOf(F.dur) + Math.max(0, 400 - (now - E.idleUntil))));
  o[0] *= d; o[1] *= d; o[2] *= d;
  camTo(E, tu + o[0], t.v + o[1], t.z + o[2]);
  E.camSet = camOf(E.map);
}

// POV: a MapLibre map over the Leaflet one, tilted behind the aircraft. It blends in from the flat view when a flight
// starts and back out to the flat overview after the last landing (or when Follow goes off), then hands back to Leaflet
// on that same view, so the swap can't be seen. A break in the chain pulls out flat, glides over and dives back in.
// Returns true while it holds the camera.
const flatPose = (u, v, zoom) => ({ u, v, zoom, pitch: 0, bearing: 0, pad: 0 });
const leafletPose = E => { const c = camOf(E.map); return flatPose(c.u, c.v, c.z - 1); };
const fitPose = E => { const f = fitView(E); return flatPose(f.u, f.v, f.z - 1); };
// The camera poses of a dive from the flat map to the chase view (or, read backwards, the pull-out), for loading ahead
const engagePoses = (flat, chase) => Array.from({ length: 9 }, (_, i) => povEngage(flat, chase, i / 8));
const POV_INTRO_MS = POV_ENGAGE_MS + POV_GROUND_MS;
function povShow(E, on) {
  E.glEl.classList.toggle("on", on);
  E.glEl.parentNode.classList.toggle("mv-pov", on);   // the flat map takes no touch and its buttons fade while POV is up
}
function paintSky(E, pose, view, s, rp, sNext, k, lat, lng, now) {
  const c = E.skyEl, d = E.dpr, W = Math.round(view.w * d), H = Math.round(view.h * d);
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  E.skyCtx.setTransform(d, 0, 0, d, 0, 0);
  drawSky(E.skyCtx, view.w, view.h, { bearing: pose.bearing, pitch: pose.pitch, zoom: pose.zoom, lat, pad: pose.pad * view.h, globe: 1 - E.pv.proj },
    povSkyMix(skyAt(s, rp, lat, lng, E.isLight), sNext && skyAt(sNext, 0, lat, lng, E.isLight), k), now, E.animate, E.skySt);
}
// POV loads the map ahead of the plane. Before take-off: the dive in from the flat map and the first sector, then the
// hidden map waits on the flat view the dive starts from until everything on it is drawn (5 s at most in all). While it
// flies it keeps the next ten sectors loading, one sector at a time, and after the last one the pull-out to the flat
// map. A sector's poses are walked a few per frame, so working out its tiles never stalls a frame.
// Cinematic and Chase (and Tail Cam while its map can't load) do the same with the flat map's CARTO tiles, along the
// follow camera's own path, with no dive, park or pull-out: the hold ends once the first sector's tiles are in.
const POV_AHEAD = 10, POV_HOLD_MS = 5000, POV_WALK = 6;
// The loader stays up at least two of its 2.1 s loops so it can be seen, even when the map is in sooner (looks only;
// not with animations off, when it is a still picture). POV_HOLD_MS stays the most it waits.
const LOADER_MIN_MS = 4200;
const loaderSeen = (E, now) => !E.animate || motionOff() || now - E.pl.hold >= LOADER_MIN_MS;
const TILE_OPTS = { updateWhenIdle: false, loadPad: 0.5, keepBuffer: 4, crossOrigin: true };   // keepBuffer: more tiles kept around the screen to fall back on
const flatBase = E => BASEMAPS[defaultBasemap(E.isLight)];
const flatAhead = E => E.follow && E.online && !(povOn(E) && E.gl) && !!flatBase(E).url;
// The follow camera along sector i: its target, plus the offset fading from `from` (where the camera is when play
// starts) or, when the sector leaves from somewhere else than the last one landed, from that landing
function flatSectorPoses(E, i, from) {
  const s = E.sectors[i], prev = E.sectors[i - 1], next = E.sectors[i + 1], view = E.view;
  const durOf = (s, next) => { const slot = slotMs(E.lenMax, E.speed, s, false); return next && next.dep === s.arr ? slot * 0.75 : slot; };
  const dur = durOf(s, next), t0 = followTarget(E, s.route, s.rev, dur, 0);
  if (!from && prev && prev.arr !== s.dep) from = followTarget(E, prev.route, prev.rev, durOf(prev, s), 1);
  const o = from ? [from.u - t0.u, from.v - t0.v, from.z - t0.z] : [0, 0, 0];
  o[0] -= Math.round(o[0]);   // the short way round the world
  const close = Math.log2(view.w / 256) + 6, half = view.w / 2;   // half a screen, in px at the closest zoom
  const at = u => { const t = followTarget(E, s.route, s.rev, dur, u), f = Math.exp(-u * dur / tauOf(dur)); return { u: t.u + o[0] * f, v: t.v + o[1] * f, z: t.z + o[2] * f }; };
  // the flight: close enough that the aircraft moves under half a screen between samples at its top speed (2x the average)
  const n = Math.max(20, Math.min(400, Math.ceil(4 * s.route.len * 256 * 2 ** close / half)));
  const us = Array.from({ length: n + 1 }, (_, k) => k / n);
  // the pan in: evenly through the offset as it fades to 1%, half a screen or a quarter zoom level a step
  const m = Math.min(400, Math.ceil(Math.hypot(o[0], o[1]) * 256 * 2 ** close / half + Math.abs(o[2]) / 0.25));
  for (let j = 1; j <= m; j++) us.push(Math.min(1, -tauOf(dur) * Math.log(Math.max(0.01, 1 - j / m)) / dur));
  return us.map(at);
}
const walkOf = (poses, withFlat = false) => {
  const out = [];
  for (let i = 0; i < poses.length; i += POV_WALK) out.push({ poses: poses.slice(i, i + POV_WALK), withFlat });
  return out;
};
// the hold ends: when the map is still flat, the camera dives in and the aircraft waits on the ground before take-off
function povGo(E, now) {
  const pl = E.pl;
  pl.hold = 0;
  E.ui.setLoading(false);
  if (povOn(E) && E.gl && !E.pv.mix) pl.end = now + POV_INTRO_MS / E.speed;
}
// The POV map's projection, which curls with the zoom on its own; set again only for a new screen size, since MapLibre
// reloads every tile when it is set
function povProj(E) {
  const edge = povEdgeZoom(E.view);
  if (edge !== E.pv.edge) { E.pv.edge = edge; E.gl.setProjection(povProjection(edge)); }
}
// the hidden map on a flat pose, the flat map's tiles fully on top
function povPark(E, pose) {
  const gl = E.gl, [lat, lng] = fromUnit(pose.u, pose.v);
  povProj(E);
  povFlatLayer(E, 1);
  gl.jumpTo({ center: [lng, lat], zoom: pose.zoom, pitch: 0, bearing: 0, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
}
function povFeed(E, now) {
  const pl = E.pl, gl = E.gl, flat = flatAhead(E);
  if (!pl || !(flat || (gl && povOn(E)))) { if (pl?.hold) povGo(E, now); return; }
  const n = E.sectors.length, view = E.view, base = flat ? flatBase(E) : null;
  const tpl = base && base.url.replace("{r}", L.Browser.retina ? "@2x" : "");
  if (E.pf && E.pf.tpl !== tpl) { E.pf.ctl.abort(); E.pf = null; }   // the camera or the theme changed mid-play: start again
  if (!E.pf) {
    const i = Math.max(0, pl.next - (pl.flown ? 2 : 1));
    E.pf = { ctl: new AbortController(), next: i, first: i, walk: [], urls: new Set(), busy: false, outro: false, start: null, parked: false, ready: false, tpl, subs: base?.subdomains };
    if (!flat && pl.hold && !E.pv.mix) {   // the dive in, from the flat map as it is now
      const s = E.sectors[i];
      E.pf.start = leafletPose(E);
      E.pf.walk = walkOf(engagePoses(E.pf.start, povCamera(s.route, s.rev, 0, view)), true);
    }
  }
  const pf = E.pf;
  if (pl.hold && (now - pl.hold > POV_HOLD_MS || (loaderSeen(E, now) && (pf.start ? pf.ready : pf.next > pf.first && !pf.busy && !pf.walk.length)))) povGo(E, now);
  if (pf.busy || (pl.hold && pf.parked)) return;
  if (pf.walk.length) {
    const c = pf.walk.shift();
    (pf.tpl ? flatTiles(pf.tpl, pf.subs, c.poses, view) : povTiles(gl, c.poses, view, c.withFlat)).forEach(u => pf.urls.add(u));
    if (pf.walk.length) return;
    pf.busy = true;
    fetchTiles([...pf.urls], pf.ctl.signal).then(() => { if (E.pf === pf) { pf.urls.clear(); pf.busy = false; request(E); } });
    return;
  }
  // what to load next
  if (pl.hold && pf.start && pf.next > pf.first) {   // the first sector is in: wait until the flat view is drawn
    povPark(E, pf.start);
    pf.parked = true;
    gl.once("idle", () => { if (E.pf === pf) { pf.ready = true; request(E); } });
  } else if (pf.next < n && pf.next <= pl.next - 2 + POV_AHEAD) {
    // the flat map's tiles are plain sums, so a whole sector at once
    pf.walk = pf.tpl ? [{ poses: flatSectorPoses(E, pf.next, pf.next === pf.first ? camOf(E.map) : null) }] : walkOf(povSectorPoses(E.sectors, pf.next, view));
    pf.next++;
  } else if (!pf.tpl && pf.next >= n && !pf.outro) {   // after the last landing: the pull-out to everything in the period
    const s = E.sectors[n - 1];
    pf.outro = true;
    pf.walk = walkOf(engagePoses(fitPose(E), povCamera(s.route, s.rev, 1, view)), true);
  }
}
// The flat map's tiles over the POV map at opacity op; hidden at 0, so it loads no tiles while it can't be seen
function povFlatLayer(E, op) {
  const pv = E.pv, gl = E.gl;
  if (op === pv.flatOp) return;
  const was = pv.flatOp;
  pv.flatOp = op;
  if (!gl.getLayer("pov-flat")) return;   // offline: both maps are our own style, so there is nothing to hand over
  if (!op !== !was) gl.setLayoutProperty("pov-flat", "visibility", op ? "visible" : "none");
  if (op) gl.setPaintProperty("pov-flat", "raster-opacity", op);
}
function povStep(E, now) {
  const dt = Math.min(64, now - (E.pvLast || now) || 16);
  E.pvLast = now;
  const gl = E.gl, pv = E.pv, view = E.view || { w: 800, h: 500 };
  let F = null;
  E.flyers.forEach(f => { if (now >= f.t0 && (!F || f.t0 > F.t0)) F = f; });
  const inAir = !!F && now - F.t0 < F.dur + F.turn;
  const want = !!gl && povOn(E) && ((!!E.pl && !E.pl.hold) || inAir);
  if (!want && !pv.mix) return false;
  const dir = want ? 1 : -1;
  if (dir !== pv.dir) {
    pv.dir = dir;
    if (dir > 0 && !pv.mix) {   // in from wherever the flat map is
      pv.flat = leafletPose(E);
      if (E.tip) E.tip.style.display = "none";
      povShow(E, true);
    }
    if (dir < 0) {   // out to everything in the period. The flat map, hidden underneath, goes there now so its tiles are in by the hand-back.
      pv.flat = fitPose(E);
      E.map.setView(fromUnit(pv.flat.u, pv.flat.v), pv.flat.zoom + 1, { animate: false });
    }
  }
  pv.mix = Math.max(0, Math.min(1, pv.mix + dir * dt * E.speed / POV_ENGAGE_MS));
  const G = E.pl && E.pl.gap;
  // whose time of day the sky shows, and on the ground between sectors the next one's it crossfades to
  let skyS = F && F.s, skyRp = F ? Math.max(0, Math.min(1, (now - F.t0) / F.dur)) : 0, skyNext = null, skyK = 0;
  if (G) {
    const prev = E.sectors[G.i - 2], next = E.sectors[G.i - 1], g = (now - G.t0) / G.dur;
    skyS = prev;
    skyRp = 1;
    skyNext = next;
    skyK = smoothstep(0, 1, g);
    const A = povCamera(prev.route, prev.rev, 1, view), B = povCamera(next.route, next.rev, 0, view);
    const M = povOverview(posOn(prev.route, prev.rev, 1), posOn(next.route, next.rev, 0), view);
    pv.chase = g < 0.5 ? povBlend(A, M, smoothstep(0, 0.5, g)) : povBlend(M, B, smoothstep(0.5, 1, g));
  } else if (E.pl && !E.pl.flown && E.sectors[E.pl.next - 1]) {   // the dive in: to the first sector's take-off, where the aircraft waits
    const s = E.sectors[E.pl.next - 1];
    pv.chase = povCamera(s.route, s.rev, 0, view);
    skyS = s;
    skyRp = 0;
  } else if (F) {
    const age = now - F.t0, u = age / F.dur;
    if (u < 1) pv.chase = povCamera(F.r, F.rev, ease(Math.max(0, u)), view);
    else if (F.turn > 0 && age < F.dur + F.turn) {   // turning on the spot: the camera swings round with it
      const k = ease((age - F.dur) / F.turn), d = Math.atan2(Math.sin(F.to - F.from), Math.cos(F.to - F.from));
      pv.chase = povCamera(F.r, F.rev, 1, view, F.from + d * k, k);
      skyNext = E.sectors[F.s.si];   // si counts from 1: the sector it turns for
      skyK = k;
    } else pv.chase = povCamera(F.r, F.rev, 1, view);
  }
  const pose = povEngage(pv.flat, pv.chase || pv.flat, pv.mix);
  pv.pose = pose;
  // the map curls only as far as the zoom lets it without the earth's edge showing, so it rolls up as the camera dives
  // in and unrolls flat as it pulls out. On top, the flat map's own tiles fade out going in and back in coming out, so
  // the hand-over to the flat map is the same picture both ways.
  povProj(E);
  pv.proj = povFlat(pose.zoom, view);
  povFlatLayer(E, Math.round((1 - smoothstep(0, 0.6, smoothstep(0, 1, pv.mix))) * 100) / 100);
  const [lat, lng] = fromUnit(pose.u, pose.v);
  paintSky(E, pose, view, skyS, skyRp, skyNext, skyK, lat, lng, now);
  gl.jumpTo({ center: [lng, lat], zoom: pose.zoom, pitch: pose.pitch, bearing: pose.bearing, padding: { top: pose.pad * view.h, bottom: 0, left: 0, right: 0 } });
  gl.redraw();   // now, so the ground and the canvas drawn over it show the same frame
  if (!pv.mix) {   // back on the flat overview: Leaflet takes over on the same view
    pv.dir = 0;
    pv.chase = null;
    E.map.setView([lat, lng], pose.zoom + 1, { animate: false });
    povShow(E, false);
  }
  return true;
}

// ── labels: greedy, most-flown first. Each name tries 16 spots around its dot and takes the first that clears every
//    other name, every airport dot, every visible route line and the zoom buttons.
const SPOTS = [0, 180, -90, 90, -45, 45, -135, 135].flatMap(a => [[a, 7], [a, 15]]);
function segHit(a, b, c, d, x0, y0, x1, y1) {
  if (Math.max(a, c) < x0 || Math.min(a, c) > x1 || Math.max(b, d) < y0 || Math.min(b, d) > y1) return false;
  let t0 = 0, t1 = 1;
  const dx = c - a, dy = d - b, p = [-dx, dx, -dy, dy], q = [a - x0, x1 - a, b - y0, y1 - b];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return false; }
    else {
      const t = q[i] / p[i];
      if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
      else { if (t < t0) return false; if (t < t1) t1 = t; }
    }
  }
  return true;
}
const copies = (E, u, v, pad = 10) => {
  const { P, w, h } = E.view, out = [];
  for (let k = -2; k <= 2; k++) {
    const q = P(u + k, v);
    if (!q) continue;
    const [x, y] = q;
    if (x > -pad && x < w + pad && y > -pad && y < h + pad) out.push([x, y]);
  }
  return out;
};
function layoutLabels(E) {
  E.labelDirty = false;
  E.lastLayout = performance.now();
  E.labels = new Map();
  if (!E.view) return;
  const { P, w, h } = E.view, ctx = E.ctx;
  ctx.font = '11px "Courier New", monospace';
  const aps = [...E.scene.airports.values()].map(a => ({ a, n: countUpTo(a.flights, E.cut) })).filter(x => x.n > 0).sort((x, y) => y.n - x.n);
  const dots = [];
  aps.forEach(({ a }) => copies(E, a.u, a.v, 40).forEach(([x, y]) => dots.push([x, y])));
  const segs = [];
  E.scene.routes.forEach(r => {
    if (!countUpTo(r.flights, E.cut) || E.pending.has(r)) return;
    for (let k = -2; k <= 2; k++) {
      for (let i = 0; i < r.u.length - 1; i += 6) {
        const j = Math.min(i + 6, r.u.length - 1);
        const a = P(r.u[i] + k, r.v[i]), b = P(r.u[j] + k, r.v[j]);
        if (a && b) segs.push([...a, ...b]);
      }
    }
  });
  const rects = [];
  aps.forEach(({ a }) => {
    const at = copies(E, a.u, a.v)[0];
    if (!at) return;
    const tw = ctx.measureText(a.icao).width, th = 12;
    const near = segs.filter(s => Math.min(s[0], s[2]) < at[0] + 120 && Math.max(s[0], s[2]) > at[0] - 120 && Math.min(s[1], s[3]) < at[1] + 120 && Math.max(s[1], s[3]) > at[1] - 120);
    for (const [deg, r] of SPOTS) {
      const cs = Math.cos(deg * Math.PI / 180), sn = Math.sin(deg * Math.PI / 180);
      const cx = at[0] + r * cs, cy = at[1] + r * sn;
      const x0 = cs > 0.3 ? cx : cs < -0.3 ? cx - tw : cx - tw / 2;
      const y0 = sn > 0.3 ? cy : sn < -0.3 ? cy - th : cy - th / 2;
      const x1 = x0 + tw, y1 = y0 + th;
      if (x0 < 4 || y0 < 4 || x1 > w - 4 || y1 > h - 4) continue;
      if (x1 > w - 56 && y0 < 150) continue;                                      // zoom and fit buttons
      if (rects.some(q => x0 < q[2] + 2 && x1 > q[0] - 2 && y0 < q[3] + 2 && y1 > q[1] - 2)) continue;
      if (dots.some(d => d[0] > x0 - 5 && d[0] < x1 + 5 && d[1] > y0 - 5 && d[1] < y1 + 5)) continue;
      if (near.some(s => segHit(s[0], s[1], s[2], s[3], x0 - 2, y0 - 2, x1 + 2, y1 + 2))) continue;
      rects.push([x0, y0, x1, y1]);
      E.labels.set(a.icao, { dx: x0 - at[0], dy: y0 - at[1] });
      return;
    }
  });
}

// ── drawing ──
// A line through n points; a point that is off the map (behind the POV camera) breaks it.
function trace(ctx, n, pt) {
  let pen = false;
  for (let i = 0; i < n; i++) {
    const q = pt(i);
    if (!q) { pen = false; continue; }
    if (pen) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]);
    pen = true;
  }
}
function draw(E, now) {
  const { map, ctx, canvas } = E;
  const size = map.getSize(), d = E.dpr;
  if (canvas.width !== Math.round(size.x * d) || canvas.height !== Math.round(size.y * d)) {
    canvas.width = Math.round(size.x * d);
    canvas.height = Math.round(size.y * d);
  }
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, size.x, size.y);
  const z = map.getZoom(), S = 256 * 2 ** z, c = map.project(map.getCenter(), z);
  const ox = c.x - size.x / 2, oy = c.y - size.y / 2, w = size.x, h = size.y;
  // P: unit space to screen. Flat, it is Leaflet's Mercator; in POV, the tilted map's own projection.
  // vis: whether a box in unit space can be on screen.
  const pov = E.pv.mix > 0;
  // how tilted the Tail Cam view is (0 flat), eased like the camera: the height, the shadows and the hidden route line
  // follow it, so they settle onto the flat map with the camera instead of jumping at the hand-over
  const tilt = pov ? smoothstep(0, 1, E.pv.mix) : 0;
  let P, vis, cu;
  if (pov) {
    const gl = E.gl, b = gl.getBounds(), [u0, v1] = toUnit(b.getSouth(), b.getWest()), [u1, v0] = toUnit(b.getNorth(), b.getEast());
    // a point behind the camera or round the back of the globe would still project onto the screen: it gets null instead
    const sees = E.pv.proj < 0.5 ? povViewer(E.pv.pose, h) : () => true;   // the far side only hides while it is mostly a globe
    P = (u, v) => {
      if (!sees(u, v)) return null;
      // project() lifts a point onto the terrain, so a line bent over every hill. With no terrain set it uses the level
      // surface through the middle of the view.
      const [lat, lng] = fromUnit(u, v), terrain = gl.terrain;
      gl.terrain = null;
      try { const q = gl.project([lng, lat]); return [q.x, q.y]; } finally { gl.terrain = terrain; }
    };
    vis = (x0, x1, y0, y1) => x1 >= u0 && x0 <= u1 && y1 >= v0 && y0 <= v1;
    const g = gl.getCenter();
    cu = toUnit(g.lat, g.lng)[0];
  } else {
    P = (u, v) => [u * S - ox, v * S - oy];
    vis = (x0, x1, y0, y1) => !(x1 * S - ox < -10 || x0 * S - ox > w + 10 || y1 * S - oy < -10 || y0 * S - oy > h + 10);
    cu = (ox + w / 2) / S;
  }
  E.view = { S, ox, oy, w, h, P };
  const { colors, scene, cut } = E;
  const ramp = E.animate ? Math.min(1, (now - E.rampT0) / 600) : 1;
  const sel = E.sel;
  const hasSel = !!sel;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // routes
  scene.routes.forEach(r => {
    const n = countUpTo(r.flights, cut);
    if (!n || E.pending.has(r)) return;
    const on = !hasSel || (sel.t === "r" && sel.k === r.key) || (sel.t === "a" && (sel.k === r.a || sel.k === r.b));
    const fade = r.fadeAt ? Math.min(1, (now - r.fadeAt) / 350) : 1;
    const b = rangeOf(r);
    ctx.lineWidth = routeWidth(n) + (hasSel && on && sel.t === "r" ? 1 : 0);
    // Tail Cam: the route being flown fades out at take-off, since its raised trail and the shadow under it show the
    // way, and comes back as the trail cools after landing
    let hide = 0;
    if (pov) E.flyers.forEach(F => { const age = now - F.t0; if (F.r === r && age >= 0) hide = Math.max(hide, Math.min(1, age / 400, 1 - (age - F.dur) / (F.life - F.dur))); });
    ctx.globalAlpha = ramp * fade * (on ? 0.92 : 0.12) * (1 - hide * tilt);
    for (let k = -2; k <= 2; k++) {
      if (!vis(b[0] + k, b[1] + k, b[2], b[3])) continue;
      const A = P(r.u[0] + k, r.v[0]), B = P(r.u[r.u.length - 1] + k, r.v[r.v.length - 1]);
      const [ax, ay] = A || [0, 0], [bx, by] = B || [0, 0];
      if (!A || !B || Math.hypot(bx - ax, by - ay) < 1) ctx.strokeStyle = lerpColor(0.5, E.arrColor);
      else {
        const g = ctx.createLinearGradient(ax, ay, bx, by);
        g.addColorStop(0, lerpColor(0, E.arrColor));
        g.addColorStop(1, lerpColor(1, E.arrColor));
        ctx.strokeStyle = g;
      }
      ctx.beginPath();
      trace(ctx, r.u.length, i => P(r.u[i] + k, r.v[i]));
      ctx.stroke();
    }
  });

  // airports and their names
  if (E.labelDirty && now - E.lastLayout > 200) layoutLabels(E);
  ctx.font = '11px "Courier New", monospace';
  ctx.textBaseline = "top";
  scene.airports.forEach(a => {
    if (!countUpTo(a.flights, cut)) return;
    const on = !hasSel || (sel.t === "a" && sel.k === a.icao) || (sel.t === "r" && sel.k.split("-").includes(a.icao));
    const lab = E.labels.get(a.icao);
    copies(E, a.u, a.v, 60).forEach(([x, y]) => {
      ctx.globalAlpha = ramp * (on ? 1 : 0.3);
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = MINT;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = colors.dotRing;
      ctx.stroke();
      if (hasSel && sel.t === "a" && sel.k === a.icao) {
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, Math.PI * 2);
        ctx.strokeStyle = MINT;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      if (lab) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = colors.ocean;
        ctx.strokeText(a.icao, x + lab.dx, y + lab.dy);
        ctx.fillStyle = E.isLight ? "#0a1020" : "#e8ecf5";
        ctx.fillText(a.icao, x + lab.dx, y + lab.dy);
      }
    });
  });

  // aircraft: a bright line grows behind the plane, then cools away once it has landed
  E.flyers = E.flyers.filter(F => {
    const age = now - F.t0, u = age / F.dur;
    if (u < 0) return true;
    if (age >= F.life) { landed(E, F, now); return false; }
    const moving = u < 1;
    if (!moving) landed(E, F, now);
    const s = ease(Math.min(1, u));
    const k = Math.round(cu - posOn(F.r, F.rev, s)[0]);   // the copy of the world on screen
    const at = t => { const p = posOn(F.r, F.rev, t); return P(p[0] + k, p[1]); };
    // Tail Cam: the trail and the aircraft are raised by their height (up the screen, 6.5% of it halfway, more for
    // points nearer the camera) over a soft shadow cast to the side, as by a low sun, so it shows beside the trail even
    // when the camera looks straight along it
    let up = at, shade = at;
    if (pov) {
      const H = 0.065 * h * tilt, near = t => { const p = posOn(F.r, F.rev, t), a = P(p[0] + k, p[1]), b = P(p[0] + k, p[1] + 1e-4); return a && b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0; };
      const n0 = near(s) || 1;
      const off = (t, x, y) => { const q = at(t), a = povAltitude(t); if (!q || !a) return q; const L = H * a * Math.min(3, near(t) / n0); return [q[0] + x * L, q[1] + y * L]; };
      up = t => off(t, 0, -1);
      shade = t => off(t, 0.7, 0.2);
    }
    const fade = ramp * (moving ? 1 : 1 - (age - F.dur) / (F.life - F.dur));
    if (pov) {
      ctx.save();
      ctx.globalAlpha = fade * 0.4 * tilt;
      [ctx.strokeStyle, ctx.shadowColor, ctx.shadowBlur, ctx.lineWidth] = ["#000", "#000", 3 * E.dpr, 3];
      ctx.beginPath();
      trace(ctx, 29, i => shade(s * i / 28));
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = fade;
    ctx.strokeStyle = E.flyColor;
    ctx.lineWidth = 2 + 0.5 * tilt;
    ctx.beginPath();
    trace(ctx, 29, i => up(s * i / 28));
    ctx.stroke();
    // the aircraft: in flight, or turning at the destination toward its next take-off
    const turning = !moving && F.turn > 0 && age < F.dur + F.turn;
    const p = (moving || turning) && at(s);
    if (p) {
      const scr = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);   // the angle on screen from a to b
      let ang;
      if (moving) {
        ang = s >= 0.99 ? scr(at(s - 0.01), p) : scr(p, at(Math.min(1, s + 0.01)));
      } else {
        const d = Math.atan2(Math.sin(F.to - F.from), Math.cos(F.to - F.from));   // the short way round
        const a = F.from + d * ease((age - F.dur) / F.turn), q = posOn(F.r, F.rev, 1);
        ang = scr(p, P(q[0] + k + Math.cos(a) * 1e-4, q[1] + Math.sin(a) * 1e-4));   // that unit-space angle as seen on screen
      }
      // in POV the wings narrow as it banks
      const alt = pov && moving ? povAltitude(s) * tilt : 0;
      let wing = 1;
      if (alt && s > 0.016 && s < 0.984) {
        const turn = scr(at(s), at(s + 0.016)) - scr(at(s - 0.016), at(s));
        const bank = Math.max(-26, Math.min(26, Math.atan2(Math.sin(turn), Math.cos(turn)) * 180 / Math.PI * 1.4)) * alt;
        wing = Math.max(0.78, Math.cos(bank * Math.PI / 180));
      }
      const q = up(s), q2 = moving && alt && up(Math.min(1, s + 0.01));   // raised, it points along the raised trail
      drawPlane(E, q || p, q && q2 && s < 0.99 ? scr(q, q2) : ang, pov, alt, wing, shade(s) || p, ang);
    }
    return true;
  });
  // POV, before the first take-off: the aircraft waits at the departure, pointing the way it will take off
  const pl = E.pl, s0 = pl && !pl.hold && !pl.flown && E.sectors[pl.next - 1];
  if (pov && s0 && !E.flyers.some(F => now - F.t0 < F.dur + F.turn)) {
    const q = posOn(s0.route, s0.rev, 0), k = Math.round(cu - q[0]), a = heading(s0.route, s0.rev, 0);
    const p = P(q[0] + k, q[1]), p2 = P(q[0] + k + Math.cos(a) * 1e-4, q[1] + Math.sin(a) * 1e-4);
    if (p && p2) drawPlane(E, p, Math.atan2(p2[1] - p[1], p2[0] - p[0]), pov);
  }
  ctx.globalAlpha = 1;
}
// The aircraft at screen point p, pointing ang (radians on screen). Tail Cam fakes the height: with alt (0 on the
// ground, 1 halfway) the aircraft, drawn raised, grows a little, over a dark shadow on the ground at g (pointing
// gAng) that softens with height; wing narrows it.
function drawPlane(E, p, ang, pov, alt = 0, wing = 1, g = p, gAng = ang) {
  const { ctx, colors } = E, d = E.dpr;
  const sc = 0.85 * (pov ? 1 + alt * 0.22 : 1);
  ctx.globalAlpha = 1;
  if (pov && g) {
    const c = `rgba(0, 0, 0, ${(0.7 - alt * 0.2) * smoothstep(0, 1, E.pv.mix)})`;
    ctx.save();
    [ctx.fillStyle, ctx.shadowColor, ctx.shadowBlur] = [c, c, 15 * (0.1 + alt * 0.45) * d];   // blur is in device pixels
    ctx.translate(g[0], g[1]);
    ctx.rotate(gAng);
    ctx.scale(0.85, 0.85 * wing);
    ctx.fill(PLANE);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(p[0], p[1]);
  ctx.rotate(ang);
  ctx.scale(sc, sc * wing);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = E.isLight ? "#0a1020" : colors.ocean;
  ctx.lineWidth = 0.9;
  ctx.fill(PLANE);
  ctx.stroke(PLANE);
  ctx.restore();
}

function frame(E, now) {
  E.raf = 0;
  if (!E.map) return;
  E.inFrame = true;
  try { frameStep(E, now); } finally { E.inFrame = false; }   // an error inside must not leave inFrame set, which stops the map's move handlers asking for a redraw
  const ramping = E.animate && now - E.rampT0 < 600;
  if (E.pl || E.flyers.length || E.tween || E.camMoved || ramping || E.labelDirty || E.pv.mix > 0) request(E);
}

function frameStep(E, now) {
  E.camMoved = false;
  // the next sector leaves when the previous one has landed
  povFeed(E, now);
  if (E.pl && !E.pl.hold && now >= E.pl.end) {
    if (E.pl.next > E.sectors.length) stopPlay(E);
    else {
      const i = E.pl.next, pov = povOn(E) && !!E.gl;
      if (pov && E.pl.flown && !E.pl.gap && povGap(E.sectors, i - 1)) {
        E.pl.gap = { i, t0: now, dur: POV_GAP_MS / E.speed };   // the chain breaks: the camera glides over first
        E.pl.end = now + E.pl.gap.dur;
      } else {
        E.pl.next++;
        E.pl.gap = null;
        E.pl.flown = true;
        const dur = slotMs(E.lenMax, E.speed, E.sectors[i - 1], pov);
        E.pl.end = now + dur;
        fire(E, E.sectors[i - 1], now, dur);
        setCut(E, i);
      }
    }
  }
  const pov = povStep(E, now);
  if (E.tween) {
    const T = E.tween, u = Math.min(1, (now - T.t0) / T.dur), e = ease(u);
    camTo(E, T.u0 + (T.u - T.u0) * e, T.v0 + (T.v - T.v0) * e, T.z0 + (T.z - T.z0) * e);
    if (u >= 1) E.tween = null;
  } else if (!pov) followCam(E, now);
  if ((E.camMoved || pov) && now - E.lastLayout > 600) E.labelDirty = true;
  draw(E, now);
  if (!E.camMoved && E.camBusy) { E.camBusy = false; E.map.fire("viewreset"); E.map._moveEnd(true); }   // viewreset: tiles settle on the final view and stale ones go
}

// ── hit testing: the airport or route under the pointer ──
function pick(E, x, y) {
  if (!E.view) return null;
  const { S, ox, oy } = E.view;
  let best = null, bd = 10;
  E.scene.airports.forEach(a => {
    const n = countUpTo(a.flights, E.cut);
    if (!n) return;
    copies(E, a.u, a.v, 20).forEach(([ax, ay]) => {
      const d = Math.hypot(ax - x, ay - y);
      if (d < bd) { bd = d; best = { t: "a", k: a.icao, n }; }
    });
  });
  if (best) return best;
  bd = 7;
  E.scene.routes.forEach(r => {
    const n = countUpTo(r.flights, E.cut);
    if (!n || E.pending.has(r)) return;
    for (let k = -2; k <= 2; k++) {
      for (let i = 1; i < r.u.length; i++) {
        const ax = (r.u[i - 1] + k) * S - ox, ay = r.v[i - 1] * S - oy, bx = (r.u[i] + k) * S - ox, by = r.v[i] * S - oy;
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
        const d = Math.hypot(ax + dx * t - x, ay + dy * t - y);
        if (d < bd) { bd = d; best = { t: "r", k: r.key, n }; }
      }
    }
  });
  return best;
}

// ── component ───────────────────────────────────────────────────────────────

export default function MapView({ data, year, monthIdx, theme, animate = true, onOpenSector, computeFlightTimes, onlineOnly, guest }) {
  const openPaid = usePaidPlan(); // a guest sees this month only: no other period, playback, export or airport list
  const isLight = theme === "light";
  const colors = MAP_COLORS[isLight ? "light" : "dark"];
  const acc = isLight ? "#0b8a78" : MINT;
  const [savedScope, setScope] = useState(() => { const s = store.get("elb_map_scope", "month"); return SCOPES.includes(s) ? s : "month"; });
  const scope = guest ? "month" : savedScope;
  const shownYear = guest ? new Date().getFullYear() : year, shownMonth = guest ? new Date().getMonth() : monthIdx;
  const [rangeFrom, setRangeFrom] = useState(""), [rangeTo, setRangeTo] = useState("");   // "" = the default: first flight to today
  const [exportOpen, setExportOpen] = useState(false);
  const [speed, setSpeed] = useState(() => { const s = Number(store.get("elb_map_speed", "1")); return s >= SPEED_MIN && s <= SPEED_MAX ? s : 1; });
  // "cruise" (Cinematic), "close" (Chase) or "pov" (Tail Cam): the last one picked, else Cinematic
  const [savedFollowMode, setFollowMode] = useState(() => { const m = store.get("elb_map_follow", ""); return m === "close" || m === "cruise" || m === "pov" ? m : "cruise"; });
  const followMode = guest ? "cruise" : savedFollowMode;   // no tilted map behind a locked timeline
  const [follow, setFollow] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [mapLoading, setMapLoading] = useState(false);   // following: the first tiles are loading before take-off
  const [selected, setSelected] = useState(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  // The offline map packs the user downloaded: with them the map works without a signal (online it is still CARTO).
  const packState = useSyncExternalStore(packs.subscribe, packs.getState);
  const mapPack = !onlineOnly && packUsable(packState.map.status), terrainPack = !onlineOnly && packUsable(packState.terrain.status);
  const povOk = online || mapPack;
  useEffect(() => { if (!onlineOnly) packs.refresh(); }, [onlineOnly]);
  const mapEl = useRef(null), glEl = useRef(null), skyEl = useRef(null), canvasEl = useRef(null), tipEl = useRef(null);

  const earliest = useMemo(() => collectSectors(data, "0000-01-01", "9999-12-31", getCoords).sectors[0]?.date, [data]);
  const [from, to] = scope === "range"
    ? [rangeFrom || earliest || `${year}-01-01`, rangeTo || new Date().toLocaleDateString("en-CA")]
    : periodRange(shownYear, scope === "year" ? null : shownMonth);

  const { sectors, skipped, scene } = useMemo(() => {
    const { sectors, skipped } = collectSectors(data, from, to, getCoords);
    return { sectors, skipped, scene: buildScene(sectors) };
  }, [data, from, to]);

  const lenMax = useMemo(() => Math.max(...sectors.map(s => s.route.len), 1e-6), [sectors]);   // the longest route sets the top of the time curve

  // A new period starts with everything on the map and nothing selected.
  const [period, setPeriod] = useState(sectors);
  const [cut, setCutState] = useState(sectors.length);
  if (period !== sectors) { setPeriod(sectors); setCutState(sectors.length); setSelected(null); }

  const R = useRef({
    map: null, ctx: null, canvas: null, view: null, dpr: 1, raf: 0, flyers: [], pending: new Set(), pl: null, tween: null,
    labels: new Map(), labelDirty: true, lastLayout: 0, idleUntil: 0, lastCam: 0, camBusy: false, camMoved: false, inFrame: false,
    rampT0: 0, fitted: false, ui: {}, gl: null, pv: { mix: 0, dir: 0, flat: null, chase: null, flatOp: 1 },
  });

  // What the engine reads: always the latest props and state.
  useLayoutEffect(() => {
    const E = R.current;
    E.sectors = sectors; E.lenMax = lenMax; E.scene = scene; E.cut = cut; E.speed = speed; E.follow = follow; E.followStyle = followMode;
    E.sel = selected; E.colors = colors; E.isLight = isLight; E.animate = animate; E.online = online; E.povOk = povOk;
    E.arrColor = ROUTE_COLOR_ARR[isLight ? "light" : "dark"]; E.flyColor = isLight ? "#f59e0b" : "#ffe27a";
    E.ui = { setCut: setCutState, setPlaying, setLoading: setMapLoading };
  }, [sectors, lenMax, scene, cut, speed, follow, followMode, selected, colors, isLight, animate, online, povOk]);

  // The map, once.
  useEffect(() => {
    const E = R.current;
    const map = L.map(mapEl.current, {
      zoomSnap: 0, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false, worldCopyJump: true,
      attributionControl: false, zoomControl: false, minZoom: 1, maxZoom: 19, wheelPxPerZoomLevel: 90,
      maxBounds: [[-85.0511, -1e4], [85.0511, 1e4]], maxBoundsViscosity: 1,
      bounceAtZoomLimits: false,   // a pinch stops at the zoom limit instead of stretching past it and snapping back
    }).setView([20, 0], 2);
    createBasePanes(map);
    // One Earth on screen: zoom out stops where the world is as wide as the map (and never below level 1). Sideways the
    // world still wraps for ever; up and down it stops at the poles. The width changes with the window, so redo it on resize.
    const limitZoom = () => map.setMinZoom(Math.max(1, Math.log2(map.getSize().x / 256) + 0.005));
    limitZoom();
    L.control.zoom({ position: "topright" }).addTo(map);
    // fit all routes: a button under the zoom buttons
    const Fit = L.Control.extend({
      onAdd() {
        const bar = L.DomUtil.create("div", "leaflet-bar leaflet-control");
        const a = L.DomUtil.create("a", "mv-fit", bar);
        a.href = "#";
        a.title = "Fit all routes";
        a.setAttribute("role", "button");
        a.setAttribute("aria-label", "Fit all routes");
        a.innerHTML = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M1 5V1h4M9 1h4v4M13 9v4H9M5 13H1V9"/></svg>';
        L.DomEvent.disableClickPropagation(bar);
        L.DomEvent.on(a, "click", ev => {
          L.DomEvent.preventDefault(ev);
          E.idleUntil = performance.now() + HOLD_MS;
          flyTo(E, fitView(E), E.animate);
        });
        return bar;
      },
    });
    new Fit({ position: "topright" }).addTo(map);
    E.map = map;
    E.glEl = glEl.current;
    E.skyEl = skyEl.current;
    E.skyCtx = E.skyEl.getContext("2d");
    E.skySt = {};
    E.canvas = canvasEl.current;
    E.ctx = E.canvas.getContext("2d");
    E.dpr = window.devicePixelRatio || 1;
    const redraw = () => { E.labelDirty = true; if (!E.inFrame) request(E); };
    map.on("moveend zoomend resize", redraw);
    // Leaflet wraps a drag past the date line by the world's width, but only re-measures that width on zoomend. A pinch (zoomSnap 0)
    // ends without a zoomend, so the next drag wrapped by the old width and threw the view to a random longitude (and the routes
    // with it). Re-measure whenever a move ends. shortcut: calls Leaflet's private Drag._onZoomEnd, check it on a Leaflet upgrade.
    map.on("moveend", () => map.dragging?._onZoomEnd?.());
    map.on("move", () => { if (!E.inFrame) request(E); });
    // touching the map hands the camera to you
    const box = map.getContainer();
    const hold = () => { E.idleUntil = Infinity; E.tween = null; };
    const release = () => { if (E.idleUntil === Infinity) E.idleUntil = performance.now() + HOLD_MS; };
    const wheel = () => { E.idleUntil = performance.now() + HOLD_MS; E.tween = null; };
    box.addEventListener("pointerdown", hold);
    box.addEventListener("wheel", wheel, { passive: true });
    document.addEventListener("pointerup", release);
    document.addEventListener("pointercancel", release);
    // hover tooltip and click to select
    const tip = tipEl.current;
    E.tip = tip;
    map.on("mousemove", e => {
      const hit = pick(E, e.containerPoint.x, e.containerPoint.y);
      box.style.cursor = hit ? "pointer" : "";
      if (!hit) { tip.style.display = "none"; return; }
      tip.replaceChildren();
      const b = document.createElement("b");
      b.textContent = hit.t === "a" ? hit.k : hit.k.replace("-", " - ");
      tip.append(b, ` · ${hit.n} ${hit.t === "a" ? "movement" : "flight"}${hit.n === 1 ? "" : "s"}`);
      tip.style.display = "block";
      const bw = E.view.w;
      tip.style.left = `${Math.min(e.containerPoint.x + 14, bw - tip.offsetWidth - 8)}px`;
      tip.style.top = `${Math.max(8, e.containerPoint.y - 34)}px`;
    });
    map.on("mouseout", () => { tip.style.display = "none"; });
    map.on("click", e => { const hit = pick(E, e.containerPoint.x, e.containerPoint.y); if (guest) { if (hit) openPaid(); return; } setSelected(hit ? { t: hit.t, k: hit.k } : null); });
    const ro = new ResizeObserver(() => { map.invalidateSize(); limitZoom(); E.gl?.resize(); });
    ro.observe(mapEl.current);
    request(E);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(E.raf);
      E.raf = 0;
      document.removeEventListener("pointerup", release);
      document.removeEventListener("pointercancel", release);
      map.remove();
      E.map = null;
      E.fitted = false;
    };
  }, []);

  // Basemap: CARTO for the theme; offline, our own map from the downloaded pack, or the bundled outline without one.
  useEffect(() => {
    // An iPad on weak Wi-Fi reports offline and online again within seconds, and each flip swapped the whole basemap (a blank
    // flash while you touch the map). So "offline" only counts if it still holds after a few seconds.
    let timer = 0;
    const on = () => { clearTimeout(timer); setOnline(true); };
    const off = () => { clearTimeout(timer); timer = setTimeout(() => { if (!navigator.onLine) setOnline(false); }, 3000); };
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { clearTimeout(timer); window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  const baseKey = online ? defaultBasemap(isLight) : mapPack ? (isLight ? "ownLight" : "own") : "vector";
  // The tile level follows the zoom, so place names stay sharp (following loads the tiles ahead, so a new level is ready).
  // updateWhenIdle: false loads tiles while the camera moves on phones too. crossOrigin: the same kind of request as the
  // loading ahead, so both use one cached copy.
  useEffect(() => mountBasemap(R.current.map, baseKey, colors, TILE_OPTS), [baseKey, colors]);

  // A new period: stop, clear what was in the air, fade the routes in and fly the camera to fit them.
  useEffect(() => {
    const E = R.current;
    stopPlay(E);
    clearFlyers(E);
    E.rampT0 = performance.now();
    E.labelDirty = true;
    const first = !E.fitted;
    E.fitted = true;
    if (first) E.view = { w: E.map.getSize().x, h: E.map.getSize().y };
    // not while a finger is on the map: a data refresh would drag the camera away from under it
    if (E.idleUntil !== Infinity) flyTo(E, fitView(E), animate && !first);
    request(E);
  }, [sectors, scene, animate]);

  useEffect(() => { request(R.current); }, [theme, followMode, selected]);

  // The POV camera's tilted map, made when POV is picked (online, or with the map pack) and again for a new theme or when
  // the connection comes or goes (online it is CARTO's map, offline ours)
  const povMap = followMode === "pov" && povOk;
  useEffect(() => {
    if (!povMap) return;
    const E = R.current;
    let dead = false;
    mountPovMap(glEl.current, isLight, online ? null : { terrain: terrainPack })
      .then(gl => { if (dead) gl.remove(); else { E.gl = gl; request(E); } })
      .catch(() => { /* tiles unreachable: POV follows like Chase on the flat map */ });
    return () => {
      dead = true;
      if (E.pv.mix) { E.pv.mix = 0; E.pv.dir = 0; povShow(E, false); }
      E.pv.edge = null;   // a new map starts as a globe, with the flat map's tiles showing
      E.pv.flatOp = 1;
      E.pf?.ctl.abort();   // its loading starts again on the new map
      E.pf = null;
      E.gl?.remove();
      E.gl = null;
    };
  }, [povMap, isLight, online, terrainPack]);

  // a selected item that is no longer on the map (scrubbed back) clears itself
  const selData = useMemo(() => {
    const it = selected && (selected.t === "a" ? scene.airports.get(selected.k) : scene.routes.get(selected.k));
    const flights = it ? it.flights.filter(f => f.si <= cut) : [];
    return flights.length ? { selected, flights } : null;
  }, [selected, scene, cut]);
  if (selected && !selData) setSelected(null);
  const selExit = useExitAnim(!!selData, selData); // keeps the panel (and its last content) mounted while it fades out
  const sp = selExit.payload;

  const mapLoad = useExitAnim(mapLoading);
  const rangeBar = useExitAnim(scope === "range");   // keeps the FROM/TO bar on screen while it slides out
  const changeScope = s => { setScope(s); store.set("elb_map_scope", s); };
  const pov = follow && followMode === "pov" && povOk;
  const avail = playing && cut > 0 ? slotMs(lenMax, speed, sectors[cut - 1], pov) : Infinity;
  // Time left: while playing, the rest of the sector in the air plus every one after it; idle, from where Play would start.
  // In POV the dive in and the wait on the ground count too (while loading, and from idle).
  const getRemain = () => {
    const E = R.current, intro = pov ? POV_INTRO_MS / speed : 0;
    if (E.pl) return remainMs(sectors, speed, lenMax, E.pl.next - 1, Math.max(0, E.pl.end - performance.now()) + (E.pl.hold ? intro : 0), pov, !!E.pl.gap || !E.pl.flown);
    return remainMs(sectors, speed, lenMax, cut >= sectors.length ? 0 : cut, intro, pov);
  };
  const dmy = iso => iso.split("-").reverse().join("/");
  const period_ = scope === "range" ? `${dmy(from)} to ${dmy(to)}` : scope === "year" ? String(shownYear) : `${MONTHS[shownMonth]} ${shownYear}`;

  return (
    <div className="mv" style={{ "--mv-acc": acc }}>
      <div className="mv-bar">
        <div className="elb-subtabs elb-subtabs-sm mv-seg" role="tablist" aria-label="Map period">
          {SCOPES.map(s => (
            <button key={s} type="button" role="tab" className="elb-subtab" aria-selected={scope === s} onClick={() => (guest && s !== "month" ? openPaid() : changeScope(s))}>{guest && s !== "month" ? <LockedLabel>{s.toUpperCase()}</LockedLabel> : s.toUpperCase()}</button>
          ))}
        </div>
        {rangeBar.mounted && (
          <div ref={rangeBar.closing ? hideInner : showInner} className={"mv-range-bar" + (rangeBar.closing ? " elb-closing" : "")}>
            <label>FROM <DatePicker className="mv-in" value={from} max={to} onChange={v => setRangeFrom(v)} /></label>
            <label>TO <DatePicker className="mv-in" value={to} min={from} onChange={v => setRangeTo(v)} /></label>
          </div>
        )}
      </div>
      <div className="mv-box" style={{ background: colors.ocean }}>
        <div ref={mapEl} className="mv-map" />
        <div ref={glEl} className="mv-gl"><canvas ref={skyEl} className="mv-sky" /></div>
        <canvas ref={canvasEl} className="mv-canvas" />
        <div ref={tipEl} className="mv-tip" />
        {guest && <div className="elb-mapmonth">{period_.toUpperCase()}</div>}
        {!sectors.length && (
          <div className="mv-empty elb-fade">
            <b>NO FLIGHTS</b>
            <span>{skipped ? `${skipped} sector${skipped === 1 ? "" : "s"} in ${period_} can't be drawn because an airport isn't in the list.` : `Nothing logged for ${period_}.`}</span>
          </div>
        )}
        {mapLoad.mounted && (
          <div className={"mv-load elb-fade" + (mapLoad.closing ? " elb-closing" : "")}>
            <DrawnLoader art="route" message="Loading the map" />
          </div>
        )}
        {selExit.mounted && (
          <div ref={selExit.closing ? hideInner : showInner} className={"mv-sel" + (selExit.closing ? " elb-closing" : "")}>
            <header>
              <div>
                <b>{sp.selected.t === "a" ? sp.selected.k : sp.selected.k.replace("-", " - ")}</b>
                <small>{sp.flights.length} {sp.selected.t === "a" ? "movement" : "flight"}{sp.flights.length === 1 ? "" : "s"} · tap one to open it in Sectors</small>
              </div>
              <button onClick={() => setSelected(null)} aria-label="Close">{"×"}</button>
            </header>
            <ul data-steps="">
              {sp.flights.map(f => (
                <li key={`${f.month}-${f.row.id}`}>
                  <button onClick={() => onOpenSector(f.row, f.month, f.year)}>
                    <span className="d">{pad2(f.day)} {MON3[f.month]}</span>
                    <span>{f.dep} {"→"} {f.arr}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <Lockable locked={guest} className="cover">
      <MapTimeline
        sectors={sectors} cut={cut} playing={playing} speed={speed} follow={follow} followMode={followMode} scope={scope} avail={avail} getRemain={getRemain}
        onExport={() => setExportOpen(true)}
        onPlay={() => (R.current.pl ? stopPlay(R.current) : startPlay(R.current))}
        onSpeed={n => { setSpeed(n); store.set("elb_map_speed", String(n)); }}
        onFollowMode={m => { setFollowMode(m); store.set("elb_map_follow", m); }}
        onFollow={() => { const on = !follow; setFollow(on); R.current.idleUntil = 0; request(R.current); }}
        onScrub={n => { const E = R.current; stopPlay(E); clearFlyers(E); setCut(E, n); }}
      />
      </Lockable>
      <MapExportModal open={exportOpen} onClose={() => setExportOpen(false)} data={data} theme={theme} from={from} to={to} computeFlightTimes={computeFlightTimes} />
    </div>
  );
}
