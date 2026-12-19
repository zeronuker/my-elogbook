// Writes manifest.json for the offline map packs: each pack's file, version, size and one SHA-256 per download piece,
// plus the fonts and icons the map needs. Upload the result next to the packs (see the printed rclone line).
// Run: node scripts/build-map-manifest.mjs <folder with the .pmtiles files> [rclone remote:bucket]
import { createReadStream, writeFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { CHUNK, validateManifest } from "../src/offlinePacksCore.js";

const [dir, remote = "r2:elogbook-tiles"] = process.argv.slice(2);
if (!dir) { console.error("usage: node scripts/build-map-manifest.mjs <folder> [remote:bucket]"); process.exit(1); }

const PACKS = {   // id -> file name in the folder; the version is the date in the file name
  map: "world-z8-20261218.pmtiles",
  terrain: "terrain-z7-20260911.pmtiles",
};

async function hashPieces(path) {
  const hashes = [];
  let buf = Buffer.alloc(0);
  for await (const part of createReadStream(path, { highWaterMark: 1 << 20 })) {
    buf = Buffer.concat([buf, part]);
    while (buf.length >= CHUNK) { hashes.push(createHash("sha256").update(buf.subarray(0, CHUNK)).digest("hex")); buf = buf.subarray(CHUNK); }
  }
  if (buf.length) hashes.push(createHash("sha256").update(buf).digest("hex"));
  return hashes;
}

// Only what the map draws offline: glyph pieces and sprite files. The licence text stays online.
const assets = JSON.parse(execFileSync("rclone", ["lsjson", "-R", "--files-only", `${remote}/assets`], { maxBuffer: 1 << 26 }).toString())
  .filter(f => /\.(pbf|json|png)$/.test(f.Path))
  .map(f => ({ path: "assets/" + f.Path, size: f.Size }));

const manifest = { schema: 1, base: "https://tiles.claudeborne.my", packs: {} };
for (const [id, file] of Object.entries(PACKS)) {
  const path = join(dir, file);
  const size = statSync(path).size;
  console.log(`hashing ${file} ...`);
  manifest.packs[id] = { file, version: file.match(/-(\d{8})\./)[1], size, hashes: await hashPieces(path) };
}
manifest.packs.map.assets = assets;

const problem = validateManifest(manifest);
if (problem) { console.error("manifest invalid: " + problem); process.exit(1); }
const out = join(dir, "manifest.json");
writeFileSync(out, JSON.stringify(manifest));
console.log(`wrote ${out}: ${Object.keys(manifest.packs).length} packs, ${assets.length} assets`);
console.log(`upload: rclone copyto "${out}" ${remote}/manifest.json --header-upload "Cache-Control: public, max-age=300" --header-upload "Content-Type: application/json"`);
