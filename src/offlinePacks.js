// Offline map packs: a user downloads the world map (and optionally the terrain) once; the app then reads it from the
// device. This file is what the rest of the app and the Settings screen use. The downloading itself runs in
// offlinePacksWorker.js; the pure rules (pieces, resume point, free space, state names) are in offlinePacksCore.js.
//
// On the device, in the browser's private storage (OPFS) under "elb-packs/":  <id>.pmtiles  the pack,  <id>.json  how far it got.
// Fonts and icons for the map go into the Cache Storage "elb-map-assets", which the service worker serves.
import { CHUNK, packStatus, enoughSpace, formatBytes, validateManifest, packUsable } from "./offlinePacksCore";

export const PACK_IDS = ["map", "terrain"];
const DIR = "elb-packs";
const ASSET_CACHE = "elb-map-assets";
const MANIFEST_URL = "https://tiles.claudeborne.my/manifest.json";
const HAD_KEY = "elb_map_pack";   // set once the map pack is installed: iOS clearing storage removes the pack and its notes, this is how we know it was there

// status: none | partial | downloading | verifying | ready | update | damaged
const blank = () => ({ status: "none", version: null, offered: null, size: 0, bytes: 0, total: 0, error: null });
let state = { map: blank(), terrain: blank() };
let manifest = null, worker = null, busy = null;
const subs = new Set();

export const wasInstalled = () => localStorage.getItem(HAD_KEY) === "1";
export const getState = () => state;   // a new object after every change, so it works with useSyncExternalStore
export const subscribe = fn => (subs.add(fn), () => subs.delete(fn));
function set(id, patch) { state = { ...state, [id]: { ...state[id], ...patch } }; subs.forEach(f => f()); }

export const supported = () => typeof navigator !== "undefined" && !!navigator.storage?.getDirectory && typeof Worker !== "undefined" && !!window.caches;

const dirHandle = async create => (await navigator.storage.getDirectory()).getDirectoryHandle(DIR, { create });
async function readMeta(id) {
  try { return JSON.parse(await (await (await (await dirHandle(false)).getFileHandle(id + ".json")).getFile()).text()); } catch { return null; }
}
async function fileSize(id) {
  try { return (await (await (await dirHandle(false)).getFileHandle(id + ".pmtiles")).getFile()).size; } catch { return 0; }
}

async function loadManifest() {
  try {
    const r = await fetch(MANIFEST_URL, { cache: "no-cache" });
    const m = await r.json();
    const problem = validateManifest(m);
    if (problem) throw new Error(problem);
    return m;
  } catch { return null; }   // offline, or the server is down: installed packs keep working, no update is offered
}

// Reads the device and the server and updates the state. Call it when Settings opens and at app start.
export async function refresh() {
  if (!supported()) return;
  files.clear();
  manifest = (navigator.onLine && (await loadManifest())) || manifest;   // offline: skip the server, use what is on the device
  for (const id of PACK_IDS) {
    if (busy === id) continue;
    const offer = manifest?.packs[id] || null, meta = await readMeta(id);
    const bytes = meta ? Math.min(meta.done * CHUNK, meta.size) : 0;
    const status = packStatus(meta, offer, meta ? await fileSize(id) : 0);
    if (id === "map" && packUsable(status)) localStorage.setItem(HAD_KEY, "1");
    set(id, { ...blank(), error: state[id].error, status, version: meta?.version || null, offered: offer?.version || null, size: offer?.size || meta?.size || 0, bytes, total: offer ? offer.size + (offer.assets || []).reduce((s, a) => s + a.size, 0) : meta?.size || 0 });
  }
}

// Runs one worker job. Progress arrives as messages; the promise ends with the worker's result.
function run(id, msg) {
  if (busy) return Promise.reject(new Error("Another download is running."));
  busy = id;
  worker = new Worker(new URL("./offlinePacksWorker.js", import.meta.url), { type: "module" });
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      if (data.type === "progress") set(id, { bytes: data.bytes, total: data.total });
      else if (data.type === "done") resolve(data.result);
      else if (data.type === "error") reject(new Error(data.message));
    };
    worker.onerror = e => reject(new Error(e.message || "the download worker stopped"));
    worker.postMessage({ ...msg, id, base: manifest.base });
  }).finally(() => { worker.terminate(); worker = null; busy = null; });
}

export async function install(id) {
  if (busy) return;
  try {
    manifest = (await loadManifest()) || manifest;
    const pack = manifest?.packs[id];
    if (!pack) throw new Error("Can't reach the map server. Connect to the internet and try again.");
    const meta = await readMeta(id), have = meta && !meta.complete ? meta.done * CHUNK : 0;
    const need = pack.size + (pack.assets || []).reduce((s, a) => s + a.size, 0);
    if (!enoughSpace(await navigator.storage.estimate(), need, have)) throw new Error(`Not enough space. You need ${formatBytes(need)} free.`);
    await navigator.storage.persist?.();   // asks the browser not to clear the pack when the device runs low on space
    set(id, { status: "downloading", error: null, total: need });
    const result = await run(id, { cmd: "install", pack, meta });
    set(id, { status: result === "complete" ? "ready" : "partial" });
  } catch (e) {
    set(id, { error: e.message === "paused" ? null : e.message });
  }
  await refresh();
}

export function cancel() { worker?.postMessage({ cmd: "cancel" }); }

// Checks every piece of an installed pack. A damaged one is marked so that Install repairs it.
export async function verify(id) {
  if (busy || !manifest?.packs[id]) return;
  set(id, { status: "verifying", error: null, bytes: 0 });
  try {
    const result = await run(id, { cmd: "verify", pack: manifest.packs[id], meta: await readMeta(id) });
    if (result !== "ok" && result !== "paused") set(id, { error: "This download is damaged. Tap Continue to fix it." });
  } catch (e) { set(id, { error: e.message }); }
  await refresh();
}

export async function remove(id) {
  if (busy === id) { cancel(); while (busy) await new Promise(r => setTimeout(r, 50)); }
  set(id, { error: null });
  const dir = await dirHandle(true);
  for (const name of [id + ".pmtiles", id + ".json"]) { try { await dir.removeEntry(name); } catch { /* not there */ } }
  if (id === "map") { await caches.delete(ASSET_CACHE); localStorage.removeItem(HAD_KEY); }
  await refresh();
}

// The installed pack as a pmtiles Source, for `new PMTiles(packSource("map"))`. It reads straight from the stored file.
// The File is kept between reads: opening it takes five storage calls, and a view asks for dozens of tiles at once (on an
// iPad that made the offline map crawl). It is dropped when the pack changes, or when a read fails because the file did.
const files = new Map();
const openFile = id => { if (!files.has(id)) files.set(id, dirHandle(false).then(d => d.getFileHandle(id + ".pmtiles")).then(h => h.getFile())); return files.get(id); };
export const packSource = id => ({
  getKey: () => "elb-pack:" + id,
  async getBytes(offset, length) {
    for (let again = true; ; again = false) {
      try { return { data: await (await openFile(id)).slice(offset, offset + length).arrayBuffer() }; }
      catch (e) { files.delete(id); if (!again) throw e; }
    }
  },
});
