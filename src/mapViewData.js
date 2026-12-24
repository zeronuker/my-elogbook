// Pure data and geometry behind the Logbook MAP view (no React, no Leaflet) — kept apart so it can be checked on its own.
import { greatCirclePoints } from "./routeMapScene.js";
import { greatCircleKm } from "./routeMapStats.js";

// ── Web Mercator in "unit space": the whole world is 1 x 1, so a point is the same at every zoom
//    and screen x = u * 256 * 2^zoom - origin.
const MAX_LAT = 85.0511;
export function toUnit(lat, lon) {
  const φ = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * Math.PI / 180;
  return [(lon + 180) / 360, (1 - Math.log(Math.tan(φ) + 1 / Math.cos(φ)) / Math.PI) / 2];
}
export function fromUnit(u, v) {
  return [Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180 / Math.PI, u * 360 - 180];
}

// ── Sectors in logged order ──
const pad2 = n => String(n).padStart(2, "0");

// The date of a logged row as YYYY-MM-DD, or null when it can't be read. A row stores either a day number
// (the month and year come from the key it is filed under) or a full dd/mm/yyyy.
export function rowDate(row, month, year) {
  const d = String(row.date ?? "");
  const p = d.split("/");
  if (p.length === 3) return `${p[2]}-${p[1].padStart(2, "0")}-${p[0].padStart(2, "0")}`;
  const day = p.length > 3 ? 0 : parseInt(d, 10);
  return day ? `${year}-${pad2(month + 1)}-${pad2(day)}` : null;
}

// The first and last day (YYYY-MM-DD) of a month, or of the whole year when monthIdx is null.
export const periodRange = (year, monthIdx) => monthIdx == null
  ? [`${year}-01-01`, `${year}-12-31`]
  : [`${year}-${pad2(monthIdx + 1)}-01`, `${year}-${pad2(monthIdx + 1)}-${pad2(new Date(year, monthIdx + 1, 0).getDate())}`];

// One entry per logged sector between two dates (YYYY-MM-DD, both days included), in date then STD order; none overlap
// in time, so the timeline plays them one at a time. `skipped` counts sectors that could not be drawn because an
// airport code isn't in the coordinates list (getCoords is passed in so this file stays free of the big JSON).
export function collectSectors(data, from, to, getCoords) {
  const sectors = [];
  let skipped = 0;
  Object.entries(data || {}).forEach(([key, rows]) => {
    if (!Array.isArray(rows)) return;
    const [m, y] = key.split("-").map(Number);
    rows.forEach(row => {
      if (!row || !row.departure || !row.arrival) return;
      const date = rowDate(row, m, y);
      if (!date || date < from || date > to) return;
      const fromC = getCoords(row.departure), toC = getCoords(row.arrival);
      if (!fromC || !toC) { skipped++; return; }
      sectors.push({
        row, month: m, year: y, date, day: parseInt(date.slice(8), 10), from: fromC, to: toC, km: greatCircleKm(fromC, toC),
        dep: row.departure.toUpperCase().trim(), arr: row.arrival.toUpperCase().trim(),
      });
    });
  });
  sectors.sort((a, b) => a.date.localeCompare(b.date) || (a.row.std || "").localeCompare(b.row.std || ""));
  sectors.forEach((s, i) => { s.si = i + 1; });
  // A return leg is the reverse of the sector before it. The leg after a return is outbound again, so legs alternate.
  sectors.forEach((s, i) => {
    const p = sectors[i - 1];
    s.isReturn = !!p && !p.isReturn && p.dep === s.arr && p.arr === s.dep;
  });
  return { sectors, skipped };
}

// ── Routes and airports ──
// A route is one airport pair, flown either way. Its points follow the great circle, with the longitude unwrapped so
// the line never jumps across the antimeridian; the map draws it again shifted by ±360° where it is panned that far.
function makeRoute(key, a, b, from, to) {
  const ll = greatCirclePoints(from.lat, from.lon, to.lat, to.lon, 96);
  let prev = ll[0][1];
  const u = new Float64Array(ll.length), v = new Float64Array(ll.length), cum = new Float64Array(ll.length);
  ll.forEach(([lat, lon], i) => {
    let d = lon - prev;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    prev += d;
    [u[i], v[i]] = toUnit(lat, prev);
    if (i) cum[i] = cum[i - 1] + Math.hypot(u[i] - u[i - 1], v[i] - v[i - 1]);
  });
  return { key, a, b, u, v, cum, len: cum[cum.length - 1], flights: [] };
}

