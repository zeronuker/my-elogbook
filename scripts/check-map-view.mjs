// Checks the Logbook MAP view's sector order, return legs, routes and projection (the parts a typo would silently break).
// Run: npm run check:mapview
import assert from "node:assert/strict";
import { collectSectors, periodRange, rowDate, buildScene, posOn, heading, countUpTo, toUnit, fromUnit, povSlotMs, povCamera, povBlend, povOverview, povViewer, povSkyTime, povSkyLight, povSkyMix, povSectorPoses, povGlobe, povFlat, povEdgeZoom, povProjection, povEngage, povAltitude } from "../src/mapViewData.js";
import { tileUrl, flatTiles, fetchTiles } from "../src/povPrefetch.js";

let passed = 0;
const check = (name, fn) => {
  fn();
  passed++;
  console.log("ok  ", name);
};

const P = { WMKK: { lat: 2.7456, lon: 101.7099 }, WMKP: { lat: 5.2971, lon: 100.2770 }, OPKC: { lat: 24.9065, lon: 67.1608 }, OERK: { lat: 24.9576, lon: 46.6988 }, OMDB: { lat: 25.2528, lon: 55.3644 }, NZAA: { lat: -37.0082, lon: 174.7917 }, KLAX: { lat: 33.9425, lon: -118.4081 } };
const getCoords = c => (c ? P[c.toUpperCase().trim()] || null : null);
const row = (id, date, departure, arrival, std = "") => ({ id, date, departure, arrival, std });
const collect = (d, y, m, g) => collectSectors(d, ...periodRange(y, m), g);
const data = {
  "0-2026": [row(1, "2", "OPKC", "OERK", "02:00"), row(2, "2", "OERK", "OPKC", "09:00"), row(3, "1", "OPKC", "OMDB", "05:00"), row(4, "5", "OPKC", "XXXX"), row(5, "", "", "")],
  "1-2026": [row(6, "3", "OPKC", "OERK"), row(7, "3", "OERK", "OPKC"), row(8, "3", "OPKC", "OERK")],
};

check("sectors come out in day then STD order, unknown airports are counted not drawn", () => {
  const { sectors, skipped } = collect(data, 2026, 0, getCoords);
  assert.deepEqual(sectors.map(s => s.row.id), [3, 1, 2]);
  assert.deepEqual(sectors.map(s => s.si), [1, 2, 3]);
  assert.equal(skipped, 1);
});

check("a year runs month by month", () => {
  const { sectors } = collect(data, 2026, null, getCoords);
  assert.deepEqual(sectors.map(s => s.row.id), [3, 1, 2, 6, 7, 8]);
});

check("a date range runs across months and years in date order, both end days included", () => {
  const d = {
    "11-2025": [row(1, "30", "OPKC", "OERK")],
    "0-2026": [row(2, "1", "OERK", "OPKC"), row(3, "31", "OPKC", "OMDB")],
    "1-2026": [row(4, "1", "OPKC", "OERK")],
  };
  assert.deepEqual(collectSectors(d, "2025-12-30", "2026-01-31", getCoords).sectors.map(s => s.row.id), [1, 2, 3]);
  assert.deepEqual(collectSectors(d, "2025-12-31", "2026-01-30", getCoords).sectors.map(s => s.row.id), [2]);
});

check("a row dated dd/mm/yyyy counts on that date, and a month or year range covers its days", () => {
  assert.equal(rowDate({ date: "15/03/2026" }, 0, 2026), "2026-03-15");
  assert.equal(rowDate({ date: "7" }, 1, 2026), "2026-02-07");
  assert.equal(rowDate({ date: "" }, 1, 2026), null);
  assert.deepEqual(periodRange(2026, 1), ["2026-02-01", "2026-02-28"]);
  assert.deepEqual(periodRange(2024, 1), ["2024-02-01", "2024-02-29"]);
  assert.deepEqual(periodRange(2026, null), ["2026-01-01", "2026-12-31"]);
});

