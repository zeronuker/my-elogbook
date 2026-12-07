// Loads the POV map's tiles before the camera gets there, so they come from the browser's cache instead of popping in
// blank or blurry mid-flight. Both tile servers allow caching (CARTO 30 days, Mapterhorn 7 days).
import { fromUnit } from "./mapViewData.js";

const fetched = new Set();   // tile URLs already loaded this session

export const tileUrl = (tpl, t) => tpl.replace("{z}", t.z).replace("{x}", t.x).replace("{y}", t.y);

// The tile URLs the map needs to draw these poses that aren't loaded yet: its vector map, and its terrain at three zooms
// (the hill shading reads it at the view's zoom and one finer close to the camera, the 3D ground one zoom lower), and
// with withFlat the flat map's raster tiles too (shown only while the map curls in or out). The map is moved to each
// pose and straight back in the same task, so nothing is drawn there.
export function povTiles(gl, poses, view, withFlat = false) {
  const sources = Object.values(gl.getStyle().sources)
    .filter(s => s.tiles && (s.type === "vector" || s.type === "raster-dem" || (withFlat && s.type === "raster")));
  const back = { center: gl.getCenter(), zoom: gl.getZoom(), pitch: gl.getPitch(), bearing: gl.getBearing(), padding: gl.getPadding() };
  const urls = new Set();
  poses.forEach(p => {
    const [lat, lng] = fromUnit(p.u, p.v);
    gl.jumpTo({ center: [lng, lat], zoom: p.zoom, pitch: p.pitch, bearing: p.bearing, padding: { top: p.pad * view.h, bottom: 0, left: 0, right: 0 } });
    sources.forEach(s => {
      const size = s.tileSize || 512;
      const covers = s.type === "vector" ? [{ tileSize: size, roundZoom: false }]
        : s.type === "raster" ? [{ tileSize: size, roundZoom: true }]
        : [{ tileSize: size / 2, roundZoom: true }, { tileSize: size, roundZoom: true }, { tileSize: size * 2, roundZoom: false }];
      // the tile's URL from the source's list the way MapLibre picks it (and Leaflet its subdomain): (x + y) % length
      covers.forEach(o => gl.coveringTiles({ ...o, minzoom: s.minzoom || 0, maxzoom: s.maxzoom ?? 22 })
        .forEach(({ canonical: t }) => urls.add(tileUrl(s.tiles[(t.x + t.y) % s.tiles.length], t))));
    });
  });
  gl.jumpTo(back);
  return [...urls].filter(u => !fetched.has(u));
}

// Fetches the URLs, a few at a time, into the browser's cache. A stopped (aborted) or failed one is tried again later.
export function fetchTiles(urls, signal, max = 6) {
  let i = 0;
  const worker = async () => {
    while (i < urls.length && !signal.aborted) {
      const u = urls[i++];
      if (fetched.has(u)) continue;
      fetched.add(u);
      try { await (await fetch(u, { signal })).arrayBuffer(); } catch { fetched.delete(u); }
    }
  };
  return Promise.all(Array.from({ length: max }, worker));
}
