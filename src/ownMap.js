// Our own basemap: OpenStreetMap vector tiles (Protomaps, ODbL) from the map pack the user downloaded (src/offlinePacks.js),
// drawn with MapLibre. It is the map that works offline, so it never asks CARTO for anything. The colours follow CARTO's open style
// definitions for Dark Matter and Positron (github.com/CartoDB/basemap-styles, BSD-3-Clause, Copyright (c) 2018 CartoDB Inc.).
// Loaded on demand (see mapBase.js): it brings in the pmtiles and Protomaps style packages.
import { layers, namedFlavor } from "@protomaps/basemaps";
import { Protocol, PMTiles } from "pmtiles";
import { packSource } from "./offlinePacks";

export const TILES_HOST = "https://tiles.claudeborne.my";   // the fonts and icons; the service worker keeps them for offline
const ATTRIBUTION = "© OpenStreetMap contributors, © Protomaps";

const same = (keys, v) => Object.fromEntries(keys.map(k => [k, v]));
const LANDCOVER = ["barren", "farmland", "forest", "glacier", "grassland", "scrub", "urban_area"];
const POIS = ["blue", "green", "lapis", "pink", "red", "slategray", "tangerine", "turquoise"];
const GROUND = ["park_a", "park_b", "hospital", "industrial", "school", "wood_a", "wood_b", "pedestrian", "scrub_a", "scrub_b", "sand", "beach", "zoo", "military"];
const ROAD_CASE = ["minor_service_casing", "minor_casing", "link_casing", "major_casing_late", "major_casing_early", "highway_casing_late", "highway_casing_early"];
const ROAD_FILL = ["minor_service", "minor_a", "minor_b", "link", "major", "highway"];
const BRIDGE_CASE = ["bridges_other_casing", "bridges_minor_casing", "bridges_link_casing", "bridges_major_casing", "bridges_highway_casing"];
const BRIDGE_FILL = ["bridges_other", "bridges_minor", "bridges_link", "bridges_major", "bridges_highway"];
const TUNNEL_CASE = ["tunnel_other_casing", "tunnel_minor_casing", "tunnel_link_casing", "tunnel_major_casing", "tunnel_highway_casing"];
const TUNNEL_FILL = ["tunnel_other", "tunnel_minor", "tunnel_link", "tunnel_major", "tunnel_highway"];

// CARTO Dark Matter: near-black land on slightly lighter water, roads drawn as dark lines with a lighter edge. The sea is
// #2c353c because that is what CARTO's dark_all tiles (the map users see today) draw; the GL style says #212121.
const DARK = {
  background: "#2c353c", earth: "#0e0e0e", water: "#2c353c", buildings: "#000", aerodrome: "#111", runway: "#111", pier: "#161616",
  other: "#262626", railway: "#1a1a1a", boundaries: "#292929",
  roads_label_minor: "#383838", roads_label_minor_halo: "#111", roads_label_major: "#383838", roads_label_major_halo: "#111",
  ocean_label: "#3c3c3c", subplace_label: "#666", subplace_label_halo: "#222", city_label: "#666", city_label_halo: "#222",
  state_label: "#444", state_label_halo: "#111", country_label: "#555", address_label: "#515151", address_label_halo: "#151515",
  ...same(GROUND, "#0e0e0e"), ...same(ROAD_CASE, "#232323"), ...same(ROAD_FILL, "#0b0b0b"),
  ...same(BRIDGE_CASE, "#232323"), ...same(BRIDGE_FILL, "#0b0b0b"), ...same(TUNNEL_CASE, "#1a1a1a"), ...same(TUNNEL_FILL, "#161616"),
  landcover: { ...same(LANDCOVER, "#0e0e0e"), urban_area: "#000" }, pois: same(POIS, "#515151"),
};
// CARTO Positron: pale grey land, blue-grey water, white roads.
const LIGHT = {
  background: "#d4dadc", earth: "#fafaf8", water: "#d4dadc", buildings: "#ededed", aerodrome: "#e8e8e8", runway: "#e8e8e8", pier: "#e8e8e8",
  other: "#d5d5d5", railway: "#ddd", boundaries: "#ead5d7", glacier: "#fff",
  roads_label_minor: "#838383", roads_label_minor_halo: "#fff", roads_label_major: "#757575", roads_label_major_halo: "#fff",
  ocean_label: "#abb6be", subplace_label: "#697b89", subplace_label_halo: "rgba(255,255,255,0.5)", city_label: "#697b89", city_label_halo: "rgba(255,255,255,0.5)",
  state_label: "#97a4ae", state_label_halo: "#fafaf8", country_label: "#8a99a4", address_label: "#838383", address_label_halo: "#fff",
  ...same(GROUND, "#f2f6f0"), hospital: "#f5f5f2", industrial: "#f5f5f2", school: "#f5f5f2", pedestrian: "#f5f5f3", sand: "#fafaf8", beach: "#fafaf8",
  ...same(ROAD_CASE, "#ddd"), ...same(ROAD_FILL, "#fdfdfd"), major: "#fff", highway: "#fff",
  ...same(BRIDGE_CASE, "#ddd"), ...same(BRIDGE_FILL, "#fdfdfd"), ...same(TUNNEL_CASE, "#ddd"), ...same(TUNNEL_FILL, "#eee"),
  landcover: { ...same(LANDCOVER, "#f2f6f0"), urban_area: "#ededed", glacier: "#fff" }, pois: same(POIS, "#7d9c83"),
};