check("a return leg is the reverse of the sector before it, and legs alternate", () => {
  const { sectors } = collect(data, 2026, null, getCoords);
  // OPKC>OMDB, OPKC>OERK, OERK>OPKC (return), OPKC>OERK, OERK>OPKC (return), OPKC>OERK
  assert.deepEqual(sectors.map(s => s.isReturn), [false, false, true, false, true, false]);
  const three = [row(1, "1", "OPKC", "OERK"), row(2, "1", "OERK", "OPKC"), row(3, "1", "OPKC", "OERK")];
  const t = collect({ "0-2026": three }, 2026, 0, getCoords).sectors;
  assert.deepEqual(t.map(s => s.isReturn), [false, true, false]);
});

check("a route flown both ways is one route and counts every flight", () => {
  const { sectors } = collect(data, 2026, null, getCoords);
  const { routes, airports } = buildScene(sectors);
  assert.equal(routes.size, 2);
  assert.equal(routes.get("OERK-OPKC").flights.length, 5);
  assert.equal(airports.size, 3);
  assert.equal(airports.get("OPKC").flights.length, 6);
  // routes are stored alphabetically (OERK-OPKC), so OPKC>OERK is the reverse of how the route is stored
  assert.deepEqual(sectors.map(s => s.rev), [true, true, false, true, false, true]);
});

check("only sectors up to the timeline position count", () => {
  const { sectors } = collect(data, 2026, null, getCoords);
  const { routes } = buildScene(sectors);
  const r = routes.get("OERK-OPKC");
  assert.equal(countUpTo(r.flights, 0), 0);
  assert.equal(countUpTo(r.flights, 2), 1);
  assert.equal(countUpTo(r.flights, 6), 5);
});

check("a flight moves from its departure to its arrival, whichever way the route is stored", () => {
  const { sectors } = collect({ "0-2026": [row(1, "1", "OPKC", "OERK"), row(2, "1", "OERK", "OPKC")] }, 2026, 0, getCoords);
  buildScene(sectors);
  const [out, back] = sectors;
  const near = (p, c) => Math.hypot(p[0] - toUnit(c.lat, c.lon)[0], p[1] - toUnit(c.lat, c.lon)[1]) < 1e-6;
  assert.ok(near(posOn(out.route, out.rev, 0), P.OPKC) && near(posOn(out.route, out.rev, 1), P.OERK));
  assert.ok(near(posOn(back.route, back.rev, 0), P.OERK) && near(posOn(back.route, back.rev, 1), P.OPKC));
});

check("the aircraft heading at a landing and at the next take-off points the opposite way on an out-and-back", () => {
  const { sectors } = collect({ "0-2026": [row(1, "1", "OPKC", "OERK"), row(2, "1", "OERK", "OPKC")] }, 2026, 0, getCoords);
  buildScene(sectors);
  const [out, back] = sectors;
  const d = heading(back.route, back.rev, 0) - heading(out.route, out.rev, 1);
  assert.ok(Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) > 2.5, "about a half turn");
});

check("a route over the antimeridian stays continuous", () => {
  const { sectors } = collect({ "0-2026": [row(1, "1", "NZAA", "KLAX")] }, 2026, 0, getCoords);
  const { routes } = buildScene(sectors);
  const u = routes.get("KLAX-NZAA").u;
  for (let i = 1; i < u.length; i++) assert.ok(Math.abs(u[i] - u[i - 1]) < 0.1, "no jump of a whole world width");
});

check("unit space round-trips latitude and longitude", () => {
  const [lat, lon] = fromUnit(...toUnit(24.9065, 67.1608));
  assert.ok(Math.abs(lat - 24.9065) < 1e-9 && Math.abs(lon - 67.1608) < 1e-9);
});

