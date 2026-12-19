// Runs the offline-pack jobs off the main thread: download a pack in checked pieces, verify one, and fetch the map's
// fonts and icons. Files go into the browser's private file storage (OPFS) through sync access handles, the one file API
// every Safari with OPFS supports. offlinePacks.js starts this worker and talks to it; see that file for the big picture.
import { CHUNK, chunkCount, chunkRange, resumeFrom } from "./offlinePacksCore.js";

const DIR = "elb-packs";
const ASSET_CACHE = "elb-map-assets";   // the service worker serves fonts and icons from here (see vite.config.js)
const ASSET_PARALLEL = 6;
const RETRIES = 3;

let cancelled = false, abort = null;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const sha256 = async buf => hex(await crypto.subtle.digest("SHA-256", buf));

async function handle(name, create) {
  const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(DIR, { create: true });
  return (await dir.getFileHandle(name, { create })).createSyncAccessHandle();
}

async function saveMeta(id, meta) {
  const h = await handle(id + ".json", true);
  try { const b = new TextEncoder().encode(JSON.stringify(meta)); h.truncate(0); h.write(b, { at: 0 }); h.flush(); } finally { h.close(); }
}

// One piece of the pack. A wrong length or a wrong hash is fetched again, like a dropped connection is.
async function piece(url, [a, b], want) {
  for (let t = 0; ; t++) {
    try {
      abort = new AbortController();
      const r = await fetch(url, { headers: { Range: `bytes=${a}-${b}` }, signal: abort.signal });
      if (r.status !== 206) throw new Error("the server answered " + r.status);
      const buf = await r.arrayBuffer();
      if (buf.byteLength !== b - a + 1) throw new Error("a piece arrived short");
      if (await sha256(buf) !== want) throw new Error("a piece did not match its checksum");
      return buf;
    } catch (e) {
      if (cancelled || t >= RETRIES) throw e;
      await sleep(1000 * 2 ** t);
    }
  }
}

// Fonts and icons, kept in the cache the service worker reads. Files already there are skipped, so a retry is cheap.
async function fetchAssets(base, assets, report) {
  const cache = await caches.open(ASSET_CACHE);
  let next = 0, doneBytes = 0;
  const lane = async () => {
    while (next < assets.length && !cancelled) {
      const a = assets[next++], url = `${base}/${encodeURI(a.path)}`;
      if (!(await cache.match(url))) {
        abort = new AbortController();
        const r = await fetch(url, { signal: abort.signal });
        if (!r.ok) throw new Error(`${a.path}: the server answered ${r.status}`);
        await cache.put(url, r);
      }
      doneBytes += a.size;
      report(doneBytes);
    }
  };
  await Promise.all(Array.from({ length: ASSET_PARALLEL }, lane));
}

// msg: { id, pack, base, meta }   meta is what the device already holds for this pack, or null
async function install({ id, pack, base, meta }) {
  const { size, version, hashes, file } = pack, assets = pack.assets || [];
  const total = size + assets.reduce((s, a) => s + a.size, 0), n = chunkCount(size);
  const h = await handle(id + ".pmtiles", true);
  try {
    // shortcut: an update rewrites the pack in place, so the old map is unusable until it finishes; keep both files if that bites.
    let start = meta && meta.version === version ? Math.min(meta.done, resumeFrom(h.getSize(), size)) : 0;
    h.truncate(start * CHUNK);   // drops a half-written piece
    const state = { version, size, done: start, complete: false };
    await saveMeta(id, state);
    postMessage({ type: "progress", id, bytes: Math.min(start * CHUNK, size), total });
    for (let i = start; i < n && !cancelled; i++) {
      const buf = await piece(`${base}/${file}`, chunkRange(i, size), hashes[i]);
      h.write(new Uint8Array(buf), { at: i * CHUNK });
      h.flush();
      state.done = i + 1;
      await saveMeta(id, state);
      postMessage({ type: "progress", id, bytes: Math.min(state.done * CHUNK, size), total });
    }
    if (cancelled) return "paused";
    if (h.getSize() !== size) throw new Error("the file on the device has the wrong size");
    if (assets.length) await fetchAssets(base, assets, b => postMessage({ type: "progress", id, bytes: size + b, total }));
    if (cancelled) return "paused";
    state.complete = true;
    await saveMeta(id, state);
    return "complete";
  } finally { h.close(); }
}

// Reads the whole file back and checks every piece. The first bad piece becomes the resume point, so installing again repairs it.
async function verify({ id, pack, base, meta }) {
  const size = pack.size, n = chunkCount(size), assets = pack.assets || [];
  let h;
  try { h = await handle(id + ".pmtiles", false); } catch { return "missing"; }
  let bad = -1;
  try {
    if (h.getSize() !== size) bad = Math.min(meta.done, resumeFrom(h.getSize(), size));
    const buf = new Uint8Array(CHUNK);
    for (let i = 0; bad < 0 && i < n && !cancelled; i++) {
      const [a, b] = chunkRange(i, size), view = buf.subarray(0, b - a + 1);
      h.read(view, { at: a });
      if (await sha256(view) !== pack.hashes[i]) bad = i;
      postMessage({ type: "progress", id, bytes: b + 1, total: size });
    }
  } finally { h.close(); }
  if (cancelled) return "paused";
  let lost = 0;
  if (bad < 0 && assets.length) {
    const cache = await caches.open(ASSET_CACHE);
    for (const a of assets) if (!(await cache.match(`${base}/${encodeURI(a.path)}`))) lost++;
  }
  if (bad >= 0 || lost) { await saveMeta(id, { ...meta, done: bad >= 0 ? bad : meta.done, complete: false }); return bad >= 0 ? "bad" : "assets"; }
  return "ok";
}

onmessage = async ({ data }) => {
  if (data.cmd === "cancel") { cancelled = true; abort && abort.abort(); return; }
  cancelled = false;
  try { postMessage({ type: "done", id: data.id, result: await { install, verify }[data.cmd](data) }); }
  catch (e) { postMessage({ type: "error", id: data.id, message: cancelled ? "paused" : e.name === "QuotaExceededError" ? "the device is out of space" : e.message }); }
};
