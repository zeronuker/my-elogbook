// Shared by the Route map modal and the Logbook MAP view: basemaps, map colours and route geometry.
import L from "leaflet";
import { feature } from "topojson-client";
import landTopology from "world-atlas/land-110m.json";

// Map-area colors the CSS variables can't reach (vector basemap, canvas, markers).
export const MAP_COLORS = {
  dark:  { ocean: "#060a10", landFill: "#16263b", landStroke: "#2a4a6a", dotRing: "#3FE0C5",
    horizon: "#080d17", hillShadow: "#000000", hillLight: "#2a4a6a" },
  light: { ocean: "#d6dde3", landFill: "#f3f4f6", landStroke: "#b9c3cf", dotRing: "#0b6b5d",
    horizon: "#e9e4d9", hillShadow: "#7d8a99", hillLight: "#ffffff" },
};
// The POV sky (src/povSky.js), the same in both themes: it follows the time of day. [r, g, b]
export const SKY_COLORS = {
  dayTop: [38, 98, 178], dayLow: [150, 196, 232], nightTop: [2, 4, 12], nightLow: [12, 22, 42], dusk: [236, 138, 82],
  star: [235, 240, 255], milky: [180, 190, 230], sun: [255, 236, 190], moon: [232, 234, 240],
};
export const ROUTE_COLOR_DEP = [236, 72, 153];  // #ec4899 magenta — departure end
export const ROUTE_COLOR_ARR = { dark: [250, 204, 21], light: [245, 158, 11] };  // yellow / amber (yellow washes out on light maps)

// Mapterhorn is the terrain under Tail Cam, online and offline; its licences ask for "© Mapterhorn" linked to its credits page.
const MAPTERHORN = '<a href="https://mapterhorn.com/attribution/" target="_blank" rel="noopener">© Mapterhorn</a>';
const OWN_CREDIT = `© OpenStreetMap contributors, © Protomaps, ${MAPTERHORN}`;

export const BASEMAPS = {
  carto:  { label: "CARTO DARK", type: "tile",
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=cb1_3i3x_1_c753f0b8edbf6bd3a0226da6",
    subdomains: "abcd", maxZoom: 19, attribution: `© OpenStreetMap, © CARTO, ${MAPTERHORN}` },
  cartoLight: { label: "CARTO LIGHT", type: "tile",
    url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=cb1_3i3x_1_c753f0b8edbf6bd3a0226da6",
    subdomains: "abcd", maxZoom: 19, attribution: `© OpenStreetMap, © CARTO, ${MAPTERHORN}` },
  // The online map: CARTO's vector style drawn by MapLibre, like our own offline map (smooth zoom and pan, no tile swaps).
  cartoVector: { label: "CARTO VECTOR", type: "maplibre",
    styleUrl: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
    attribution: `© OpenStreetMap, © CARTO, ${MAPTERHORN}` },
  cartoVectorLight: { label: "CARTO VECTOR LIGHT", type: "maplibre",
    styleUrl: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
    attribution: `© OpenStreetMap, © CARTO, ${MAPTERHORN}` },
  stadia: { label: "STADIA DARK", type: "tile",
    url: "https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png",
    maxZoom: 20, attribution: "© Stadia Maps, © OpenMapTiles, © OpenStreetMap" },
  esri:   { label: "SATELLITE (ESRI)", type: "tile",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    maxZoom: 19, attribution: "© Esri" },
  vector: { label: "VECTOR (NO WATERMARK)", type: "vector" },
  // Our own tiles (src/ownMap.js): the map that can work offline
  own:      { label: "OWN DARK", type: "own", light: false, attribution: OWN_CREDIT },
  ownLight: { label: "OWN LIGHT", type: "own", light: true, attribution: OWN_CREDIT },
};

// Online: CARTO for the theme. Offline: the bundled vector outline, since tiles can't load (MapView picks our own map instead
// when the user has downloaded the map pack).
export const defaultBasemap = isLight => !navigator.onLine ? "vector" : isLight ? "cartoVectorLight" : "cartoVector";

