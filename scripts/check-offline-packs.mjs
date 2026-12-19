// Checks the offline map packs' pure logic: piece sizes, resume point, free-space test, pack state, manifest validation.
// Run: npm run check:packs
import assert from "node:assert/strict";
import { CHUNK, SPACE_MARGIN, chunkCount, chunkRange, resumeFrom, enoughSpace, formatBytes, packStatus, packUsable, validateManifest } from "../src/offlinePacksCore.js";

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log("ok  ", name); };

check("pieces cover the file exactly, the last one is short", () => {
  const size = 2.5 * CHUNK;
  assert.equal(chunkCount(size), 3);
  assert.deepEqual(chunkRange(0, size), [0, CHUNK - 1]);
  assert.deepEqual(chunkRange(2, size), [2 * CHUNK, size - 1]);
  assert.equal(chunkCount(CHUNK), 1);
  assert.deepEqual(chunkRange(0, CHUNK), [0, CHUNK - 1]);
  assert.equal(chunkCount(566107229), 68);
});

check("resume skips whole pieces only, never past the end", () => {
  assert.equal(resumeFrom(0, 3 * CHUNK), 0);
  assert.equal(resumeFrom(CHUNK - 1, 3 * CHUNK), 0);
  assert.equal(resumeFrom(CHUNK + 5, 3 * CHUNK), 1);
  assert.equal(resumeFrom(99 * CHUNK, 3 * CHUNK), 3);
});

check("free space: pack plus margin must fit, what is already on disk counts", () => {
  const GB = 1e9;
  assert.equal(enoughSpace({ quota: 10 * GB, usage: 1 * GB }, 1 * GB), true);
  assert.equal(enoughSpace({ quota: 2 * GB, usage: 1.5 * GB }, 1 * GB), false);
  assert.equal(enoughSpace({ quota: 2 * GB, usage: 1 * GB }, 1 * GB - SPACE_MARGIN), true);
  assert.equal(enoughSpace({ quota: 2 * GB, usage: 1 * GB }, 1 * GB), false);
  assert.equal(enoughSpace({ quota: 2 * GB, usage: 1.5 * GB }, 1 * GB), false);
  assert.equal(enoughSpace({ quota: 2 * GB, usage: 1.5 * GB }, 1 * GB, 0.95 * GB), true);
  assert.equal(enoughSpace({ quota: 0, usage: 0 }, 5 * GB), true);
});

check("sizes read in plain units", () => {
  assert.equal(formatBytes(566107229), "566 MB");
  assert.equal(formatBytes(948183047), "948 MB");
  assert.equal(formatBytes(1.5e9), "1.5 GB");
  assert.equal(formatBytes(2e9), "2 GB");
  assert.equal(formatBytes(0), "1 KB");
});

check("pack state: none, partial, ready, update, damaged", () => {
  const size = 3 * CHUNK;
  const offer = { version: "2" };
  assert.equal(packStatus(null, offer, 0), "none");
  assert.equal(packStatus({ version: "1", size, done: 1, complete: false }, offer, CHUNK + 7), "partial");
  assert.equal(packStatus({ version: "1", size, done: 2, complete: false }, offer, CHUNK), "none");
  assert.equal(packStatus({ version: "2", size, done: 3, complete: true }, offer, size), "ready");
  assert.equal(packStatus({ version: "2", size, done: 3, complete: true }, null, size), "ready");
  assert.equal(packStatus({ version: "1", size, done: 3, complete: true }, offer, size), "update");
  assert.equal(packStatus({ version: "1", size, done: 3, complete: true }, offer, size - 1), "damaged");
  assert.equal(packStatus({ version: "1", size, done: 3, complete: true }, offer, 0), "damaged");
});

check("the map reads a pack only while it is whole (an old version still counts)", () => {
  assert.deepEqual(["none", "partial", "downloading", "verifying", "ready", "update", "damaged"].filter(packUsable), ["ready", "update"]);
});

check("manifest: a good one passes, each kind of mistake is caught", () => {
  const h = "a".repeat(64);
  const good = () => ({ schema: 1, base: "https://x", packs: { map: { file: "m.pmtiles", version: "1", size: 2 * CHUNK + 1, hashes: [h, h, h], assets: [{ path: "assets/a.pbf", size: 1 }] } } });
  assert.equal(validateManifest(good()), null);
  assert.match(validateManifest(null), /format/);
  assert.match(validateManifest({ ...good(), schema: 2 }), /format/);
  let m = good(); m.packs.map.hashes.pop();
  assert.match(validateManifest(m), /number of piece hashes/);
  m = good(); m.packs.map.hashes[1] = "xyz";
  assert.match(validateManifest(m), /bad piece hash/);
  m = good(); m.packs.map.size = 0;
  assert.match(validateManifest(m), /missing/);
  m = good(); m.packs.map.assets[0].path = "../x";
  assert.match(validateManifest(m), /asset path/);
});

console.log(`\n${passed} checks passed`);