check("POV: a sector plays 3.5 s up to 9 s by its own distance, divided by speed", () => {
  assert.equal(povSlotMs(0, 1), 3500);
  assert.equal(povSlotMs(10000, 1), 9000);
  assert.equal(povSlotMs(15000, 1), 9000);
  assert.equal(povSlotMs(10000, 2), 4500);
  const { sectors } = collect({ "0-2026": [row(1, "1", "WMKK", "WMKP"), row(2, "1", "WMKP", "WMKK"), row(3, "1", "WMKK", "OMDB")] }, 2026, 0, getCoords);
  const alone = collect({ "0-2026": [row(1, "1", "WMKK", "WMKP")] }, 2026, 0, getCoords).sectors[0];
  assert.equal(povSlotMs(sectors[0].km, 1), povSlotMs(alone.km, 1), "the same alone or next to a long sector");
  assert.ok(Math.abs(sectors[0].km - 325) < 15, String(sectors[0].km));
});

const VIEW = { w: 1000, h: 600 }, TALL = { w: 400, h: 800 };
const chain = () => {
  const { sectors } = collect({ "0-2026": [row(1, "1", "WMKK", "WMKP"), row(2, "1", "WMKP", "WMKK"), row(3, "1", "WMKK", "OMDB")] }, 2026, 0, getCoords);
  buildScene(sectors);
  return sectors;
};
const angle = (x, y) => Math.abs(((x - y + 540) % 360) - 180);

check("POV: pitch 60 (46 portrait) on the ground, 48 (38) at mid-cruise", () => {
  const [s] = chain();
  for (const [v, g, c] of [[VIEW, 60, 48], [TALL, 46, 38]]) {
    assert.ok(Math.abs(povCamera(s.route, s.rev, 0, v).pitch - g) < 1e-9);
    assert.ok(Math.abs(povCamera(s.route, s.rev, 1, v).pitch - g) < 1e-9);
    assert.ok(Math.abs(povCamera(s.route, s.rev, 0.5, v).pitch - c) < 1e-9);
  }
});

check("POV: take-off and landing share one zoom on short and long routes, cruise cranes out, never out to a half-curled map", () => {
  const [hop, , long] = chain();
  for (const v of [VIEW, TALL, { w: 1920, h: 900 }]) for (let i = 0; i <= 20; i++) assert.equal(povGlobe(povCamera(long.route, long.rev, i / 20, v).zoom, v), 1);
  const z = [povCamera(hop.route, hop.rev, 1, VIEW).zoom, povCamera(long.route, long.rev, 0, VIEW).zoom, povCamera(long.route, long.rev, 1, VIEW).zoom];
  assert.ok(Math.abs(z[0] - z[1]) < 1e-9 && Math.abs(z[1] - z[2]) < 1e-9);
  assert.ok(povCamera(long.route, long.rev, 0.5, VIEW).zoom <= z[0] - 0.85 + 1e-9);
  assert.ok(povCamera(hop.route, hop.rev, 0.5, VIEW).zoom <= z[0] - 0.85 + 1e-9);
});

check("POV: the camera sits on the aircraft, which shows low on screen, and looks along the route, swinging slowly", () => {
  const [hop, , long] = chain();
  const c = povCamera(long.route, long.rev, 0.5, VIEW), p = posOn(long.route, long.rev, 0.5);
  assert.ok(Math.abs(c.u - p[0]) < 1e-12 && Math.abs(c.v - p[1]) < 1e-12 && c.pad > 0.2);
  assert.ok(c.bearing > 270 && c.bearing < 310, `KUL to DXB heads west-north-west: ${c.bearing}`);
  const a = povCamera(hop.route, hop.rev, 0, VIEW).bearing, b = povCamera(hop.route, hop.rev, 1, VIEW).bearing;
  assert.ok(Math.abs(angle(b, a) - 34) < 4, `swings about 34 degrees over a short hop: ${a} ${b}`);
});

check("POV: a turnaround swings the camera from the landing pose to the next take-off pose", () => {
  const [out, back] = chain();
  const end = povCamera(out.route, out.rev, 1, VIEW), start = povCamera(back.route, back.rev, 0, VIEW);
  const t0 = povCamera(out.route, out.rev, 1, VIEW, heading(out.route, out.rev, 1), 0);
  const t1 = povCamera(out.route, out.rev, 1, VIEW, heading(back.route, back.rev, 0), 1);
  assert.ok(angle(t0.bearing, end.bearing) < 3 && angle(t1.bearing, start.bearing) < 3, `${t0.bearing} ${end.bearing} ${t1.bearing} ${start.bearing}`);
  assert.ok(Math.abs(t1.zoom - start.zoom) < 1e-9 && Math.abs(t1.u - start.u) < 1e-9);
});