// MapLibre (needed only for the CARTO Vector basemap) adds ~900KB to the
// bundle, so it's loaded on demand instead of bundled into the main chunk.
let maplibrePromise = null;
export function loadMaplibre() {
  if (!maplibrePromise) {
    maplibrePromise = Promise.all([
      import("maplibre-gl"),
      import("maplibre-gl/dist/maplibre-gl.css"),
    ]).then(([maplibre]) => {
      // Vite's dev-server transform injects an HMR-client import into every
      // module it serves, including maplibre-gl's own worker bundle — which
      // throws inside a Worker's global scope (no `document`). Point at a
      // plain static copy of the same file (see vite.config.js) so it's
      // served untouched instead.
      maplibre.setWorkerUrl("/maplibre-gl-worker.mjs");
      return maplibre;
    });
  }
  return maplibrePromise;
}
// The POV camera's tilted map: CARTO's vector style for the theme over 3D terrain from Mapterhorn (free, no key), with
// a faint hillshade so the hills read, drawn as a globe. Only the main place names show (POV_NAMES), fading in.
// Resolves once the style has loaded. Nothing on it takes touch: the camera drives it.
// Offline (own = { terrain }) it draws our own map from the downloaded pack instead, with the terrain pack's ground if that
// is installed (flat ground if not), and no flat-map overlay: both maps are then the same style.
const POV_STYLE = {
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
  light: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
};
// The names Tail Cam keeps, in CARTO's style and in our own: countries, seas and oceans, and big cities. The flat map has them all.
const POV_NAMES = ["place_country_1", "place_country_2", "watername_ocean", "watername_sea", "place_city_dot_r2",
  "places_country", "water_label_ocean", "places_locality"];
const DEM = { type: "raster-dem", tiles: ["https://tiles.mapterhorn.com/{z}/{x}/{y}.webp"], encoding: "terrarium", tileSize: 512, maxzoom: 12 };
export async function mountPovMap(container, isLight, own = null) {
  const [maplibre, ownMap] = await Promise.all([loadMaplibre(), own && import("./ownMap")]);
  const c = MAP_COLORS[isLight ? "light" : "dark"];
  const map = new maplibre.Map({
    container, style: own ? ownMap.ownStyle(maplibre, isLight) : POV_STYLE[isLight ? "light" : "dark"], interactive: false, attributionControl: false,
    center: [0, 20], zoom: 1, maxPitch: 70, cancelPendingTileRequestsWhileZooming: false,
  });
  await new Promise(res => map.once("load", res));
  map.setProjection({ type: "globe" });
  // CARTO draws land as its background showing through the sea, so a tile still loading showed as a dark square, even
  // far out to sea and at the horizon. Instead the background is the sea, and land is drawn from the tiles' own "earth"
  // shapes (unused by the style), over a coarse world outline that stands in where a tile hasn't arrived yet.
  // (our own style is already drawn that way: its background is the sea, and it has an "earth" layer)
  const style = map.getStyle(), sea = style.layers.find(l => l.id === "water"), bg = style.layers.find(l => l.type === "background");
  const landColor = own ? style.layers.find(l => l.id === "earth").paint["fill-color"] : bg.paint["background-color"];
  const above = style.layers.find(l => l.type !== "background").id;
  style.layers.filter(l => l.type === "symbol" && !POV_NAMES.includes(l.id)).forEach(l => map.setLayoutProperty(l.id, "visibility", "none"));
  if (own) map.setFilter("places_locality", ["all", ["==", ["get", "kind"], "locality"], ["<=", ["coalesce", ["get", "min_zoom"], 0], 3]]);
  else map.setLayerZoomRange("place_city_dot_r2", 4, 24);   // CARTO stops it at zoom 7, where its smaller cities take over
  map.setPaintProperty(bg.id, "background-color", sea.paint["fill-color"]);
  map.addSource("pov-land", { type: "geojson", data: unwrapAntimeridian(feature(landTopology, landTopology.objects.land)) });
  map.addLayer({ id: "pov-land", type: "fill", source: "pov-land", paint: { "fill-color": landColor } }, above);
  map.addLayer({ id: "pov-earth", type: "fill", source: sea.source, "source-layer": "earth", paint: { "fill-color": landColor } }, above);
  const dem = own ? (own.terrain ? ownMap.ownTerrain(maplibre) : null) : DEM;
  if (dem) {
    map.addSource("pov-dem", dem);
    map.setTerrain({ source: "pov-dem", exaggeration: 1.45 });
    map.addSource("pov-hill", dem);   // its own source: MapLibre advises against sharing one with the terrain
    const label = map.getStyle().layers.find(l => l.type === "symbol");
    map.addLayer({ id: "pov-hill", type: "hillshade", source: "pov-hill",
      paint: { "hillshade-exaggeration": 0.35, "hillshade-shadow-color": c.hillShadow, "hillshade-highlight-color": c.hillLight, "hillshade-accent-color": c.hillShadow } }, label?.id);
  }
  // No glow round the earth (on by default): MapLibre draws it at a full globe's edge, so it sat inside a partly curled
  // map. Above the horizon the map is see-through: the sky canvas under it (src/povSky.js) shows there.
  map.setSky({ "sky-color": "transparent", "horizon-color": "transparent", "fog-color": c.horizon, "sky-horizon-blend": 0.5, "horizon-fog-blend": 0.4, "fog-ground-blend": 0.9,
    "atmosphere-blend": 0 });
  // No flat-map overlay for the hand-over: the flat map is CARTO's vector style too (or our own map offline), the same style as
  // this one, so nothing shows when it hands over.
  // shortcut: MapLibre 6.9 throws "Out of range source coordinates for DEM data" when it samples the ground at zoom 0 on
  // the globe, from inside jumpTo and its render loop, which freezes the camera. Read 0 there instead. Recheck when
  // maplibre-gl is upgraded. Patched on the class, since the terrain reads it at once.
  const proto = map.terrain && Object.getPrototypeOf(map.terrain);
  if (proto && !proto.povGuarded) {
    const read = proto.getElevationForLngLat;
    proto.getElevationForLngLat = function (...a) { try { return read.apply(this, a); } catch { return 0; } };
    proto.povGuarded = true;
  }
  return map;
}