// shortcut: temporary diagnostics (Settings > Offline maps > "Show map diagnostics") to find why panning leaves blank tiles on an
// iPad. Remove with the switch once that is fixed.
const stats = { req: 0, ok: 0, err: 0, abort: 0, last: "-" };
export const debugOn = () => localStorage.getItem("elb_map_debug") === "1";
export function mountDebug(leaflet, gl) {
  const el = document.createElement("div");
  el.style.cssText = "position:absolute;left:8px;top:8px;z-index:1000;pointer-events:none;padding:6px 8px;font:11px/1.4 var(--cb-font-mono,monospace);color:var(--cb-ink);background:color-mix(in srgb,var(--cb-surface) 85%,transparent);border:1px solid var(--cb-line-2);white-space:pre;max-width:90%;overflow:hidden";
  leaflet.getContainer().appendChild(el);
  let renders = 0, glErrors = 0, lastGl = "-";
  // fonts and icons (/assets/) come through the service worker's cache: count them, and which one has waited longest
  const asset = { ask: 0, ok: 0, err: 0, last: "-" }, pending = new Map(), realFetch = window.fetch;
  const ours = function (input) {
    const url = typeof input === "string" ? input : input.url;
    if (!url.includes("/assets/")) return realFetch.apply(this, arguments);
    const id = Symbol();
    asset.ask++;
    pending.set(id, { url, t: Date.now() });
    return realFetch.apply(this, arguments).then(r => {
      pending.delete(id);
      if (r.ok) asset.ok++; else { asset.err++; asset.last = `${r.status} ${url.slice(-34)}`; }
      return r;
    }, e => { pending.delete(id); asset.err++; asset.last = `${e.name} ${url.slice(-34)}`; throw e; });
  };
  window.fetch = ours;
  // when each tile was first seen not loaded, so the box can show how long the oldest has been stuck
  const since = new Map();
  let slowest = "-";
  const tileStates = () => {
    const n = {}, seen = new Set();
    try {
      Object.values(gl.style.tileManagers).forEach(tm => {
        const v = tm._inViewTiles;
        Object.values(v._tiles || v).forEach(t => {
          n[t.state] = (n[t.state] || 0) + 1;
          if (t.state === "loaded") return;
          const c = t.tileID.canonical, key = `${c.z}/${c.x}/${c.y} ${t.state} ${t.actor?.name || "no worker"}`;
          seen.add(key);
          if (!since.has(key)) since.set(key, Date.now());
        });
      });
    } catch { return "?"; }
    since.forEach((_, k) => { if (!seen.has(k)) since.delete(k); });
    let w = null;
    since.forEach((t, k) => { if (!w || t < w[1]) w = [k, t]; });
    slowest = w ? `${w[0]} for ${((Date.now() - w[1]) / 1000).toFixed(1)}s` : "-";
    return Object.entries(n).map(([k, v]) => `${k} ${v}`).join("  ") || "none";
  };
  // asks every map worker a question that any live worker answers at once; a worker iOS has silenced never does
  let workers = "-";
  const pingWorkers = () => {
    try {
      const ask = a => Promise.race([a.sendAsync({ type: "__ping__" }).then(() => "ok", () => "ok"), new Promise(r => setTimeout(() => r("DEAD"), 1500))]);
      Promise.all(gl.style.dispatcher.actors.map(ask)).then(r => { workers = r.map((v, i) => `${i}:${v}`).join("  "); });
    } catch { workers = "?"; }
  };
  const onRender = () => renders++;
  const onError = e => { glErrors++; lastGl = `${e.sourceId || ""} ${e.error?.message || e.message || "?"}`.slice(0, 80); };
  gl.on("render", onRender);
  gl.on("error", onError);
  const oldest = () => {
    let w = null;
    pending.forEach(p => { if (!w || p.t < w.t) w = p; });
    return w ? `${((Date.now() - w.t) / 1000).toFixed(1)}s ${w.url.slice(-34)}` : "-";
  };
  const tick = () => {
    const c = leaflet.getCenter(), g = gl.getCenter();
    el.textContent = [
      `tiles asked ${stats.req}  ok ${stats.ok}  failed ${stats.err}  cancelled ${stats.abort}  waiting ${stats.req - stats.ok - stats.err - stats.abort}`,
      `last tile error: ${stats.last}`,
      `map errors ${glErrors}: ${lastGl}`,
      `leaflet ${c.lat.toFixed(2)},${c.lng.toFixed(2)} z${leaflet.getZoom().toFixed(2)}`,
      `gl      ${g.lat.toFixed(2)},${g.lng.toFixed(2)} z${gl.getZoom().toFixed(2)}`,
      `frames ${renders}  tiles loaded ${gl.areTilesLoaded()}  moving ${gl.isMoving()}`,
      `engine tiles: ${tileStates()}`,
      `oldest unloaded tile: ${slowest}`,
      `map workers: ${workers}`,
      `fonts/icons asked ${asset.ask}  ok ${asset.ok}  failed ${asset.err}  waiting ${pending.size}`,
      `oldest waiting: ${oldest()}`,
      `last font/icon error: ${asset.last}`,
    ].join("\n");
  };
  const timer = setInterval(tick, 400), pinger = setInterval(pingWorkers, 3000);
  pingWorkers();
  tick();
  return () => { clearInterval(timer); clearInterval(pinger); if (window.fetch === ours) window.fetch = realFetch; gl.off("render", onRender); gl.off("error", onError); el.remove(); };
}