export function buildScene(sectors) {
  const routes = new Map(), airports = new Map();
  sectors.forEach(s => {
    const [a, b] = s.dep < s.arr ? [s.dep, s.arr] : [s.arr, s.dep];
    const key = `${a}-${b}`;
    let r = routes.get(key);
    if (!r) {
      const [from, to] = s.dep === a ? [s.from, s.to] : [s.to, s.from];
      r = makeRoute(key, a, b, from, to);
      routes.set(key, r);
    }
    s.route = r;
    s.rev = s.dep !== r.a;   // flown from the route's second airport to its first
    r.flights.push(s);
    [[s.dep, s.from], [s.arr, s.to]].forEach(([icao, c]) => {
      let ap = airports.get(icao);
      if (!ap) {
        const [u, v] = toUnit(c.lat, c.lon);
        ap = { icao, u, v, flights: [] };
        airports.set(icao, ap);
      }
      if (ap.flights[ap.flights.length - 1] !== s) ap.flights.push(s);
    });
  });
  return { routes, airports };
}

// Position along a route as a fraction s (0 = departure of the sector, 1 = arrival); `rev` flips the direction.
export function posOn(route, rev, s) {
  const { u, v, cum, len } = route;
  if (!len) return [u[0], v[0]];
  const d = (rev ? 1 - s : s) * len;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < d) i++;
  const t = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
  return [u[i - 1] + (u[i] - u[i - 1]) * t, v[i - 1] + (v[i] - v[i - 1]) * t];
}

// The direction the aircraft points (radians on screen) at fraction t along a route. The map is Mercator, so unit space has the same angles as the screen.
export function heading(route, rev, t) {
  const a = posOn(route, rev, Math.max(0, t - 0.01)), b = posOn(route, rev, Math.min(1, t + 0.01));
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

// How many of a route's (or airport's) flights are shown with `cut` sectors played.
export const countUpTo = (flights, cut) => {
  let n = 0;
  while (n < flights.length && flights[n].si <= cut) n++;
  return n;
};

export const ease = u => u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;

// Route line width in px for n flights on it.
export const routeWidth = n => Math.min(4.5, 1.1 + Math.sqrt(n) * 0.55);

// ── POV camera: the chase view from behind the aircraft on a tilted map (MapLibre), after MapMyFlight's cinematic
//    camera (MIT, lib/cinematic-camera.ts). Poses are in unit space; zoom is MapLibre's, one below Leaflet's (512px tiles).
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const smoothstep = smooth;
const angDiff = d => ((d % 360) + 540) % 360 - 180;
const bearingU = (a, b) => Math.atan2(b[0] - a[0], a[1] - b[1]) * 180 / Math.PI;   // compass degrees; Mercator keeps angles

// How long a sector plays in POV: by its own great-circle distance only, 3.5 s for a hop up to 9 s at 10,000 km and over.
export const povSlotMs = (km, speed) => (3500 + 5500 * Math.sqrt(Math.min(km, 10000) / 10000)) / speed;
export const POV_GAP_MS = 2400;     // pull out, glide to the next departure and dive back in, when the chain breaks
export const POV_ENGAGE_MS = 1800;  // flat map to chase view, and back
export const POV_GROUND_MS = 1000;  // after the dive in, the aircraft waits this long on the ground before its first take-off

// The zoom that fits a span of du x dv (unit space) on a w x h screen, with MapMyFlight's overview margins.
export const povFitZoom = (du, dv, w, h) => Math.log2(Math.min(w * 0.84 / (Math.max(du, 1e-9) * 512), h * 0.64 / (Math.max(dv, 1e-9) * 512)));

// 0 on the ground, 1 at cruise: drives the crane-out.
export const povCruise = rp => smooth(0, 0.4, rp) * smooth(1, 0.6, rp);
// The height of the aircraft and its trail, 0 on the ground to 1 halfway: one arc from departure to arrival.
export const povAltitude = rp => Math.sin(Math.PI * rp);

// The chase pose at eased position rp along a sector. Take-off and landing sit at one ground zoom on every route, so
// chained sectors meet without a jump; cruise cranes out toward the route's own tracking zoom, but never out past the
// zoom where the map is fully curled (MapLibre draws a half-curled map with a slanted horizon). pad is the top padding
// as a share of the height: it puts the aircraft in the lower third. During a turnaround (turnAng: the aircraft's angle
// on screen in radians, turnK: 0..1 through the turn) the camera swings round with it, and the orbit swaps sides.
export function povCamera(route, rev, rp, { w, h }, turnAng, turnK) {
  const portrait = h > w;
  const at = t => posOn(route, rev, Math.max(0, Math.min(1, t)));
  const p = at(rp);
  const cruise = povCruise(rp);
  const orbitAmp = portrait ? 13 : 17;
  let bearing;
  if (turnAng != null) bearing = turnAng * 180 / Math.PI + 90 + orbitAmp * (1 - 2 * turnK);
  else {
    const hs = [[-0.08, 0.02], [-0.04, 0.04], [-0.02, 0.08]].map(([a, b]) => bearingU(at(rp + a), at(rp + b)) * Math.PI / 180);
    bearing = Math.atan2(hs.reduce((s, x) => s + Math.sin(x), 0), hs.reduce((s, x) => s + Math.cos(x), 0)) * 180 / Math.PI;
    bearing += (rp - 0.5) * orbitAmp * 2;
  }
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < route.u.length; i++) { u0 = Math.min(u0, route.u[i]); u1 = Math.max(u1, route.u[i]); v0 = Math.min(v0, route.v[i]); v1 = Math.max(v1, route.v[i]); }
  const zg = Math.log2(w / 512) + 6;                                                    // the Chase zoom: about 600 km across
  const zc = Math.min(zg - 0.85, Math.max(povFitZoom(u1 - u0, v1 - v0, w, h) + 1.3, 3.7, povEdgeZoom({ w, h }) + 1));
  return {
    u: p[0], v: p[1], zoom: zg + (zc - zg) * cruise,
    pitch: portrait ? 46 - 8 * cruise : 60 - 12 * cruise, bearing: ((bearing % 360) + 360) % 360, pad: 0.3,
  };
}