let maplibreGLPromise = null;
function loadMaplibreGL() {
  if (!maplibreGLPromise) {
    maplibreGLPromise = Promise.all([loadMaplibre(), import("@maplibre/maplibre-gl-leaflet")])
      .then(([, { maplibreGL }]) => maplibreGL);
  }
  return maplibreGLPromise;
}

// Leaflet draws straight pixel lines between consecutive ring points — it
// doesn't know a ring crosses the antimeridian. Natural Earth's land-110m
// has a few rings that do (Russia's Chukotka peninsula, Antarctica's wrap),
// which otherwise render as a long straight band cutting across the map.
// Unwrapping keeps each ring's longitudes continuous (e.g. 179 -> 181
// instead of 179 -> -179) so Leaflet draws the true shape instead of a cut.
function unwrapAntimeridian(geojson) {
  const unwrapRing = ring => {
    let prevLon = ring[0][0];
    const unwrapped = ring.map(([lon, lat], i) => {
      if (i === 0) return [lon, lat];
      let d = lon - prevLon;
      while (d > 180) d -= 360;
      while (d < -180) d += 360;
      prevLon += d;
      return [prevLon, lat];
    });
    // A single crossing shifts the *rest* of the ring by a full 360°, even
    // though the ring as a whole doesn't need it (e.g. Eurasia's coastline
    // touches the antimeridian once near Siberia, then the unwrap carries
    // that -360 offset through the rest of Europe/Asia). Re-center the whole
    // ring back onto its natural range so it lands where it actually is.
    const avgLon = unwrapped.reduce((s, p) => s + p[0], 0) / unwrapped.length;
    const shift = Math.round(avgLon / 360) * 360;
    return shift ? unwrapped.map(([lon, lat]) => [lon - shift, lat]) : unwrapped;
  };
  geojson.features.forEach(f => {
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    f.geometry.coordinates = f.geometry.type === "Polygon"
      ? polys[0].map(unwrapRing)
      : polys.map(rings => rings.map(unwrapRing));
  });
  return geojson;
}