let protocol = null;
const counted = (params, ctl) => {
  stats.req++;
  return protocol.tile(params, ctl).then(r => { stats.ok++; return r; }, e => {
    if (e?.name === "AbortError") stats.abort++; else { stats.err++; stats.last = `${e?.name}: ${e?.message}`.slice(0, 80); }
    throw e;
  });
};
// Points MapLibre's pmtiles protocol at the downloaded pack, as "pmtiles://elb-pack:<id>". A new PMTiles each time, so a pack
// that was updated or removed since is read afresh. maplibre is the module loadMaplibre() gives.
function pointAtPack(maplibre, id) {
  if (!protocol) { protocol = new Protocol(); maplibre.addProtocol("pmtiles", counted); }
  const source = packSource(id);
  protocol.add(new PMTiles(source));
  return `pmtiles://${source.getKey()}`;
}
// The ground for Tail Cam's 3D terrain, from the terrain pack
export const ownTerrain = maplibre => ({ type: "raster-dem", url: pointAtPack(maplibre, "terrain"), encoding: "terrarium", tileSize: 512 });

// The MapLibre style for the theme, reading the map pack.
export function ownStyle(maplibre, isLight) {
  const name = isLight ? "light" : "dark";
  const flavor = { ...namedFlavor(name), ...(isLight ? LIGHT : DARK) };
  return {
    version: 8,
    glyphs: `${TILES_HOST}/assets/fonts/{fontstack}/{range}.pbf`,
    sprite: `${TILES_HOST}/assets/sprites/v4/${name}`,
    sources: { protomaps: { type: "vector", url: pointAtPack(maplibre, "map"), attribution: ATTRIBUTION } },
    layers: layers("protomaps", flavor, { lang: "en" }),
  };
}