check("POV: a blend starts on the overview, ends on the chase pose, and turns the short way", () => {
  const [, , long] = chain();
  const flat = { u: 0.7, v: 0.45, zoom: 3, pitch: 0, bearing: 0, pad: 0 }, c = povCamera(long.route, long.rev, 0, VIEW);
  assert.deepEqual(povBlend(flat, c, 0), flat);
  const e = povBlend(flat, c, 1);
  for (const k of ["u", "v", "zoom", "pitch", "pad"]) assert.ok(Math.abs(e[k] - c[k]) < 1e-9, k);
  assert.ok(angle(e.bearing, c.bearing) < 1e-9);
  assert.equal(povBlend({ ...flat, bearing: 350 }, { ...flat, bearing: 10 }, 0.5).bearing, 360);
  assert.ok(Math.abs(povBlend({ ...flat, u: 0.99 }, { ...flat, u: 0.01 }, 0.5).u - 1) < 1e-12, "across the antimeridian");
});

check("POV: a gap pulls out flat to show both airports", () => {
  const a = toUnit(P.WMKP.lat, P.WMKP.lon), b = toUnit(P.OMDB.lat, P.OMDB.lon);
  const o = povOverview(a, b, VIEW), [hop] = chain();
  assert.equal(o.pitch, 0);
  assert.ok(o.zoom <= povCamera(hop.route, hop.rev, 0, VIEW).zoom - 1);
  assert.ok(Math.abs(o.u - (a[0] + b[0]) / 2) < 1e-12);
});

check("POV: heading stays continuous across the antimeridian", () => {
  const { sectors } = collect({ "0-2026": [row(1, "1", "NZAA", "KLAX")] }, 2026, 0, getCoords);
  buildScene(sectors);
  const s = sectors[0];
  let prev = povCamera(s.route, s.rev, 0, VIEW);
  for (let i = 1; i <= 100; i++) {
    const c = povCamera(s.route, s.rev, i / 100, VIEW);
    assert.ok(angle(c.bearing, prev.bearing) < 3 && Math.abs(c.u - prev.u) < 0.05, `step ${i}`);
    prev = c;
  }
});

check("POV globe: the camera sees what is ahead, not the far side of the earth or what is behind it", () => {
  const at = (lat, lon) => toUnit(lat, lon);
  const [u, v] = at(2.75, 101.71);   // looking at KUL, heading north-west, low
  const see = povViewer({ u, v, zoom: 6.5, pitch: 60, bearing: 300 }, 600);
  assert.ok(see(...at(5.3, 100.28)), "Penang, ahead");
  assert.ok(see(...at(2.75, 101.71)), "the point it looks at");
  assert.ok(!see(...at(-2.75, -78.29)), "the far side of the earth");
  assert.ok(!see(...at(-5, 110)), "well behind the camera");
  const far = povViewer({ u, v, zoom: 2, pitch: 0, bearing: 0 }, 600);   // zoomed out, looking straight down
  assert.ok(far(...at(25.25, 55.36)) && far(...at(35.6, 139.8)), "Dubai and Tokyo on the near side");
  assert.ok(!far(...at(33.94, -118.41)), "Los Angeles round the back");
});

check("POV sky: the time runs from STD to STA in UTC, into the next day when STA is earlier", () => {
  const s = (std, sta) => ({ date: "2025-12-03", row: { std, sta } });
  assert.equal(new Date(povSkyTime(s("06:00", "13:00"), 0)).toISOString(), "2025-12-03T06:00:00.000Z");
  assert.equal(new Date(povSkyTime(s("06:00", "13:00"), 0.5)).toISOString(), "2025-12-03T09:30:00.000Z");
  assert.equal(new Date(povSkyTime(s("22:00", "02:00"), 1)).toISOString(), "2025-12-04T02:00:00.000Z");
  assert.equal(new Date(povSkyTime(s("2300", "0100"), 0.5)).toISOString(), "2025-12-04T00:00:00.000Z");
  assert.equal(povSkyTime(s("06:00", ""), 0.5), null);
  assert.equal(povSkyTime(s("", ""), 0), null);
});