// The map needs panes "basePane" (below everything) before a basemap can be mounted.
export function createBasePanes(map) {
  // Dedicated pane below the default overlayPane (where routes/markers
  // live) so the basemap can never end up drawn on top of them, no
  // matter what order layers get added/swapped in.
  map.createPane("basePane").style.zIndex = 200;
  // Routes sit above the basemap but below the airport markers (overlayPane, 400).
  map.createPane("routesPane").style.zIndex = 350;
}

// Tile layer that also loads a margin of tiles around the screen (loadPad = fraction of the screen on each side),
// so a fast-moving camera finds its tiles already there instead of grey gaps.
const PaddedTileLayer = L.TileLayer.extend({
  _getTiledPixelBounds(center) {
    return L.TileLayer.prototype._getTiledPixelBounds.call(this, center).pad(this.options.loadPad || 0);
  },
});

// MapLibre settings for the GL base layers (own map, CARTO vector): follow Leaflet every frame (16 ms, not 32), keep tile requests going
// while zooming (cancelling them left blanks until they were asked for again), remember more zoom levels, and cap the pixel ratio
// (a 3x phone screen costs 2.25x the drawing for little to see). refreshExpiredTiles: off, a local pack never goes stale.
const GL_OPTS = { pane: "basePane", updateInterval: 16, cancelPendingTileRequestsWhileZooming: false, maxTileCacheZoomLevels: 8, refreshExpiredTiles: false };
const glOptions = style => ({ ...GL_OPTS, style, pixelRatio: Math.min(window.devicePixelRatio || 1, 2) });

// CARTO's style with the label text cut down to the English name (else the local one), so no second line in Chinese, Thai and
// so on, and with the source's own credit taken out because the map adds its credit line itself (else it showed twice).
// Falls back to the style address if the style can't be fetched, which is then the style as CARTO makes it.
const romanStyle = async url => {
  try {
    const style = await (await fetch(url)).json();
    for (const l of style.layers) if (JSON.stringify(l.layout?.["text-field"] ?? "").includes('["get","name"]')) l.layout["text-field"] = ["coalesce", ["get", "name:en"], ["get", "name"]];
    for (const src of Object.values(style.sources)) delete src.attribution;
    return style;
  } catch { return url; }
};

// The credit the map providers require, folded into a small ⓘ in the corner so it does not cover the map: a tap slides it out or back.
function creditControl(html) {
  const control = L.control({ position: "bottomright" });
  control.onAdd = () => {
    const box = L.DomUtil.create("div", "mv-credit leaflet-control");
    box.innerHTML = `<div class="tx"><div><p>${html}</p></div></div><button type="button" aria-expanded="false" aria-label="Map credits" title="Map credits">`
      + '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="6"/><path d="M7 6.5v3.5M7 4v.01"/></svg></button>';
    const button = box.querySelector("button");
    L.DomEvent.disableClickPropagation(box);
    L.DomEvent.on(button, "click", () => button.setAttribute("aria-expanded", box.classList.toggle("open")));
    return box;
  };
  return control;
}

