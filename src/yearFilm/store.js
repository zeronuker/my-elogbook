// The Year in Review videos kept on this device for 30 days, and the one being made. Nothing is uploaded.
// Small on purpose: the app imports it at start-up, so nothing heavy belongs here.
const CACHE = "year-video";
export const KEEP_MS = 30 * 24 * 3600e3;
const VERSION = 3;   // raise when the film's looks, music or video quality change, so saved videos are made again

const urlOf = (uid, year) => `/year-video/${encodeURIComponent(uid)}/${year}`;
const old = (res, now) => now - Number(res.headers.get("x-made")) > KEEP_MS;

// A short mark of everything the film shows: when it differs, the saved video is out of date.
export function printOf(data) {
  const s = JSON.stringify([VERSION, data]);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

export async function loadVideo(uid, year, print, now = Date.now()) {
  const res = await (await caches.open(CACHE)).match(urlOf(uid, year));
  if (!res || res.headers.get("x-print") !== print || old(res, now)) return null;
  return new File([await res.blob()], `year-in-review-${year}.mp4`, { type: "video/mp4" });
}

export async function saveVideo(uid, year, print, file, now = Date.now()) {
  await (await caches.open(CACHE)).put(urlOf(uid, year), new Response(file, { headers: { "Content-Type": "video/mp4", "x-print": print, "x-made": String(now) } }));
}

export async function pruneVideos(now = Date.now()) {
  const cache = await caches.open(CACHE);
  for (const req of await cache.keys()) if (old(await cache.match(req), now)) await cache.delete(req);
}

// ── the video being made ──
let job = null, playing = false, wake = null;

// One video at a time. It is kept when the film closes; asking for another one stops it.
// make(alive) resolves to the file, or to null once alive() says to stop.
export function makeOnce(key, make) {
  if (job?.key === key) return job.done;
  const mine = job = { key };
  mine.done = make(() => job === mine).finally(() => { if (job === mine) job = null; });   // done: don't hold the video in memory
  return mine.done;
}

// a task, not a timer: a hidden tab slows timers to a crawl
const soon = done => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); done(); }; c.port2.postMessage(0); };
export const setPlaying = on => { playing = on; if (!on) wake?.(); };
// Between two video frames: while a film plays, one frame for each screen frame, so the film stays smooth. A film that
// stops playing (the tab is left, say) releases the wait, as no screen frame may come.
export const breathe = () => new Promise(done => {
  if (!playing) { soon(done); return; }
  const next = () => soon(done);
  wake = next;
  requestAnimationFrame(next);
});

// the account was deleted: nothing of it stays
export async function dropVideos() {
  job = null;
  await caches.delete(CACHE);
}
