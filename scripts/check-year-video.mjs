// The kept Year in Review videos: found while fresh and unchanged, gone after 30 days, one video made at a time.
import assert from "node:assert/strict";
import { KEEP_MS, breathe, dropVideos, loadVideo, makeOnce, printOf, pruneVideos, saveVideo, setPlaying } from "../src/yearFilm/store.js";

const kept = new Map(), key = r => String(r.url ?? r);
const cache = { match: async u => kept.get(key(u))?.clone(), put: async (u, res) => { kept.set(key(u), res); }, keys: async () => [...kept.keys()], delete: async u => kept.delete(key(u)) };
globalThis.caches = { open: async () => cache, delete: async () => { kept.clear(); } };

const print = printOf([{ year: 2025, sectors: 3 }, "mono"]), file = new File(["film"], "x.mp4");
assert.notEqual(print, printOf([{ year: 2025, sectors: 4 }, "mono"]));
await saveVideo("pilot", 2025, print, file, 1000);
assert.equal(await (await loadVideo("pilot", 2025, print, 1000 + KEEP_MS)).text(), "film");
assert.equal(await loadVideo("pilot", 2025, "changed", 1000), null);
assert.equal(await loadVideo("other", 2025, print, 1000), null);
assert.equal(await loadVideo("pilot", 2025, print, 1001 + KEEP_MS), null);
await pruneVideos(1000 + KEEP_MS); assert.equal(kept.size, 1);
await pruneVideos(1001 + KEEP_MS); assert.equal(kept.size, 0);
await saveVideo("pilot", 2025, print, file); await dropVideos(); assert.equal(kept.size, 0);

let firstAlive;
const first = makeOnce("a", async alive => { firstAlive = alive; return "one"; });
assert.equal(makeOnce("a", () => assert.fail("made twice")), first);
assert.equal(firstAlive(), true);
makeOnce("b", async () => "two");
assert.equal(firstAlive(), false);
await assert.rejects(makeOnce("c", async () => { throw new Error("no"); }));
assert.equal(await makeOnce("c", async () => "again"), "again");
assert.equal(await makeOnce("c", async () => "not held"), "not held");   // a finished job is let go

await breathe();
globalThis.requestAnimationFrame = () => {};   // a hidden tab: no screen frame ever comes
setPlaying(true);
const waiting = breathe();
setPlaying(false);
await waiting;
console.log("year video: ok");