// Puts the chosen basemap on the map and returns a function that takes it off again.
// Tile providers require attribution per their terms; the vector
// outline uses bundled public-domain data (Natural Earth) so it needs none.
export function mountBasemap(map, key, mapColors, tileOptions = {}) {
  const cfg = BASEMAPS[key];
  let layer = null, attribution = null, cancelled = false, unstick = null;
  // maplibre-gl-leaflet ignores panning while its "zooming" flag is set, and only a zoomend clears it. A two-finger touch that
  // ends at the same zoom fires zoomstart but no zoomend, which froze the map drawing (blank tiles after a pan on an iPad).
  // So when any move ends with the flag still set, finish the zoom.
  // Also, crossing the date line moves Leaflet's map layer a whole world width in one step, but the drawing only follows on its next
  // throttled update (up to 32 ms later), which showed as a blank flash. So when the centre jumps across the line, follow at once.
  const follow = glLayer => {
    let lng = map.getCenter().lng;
    const fix = () => { if (glLayer._zooming) glLayer._zoomEnd(); };
    const wrap = () => { const now = map.getCenter().lng; if (Math.abs(now - lng) > 180) glLayer._update(); lng = now; };
    map.on("moveend", fix).on("move", wrap);
    unstick = () => map.off("moveend", fix).off("move", wrap);
  };
  const addAttribution = () => {
    attribution = creditControl(cfg.attribution).addTo(map);
  };
  if (cfg.type === "vector") {
    const land = unwrapAntimeridian(feature(landTopology, landTopology.objects.land));
    layer = L.geoJSON(land, {
      pane: "basePane",
      style: { fillColor: mapColors.landFill, fillOpacity: 1, color: mapColors.landStroke, weight: 0.6 },
    }).addTo(map);
  } else if (cfg.type === "own") {
    Promise.all([loadMaplibreGL(), loadMaplibre(), import("./ownMap")]).then(([maplibreGL, maplibre, own]) => {
      if (cancelled) return;
      layer = maplibreGL(glOptions(own.ownStyle(maplibre, cfg.light))).addTo(map);
      follow(layer);
      addAttribution();
    });
  } else if (cfg.type === "maplibre") {
    Promise.all([loadMaplibreGL(), romanStyle(cfg.styleUrl)]).then(([maplibreGL, style]) => {
      // Bail if the user switched away from this basemap (or closed the
      // map) while the chunk was still downloading.
      if (cancelled) return;
      layer = maplibreGL(glOptions(style)).addTo(map);
      follow(layer);
      addAttribution();
    });
  } else {
    const tiles = layer = new PaddedTileLayer(cfg.url, { pane: "basePane", subdomains: cfg.subdomains || "abc", maxZoom: cfg.maxZoom, ...tileOptions }).addTo(map);
    // While two fingers are down, keep the tiles on screen steady (scaled, then sharp when the fingers lift) instead of swapping
    // zoom levels under them, which flashed blank squares. Only for real touches: the follow camera zooms through the same Leaflet
    // path as a pinch and still needs its tiles to load as it goes.
    const hold = e => { tiles.options.updateWhenZooming = e.touches.length < 2; };
    const box = map.getContainer();
    L.DomEvent.on(box, "touchstart touchend touchcancel", hold);
    // Crossing the date line moves the map layer a world width at once; ask for that side's tiles now, not on the next throttled
    // update (200 ms later), which showed blank squares.
    let lng = map.getCenter().lng;
    const wrap = () => { const now = map.getCenter().lng; if (Math.abs(now - lng) > 180) tiles._update(); lng = now; };
    map.on("move", wrap);
    unstick = () => { L.DomEvent.off(box, "touchstart touchend touchcancel", hold); map.off("move", wrap); };
    addAttribution();
  }
  return () => {
    cancelled = true;
    unstick?.();
    if (attribution) map.removeControl(attribution);
    // The next basemap is added on top of this one (same pane, later in the page), so keep this one underneath for a moment and
    // drop it once the new one has had time to draw. Removing it at once left the map blank until the new tiles came in.
    const old = layer;
    if (old) setTimeout(() => { try { if (map.hasLayer(old)) map.removeLayer(old); } catch { /* the map itself was removed first */ } }, 1500);
  };
}

export function lerpColor(t, arr) {
  const r = Math.round(ROUTE_COLOR_DEP[0] + (arr[0] - ROUTE_COLOR_DEP[0]) * t);
  const g = Math.round(ROUTE_COLOR_DEP[1] + (arr[1] - ROUTE_COLOR_DEP[1]) * t);
  const b = Math.round(ROUTE_COLOR_DEP[2] + (arr[2] - ROUTE_COLOR_DEP[2]) * t);
  return `rgb(${r},${g},${b})`;
}