// The pose k (0..1) of the way from a to b: bearing the short way round, longitude across the antimeridian. kPos, when
// given, moves the centre on its own schedule (ahead of the zoom, so a diving camera keeps the aircraft in view).
export function povBlend(a, b, k, kPos = k) {
  const du = b.u - a.u - Math.round(b.u - a.u);
  const l = (x, y) => x + (y - x) * k;
  return { u: a.u + du * kPos, v: a.v + (b.v - a.v) * kPos, zoom: l(a.zoom, b.zoom), pitch: l(a.pitch, b.pitch), bearing: a.bearing + angDiff(b.bearing - a.bearing) * k, pad: l(a.pad, b.pad) };
}

// The pose mix (0..1) of the way from the flat map to the chase view: the centre moves ahead of the zoom, so a diving
// camera keeps the aircraft in view.
export const povEngage = (flat, chase, mix) => { const k = smooth(0, 1, mix); return povBlend(flat, chase, k, 1 - (1 - k) ** 2); };

// The POV map curls from flat Mercator into a globe over one zoom level, from the zoom where a globe first fills the
// screen, so the earth's edge never shows as a ball against the sky. The camera stands 1.5 screen heights from the
// point it looks at (MapLibre's field of view); a globe of radius R px shows its edge inside the screen's corners when
// R / (R + 1.5h) is under the sine of the angle to the corner. MapLibre's globe has a radius of 512 * 2^zoom / (2π cos lat)
// px; this takes the equator, where it is smallest, so it holds at every latitude.
export function povEdgeZoom({ w, h }) {
  const d = 1.5 * h, s = Math.sin(Math.atan(Math.hypot(w, h) / 2 / d));
  return Math.log2(2 * Math.PI * (d * s / (1 - s)) / 512);
}
// How much of a globe the POV map is at a zoom (0 flat, 1 globe), and how flat (1 flat, 0 globe)
export const povGlobe = (zoom, view) => { const e = povEdgeZoom(view); return Math.max(0, Math.min(1, zoom - e)); };
export const povFlat = (zoom, view) => 1 - povGlobe(zoom, view);
// That as a MapLibre projection, which follows the zoom by itself. (MapLibre 6.9 reads a fixed ["vertical-perspective",
// "mercator", t] as a full globe whatever t is, and every setProjection reloads all tiles, so it is set once per screen size.)
export const povProjection = edge => ({ type: ["interpolate", ["linear"], ["zoom"], edge, "mercator", edge + 1, "vertical-perspective"] });

// The flat pose that shows two points (a gap between sectors), never closer than a level out from the ground zoom.
export function povOverview(a, b, { w, h }) {
  const bu = a[0] + (b[0] - a[0] - Math.round(b[0] - a[0]));
  const zg = Math.log2(w / 512) + 6;
  return { u: (a[0] + bu) / 2, v: (a[1] + b[1]) / 2, zoom: Math.min(zg - 1, povFitZoom(Math.abs(bu - a[0]), Math.abs(b[1] - a[1]), w, h)), pitch: 0, bearing: 0, pad: 0 };
}