check("POV sky: day, dusk and stars follow the sun", () => {
  const noon = povSkyLight(60), dusk = povSkyLight(-6), night = povSkyLight(-30);
  assert.ok(noon.day === 1 && noon.stars === 0 && noon.dusk === 0);
  assert.ok(night.day === 0 && night.stars === 1 && night.dusk === 0);
  assert.ok(povSkyLight(-2).dusk === 1 && dusk.dusk > 0.5 && dusk.day > 0 && dusk.day < 1 && dusk.stars > 0 && dusk.stars < 1);
});

check("POV sky: between sectors day crossfades to night through dusk, and the sun fades out as the moon fades in", () => {
  const day = { light: povSkyLight(40), sun: { az: 1, alt: 0.5 }, moon: null }, night = { light: povSkyLight(-40), sun: null, moon: { az: 2, alt: 0.3, phase: 0.5 } };
  assert.equal(povSkyMix(day, night, 0), day);
  assert.equal(povSkyMix(day, night, 1), night);
  assert.equal(povSkyMix(day, null, 0.5), day);
  const mid = povSkyMix(day, night, 0.5), q = povSkyMix(day, night, 0.25), q3 = povSkyMix(day, night, 0.75);
  assert.ok(Math.abs(mid.light.day - 0.5) < 1e-9 && mid.light.dusk > 0.7, "half way: half light, a dusk glow");
  assert.ok(q.sun.alpha === 0.5 && !q.moon && q3.moon.alpha === 0.5 && !q3.sun);
  let prev = povSkyMix(day, night, 0).light.day;
  for (let i = 1; i <= 20; i++) { const d = povSkyMix(day, night, i / 20).light.day; assert.ok(d <= prev + 1e-12); prev = d; }
});

check("POV tiles: each sector lists its poses, with the glide first when it leaves from another airport", () => {
  const { sectors } = collect({ "0-2026": [row(1, "1", "OPKC", "OERK", "02:00"), row(2, "1", "OERK", "OPKC", "09:00"), row(3, "2", "OMDB", "OPKC", "03:00")] }, 2026, 0, getCoords);
  buildScene(sectors);
  assert.equal(povSectorPoses(sectors, 0, VIEW).length, 21);
  assert.equal(povSectorPoses(sectors, 1, VIEW).length, 24, "a turnaround swings round instead of gliding");
  const g = povSectorPoses(sectors, 2, VIEW);
  assert.equal(g.length, 24);
  assert.ok(g[1].pitch === 0 && g.every(p => Number.isFinite(p.u) && Number.isFinite(p.zoom)));
  assert.equal(tileUrl("https://t.example/{z}/{x}/{y}.mvt", { z: 6, x: 50, y: 31 }), "https://t.example/6/50/31.mvt");
});

check("POV curl: flat when zoomed out, a globe at the chase zoom, and only once a globe would fill the screen", () => {
  const ground = Math.log2(VIEW.w / 512) + 6, edge = povEdgeZoom(VIEW);
  assert.equal(povGlobe(2, VIEW), 0, "a month's flat view stays flat");
  assert.equal(povGlobe(ground, VIEW), 1, "the chase view is a globe");
  assert.equal(povFlat(2, VIEW), 1);
  let prev = 0;
  for (let z = 1; z <= 8; z += 0.1) { const g = povGlobe(z, VIEW); assert.ok(g >= prev && g >= 0 && g <= 1); prev = g; }
  // where it starts to curl, a globe of that size (at the equator, the smallest) reaches past the screen's corners
  const d = 1.5 * VIEW.h, R = 512 * 2 ** edge / (2 * Math.PI);
  assert.ok(Math.abs(Math.asin(R / (R + d)) - Math.atan(Math.hypot(VIEW.w, VIEW.h) / 2 / d)) < 1e-9, "the earth's edge is just off the screen");
  assert.ok(povEdgeZoom({ w: 2400, h: 1400 }) > edge, "a bigger screen waits for a closer zoom");
  assert.deepEqual(povProjection(3).type, ["interpolate", ["linear"], ["zoom"], 3, "mercator", 4, "vertical-perspective"]);
});

