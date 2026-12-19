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

let protocol = null;
// Points MapLibre's pmtiles protocol at the downloaded pack, as "pmtiles://elb-pack:<id>". A new PMTiles each time, so a pack
// that was updated or removed since is read afresh. maplibre is the module loadMaplibre() gives.
function pointAtPack(maplibre, id) {
  if (!protocol) { protocol = new Protocol(); maplibre.addProtocol("pmtiles", protocol.tile); }
  const source = packSource(id);
  protocol.add(new PMTiles(source));
  return `pmtiles://${source.getKey()}`;
}
// The ground for Tail Cam's 3D terrain, from the terrain pack
export const ownTerrain = maplibre => ({ type: "raster-dem", url: pointAtPack(maplibre, "terrain"), encoding: "terrarium", tileSize: 512 });

// A label shows the English name, and under it the local name when that is in another script (Chinese, Thai, Arabic, Devanagari...).
// The user wants Roman letters only, and the Devanagari font is not in the offline assets (it drew boxes). This makes "has a script"
// false, and so are the extra name segments (name2, name3), so every label is the English name alone.
// shortcut: a place with no English name still shows its local name.
const romanOnly = n => Array.isArray(n)
  ? n.length === 2 && n[0] === "has" && /^(script[23]?|(pgf:)?name[23])$/.test(n[1]) ? false : n.map(romanOnly)
  : n;

// The MapLibre style for the theme, reading the map pack.
export function ownStyle(maplibre, isLight) {
  const name = isLight ? "light" : "dark";
  const flavor = { ...namedFlavor(name), ...(isLight ? LIGHT : DARK) };
  const styled = layers("protomaps", flavor, { lang: "en" }).map(l => l.layout?.["text-field"] ? { ...l, layout: { ...l.layout, "text-field": romanOnly(l.layout["text-field"]) } } : l);
  return {
    version: 8,
    glyphs: `${TILES_HOST}/assets/fonts/{fontstack}/{range}.pbf`,
    sprite: `${TILES_HOST}/assets/sprites/v4/${name}`,
    sources: { protomaps: { type: "vector", url: pointAtPack(maplibre, "map"), attribution: ATTRIBUTION } },
    layers: styled,
  };
}