// Which points the POV camera can see on the globe: in front of the camera and on the near side of the earth. The
// camera stands 1.5 screen heights (h px; MapLibre's field of view) from the point it looks at, tilted back by the
// pitch; MapLibre's globe has a radius of 512 * 2^zoom / (2π cos lat) px at that point. Works in earth radii.
export function povViewer(pose, h) {
  const r = Math.PI / 180, xyz = (lat, lon) => [Math.cos(lat * r) * Math.cos(lon * r), Math.cos(lat * r) * Math.sin(lon * r), Math.sin(lat * r)];
  const [lat, lon] = fromUnit(pose.u, pose.v), T = xyz(lat, lon);
  const sl = Math.sin(lat * r), cl = Math.cos(lat * r), so = Math.sin(lon * r), co = Math.cos(lon * r);
  const E = [-so, co, 0], N = [-sl * co, -sl * so, cl];
  const sb = Math.sin(pose.bearing * r), cb = Math.cos(pose.bearing * r), sp = Math.sin(pose.pitch * r), cp = Math.cos(pose.pitch * r);
  const F = [0, 1, 2].map(i => N[i] * cb + E[i] * sb);
  const d = 1.5 * h * 2 * Math.PI * cl / (512 * 2 ** pose.zoom);
  const C = [0, 1, 2].map(i => T[i] + d * (T[i] * cp - F[i] * sp)), V = [0, 1, 2].map(i => F[i] * sp - T[i] * cp);
  return (u, v) => {
    const p = xyz(...fromUnit(u, v));
    const pc = p[0] * C[0] + p[1] * C[1] + p[2] * C[2];
    return pc > 1 && (p[0] - C[0]) * V[0] + (p[1] - C[1]) * V[1] + (p[2] - C[2]) * V[2] > 0;
  };
}

// ── POV sky: the time at the plane and how light it is ──
// The UTC time (ms) part rp of the way from STD to STA. A sector's date is the UTC day it left, and STA at or before
// STD lands the next day. Null without both times.
const hhmm = t => { const m = /^(\d{1,2}):?(\d{2})$/.exec(String(t || "").trim()); return m ? +m[1] * 60 + +m[2] : NaN; };
export function povSkyTime(s, rp) {
  const a = hhmm(s.row.std);
  let b = hhmm(s.row.sta);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  if (b <= a) b += 1440;
  return Date.parse(`${s.date}T00:00:00Z`) + (a + (b - a) * rp) * 60000;
}
// How the sky looks with the sun this high (degrees): day 0 (night) to 1, dusk the warm glow round sunrise and sunset,
// stars how much of the starfield shows.
export const povSkyLight = alt => ({ day: smooth(-10, 4, alt), dusk: Math.max(0, 1 - Math.abs(alt + 2) / 9), stars: 1 - smooth(-12, -2, alt) });
// Between two sectors (the turn on the spot, or the glide between airports) the sky crossfades from the landing sky a
// to the next departure's sky b, k 0 to 1. Day to night passes through a dusk glow. The sun and moon fade out where
// they were and in where they will be, so they never slide across the sky.
export function povSkyMix(a, b, k) {
  if (!b || k <= 0) return a;
  if (k >= 1) return b;
  const light = {};
  for (const n in a.light) light[n] = a.light[n] + (b.light[n] - a.light[n]) * k;
  light.dusk = Math.min(1, light.dusk + 4 * k * (1 - k) * Math.abs(b.light.day - a.light.day) * 0.8);
  const fade = (o, f) => o && { ...o, alpha: f };
  return { light, sun: k < 0.5 ? fade(a.sun, 1 - 2 * k) : fade(b.sun, 2 * k - 1), moon: k < 0.5 ? fade(a.moon, 1 - 2 * k) : fade(b.moon, 2 * k - 1) };
}
// The camera poses POV passes through for sector i (0-based): take-off, climb, cruise, descent and landing, and before
// it, when it leaves from another airport than the last one landed at, the glide over between them. Used to load the
// tiles ahead of the plane.
export function povSectorPoses(sectors, i, view) {
  const s = sectors[i], prev = sectors[i - 1];
  const poses = Array.from({ length: 21 }, (_, k) => povCamera(s.route, s.rev, k / 20, view));
  if (prev && s.dep !== prev.arr) {
    const A = povCamera(prev.route, prev.rev, 1, view), B = poses[0], M = povOverview(posOn(prev.route, prev.rev, 1), posOn(s.route, s.rev, 0), view);
    poses.unshift(povBlend(A, M, 0.5), M, povBlend(M, B, 0.5));
  } else if (prev) {   // turning on the spot: the camera swings round with it
    const from = heading(prev.route, prev.rev, 1), d = Math.atan2(Math.sin(heading(s.route, s.rev, 0) - from), Math.cos(heading(s.route, s.rev, 0) - from));
    poses.unshift(...[0.25, 0.5, 0.75].map(k => povCamera(prev.route, prev.rev, 1, view, from + d * k, k)));
  }
  return poses;
}