check("POV height: one continuous arc, on the ground at both ends and highest halfway, with no level part", () => {
  assert.equal(povAltitude(0), 0);
  assert.ok(Math.abs(povAltitude(1)) < 1e-9);
  assert.equal(povAltitude(0.5), 1);
  for (let i = 1; i <= 50; i++) {
    assert.ok(povAltitude(i / 100) > povAltitude((i - 1) / 100), "climbs all the way to the middle");
    assert.ok(Math.abs(povAltitude(i / 100) - povAltitude(1 - i / 100)) < 1e-9, "comes down the way it went up");
  }
});

check("POV dive: starts on the flat view and ends on the chase pose, the centre ahead of the zoom", () => {
  const flat = { u: 0.2, v: 0.45, zoom: 2, pitch: 0, bearing: 0, pad: 0 }, chase = { u: 0.25, v: 0.47, zoom: 6.5, pitch: 60, bearing: 120, pad: 0.3 };
  assert.deepEqual(povEngage(flat, chase, 0), flat);
  const end = povEngage(flat, chase, 1);
  for (const k of ["u", "v", "zoom", "pitch", "bearing", "pad"]) assert.ok(Math.abs(end[k] - chase[k]) < 1e-9, k);
  const mid = povEngage(flat, chase, 0.5);
  assert.ok((mid.u - flat.u) / (chase.u - flat.u) > (mid.zoom - flat.zoom) / (chase.zoom - flat.zoom));
});

const flatTpl = "https://{s}.t.example/{z}/{x}/{y}@2x.png?k=1", flatView = { w: 512, h: 512 };
check("flat tiles: Leaflet's level, range, wrap and subdomain, one tile wider", () => {
  const tpl = flatTpl, view = flatView;
  // u = v = 0.5 at zoom 3: Leaflet shows tiles 3..4 each way; one wider is 2..5
  const mid = flatTiles(tpl, "abcd", [{ u: 0.5, v: 0.5, z: 3 }], view);
  assert.equal(mid.length, 16);
  assert.ok(mid.includes("https://b.t.example/3/2/3@2x.png?k=1"));   // (2 + 3) % 4 = 1: b
  assert.ok(mid.includes("https://c.t.example/3/5/5@2x.png?k=1"));
  assert.ok(!mid.some(u => u.includes("/3/6/") || u.includes("/3/1/")));
  // zoom 3.6 rounds to level 4
  assert.ok(flatTiles(tpl, "abcd", [{ u: 0.5, v: 0.5, z: 3.6 }], view).every(u => u.includes("/4/")));
  // on the antimeridian the range wraps round to x = 0 and 1
  const xs = new Set(flatTiles(tpl, "abcd", [{ u: 0.999, v: 0.5, z: 3 }], view).map(u => +u.split("/")[4]));
  assert.deepEqual([...xs].sort((a, b) => a - b), [0, 1, 5, 6, 7]);
  // the top of the world: rows start at 0
  const ys = new Set(flatTiles(tpl, "abcd", [{ u: 0.5, v: 0.001, z: 3 }], view).map(u => +u.split("/")[5].split("@")[0]));
  assert.deepEqual([...ys].sort((a, b) => a - b), [0, 1, 2]);
});

globalThis.fetch = async () => ({ arrayBuffer: async () => new ArrayBuffer(0) });
await fetchTiles(flatTiles(flatTpl, "abcd", [{ u: 0.5, v: 0.5, z: 3 }], flatView).slice(0, 4), new AbortController().signal);
check("flat tiles: once fetched, a tile isn't listed again", () => {
  assert.equal(flatTiles(flatTpl, "abcd", [{ u: 0.5, v: 0.5, z: 3 }], flatView).length, 12);
});

console.log(`\n${passed} checks passed`);
