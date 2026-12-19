// The pure parts of the offline map packs: how a file is cut into pieces, where a download resumes, what state a pack is in.
// Nothing here touches the browser, so scripts/check-offline-packs.mjs and scripts/build-map-manifest.mjs can use it too.

export const CHUNK = 8 * 1024 * 1024;             // each download piece (one Range request, one SHA-256)
export const SPACE_MARGIN = 200 * 1024 * 1024;    // free space to keep spare on top of the pack itself

export const chunkCount = size => Math.ceil(size / CHUNK);
// [first byte, last byte] of piece i, both included, as an HTTP Range header wants them
export const chunkRange = (i, size) => [i * CHUNK, Math.min((i + 1) * CHUNK, size) - 1];

// Pieces already on disk and checked. A half-written piece does not count: it is fetched again.
export const resumeFrom = (bytesOnDisk, size) => Math.min(Math.floor(bytesOnDisk / CHUNK), chunkCount(size));

// Can the device hold this pack? `have` is what is already on disk for it (a half-finished download).
export function enoughSpace({ quota, usage }, size, have = 0) {
  if (!quota) return true;   // the browser would not say; try anyway and let a full disk fail the download
  return quota - usage >= size - have + SPACE_MARGIN;
}

export function formatBytes(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(2).replace(/\.?0+$/, "") + " GB";
  if (n >= 1e6) return Math.round(n / 1e6) + " MB";
  return Math.max(1, Math.round(n / 1e3)) + " KB";
}

// What the Settings screen shows for one pack.
//   meta     what is on the device: { version, size, done, complete } or null
//   pack     what the server offers now (manifest entry), or null while offline
//   fileSize bytes the pack file really has on disk, or 0 when it is missing
export function packStatus(meta, pack, fileSize) {
  if (!meta) return "none";
  if (meta.complete) {
    if (fileSize !== meta.size) return "damaged";
    return pack && pack.version !== meta.version ? "update" : "ready";
  }
  return fileSize < meta.done * CHUNK ? "none" : "partial";   // a partial file shorter than it should be cannot resume
}

// Can the map read this pack? An old version still works until its update starts.
export const packUsable = status => status === "ready" || status === "update";

// A manifest that does not add up (missing piece hashes, odd sizes) must never reach the downloader.
export function validateManifest(m) {
  if (!m || m.schema !== 1 || !m.base || !m.packs) return "manifest is not in the expected format";
  for (const [id, p] of Object.entries(m.packs)) {
    if (!p.file || !p.version || !(p.size > 0)) return `pack ${id} is missing file, version or size`;
    if (!Array.isArray(p.hashes) || p.hashes.length !== chunkCount(p.size)) return `pack ${id} has the wrong number of piece hashes`;
    if (p.hashes.some(h => !/^[0-9a-f]{64}$/.test(h))) return `pack ${id} has a bad piece hash`;
    if (p.assets && p.assets.some(a => !a.path || a.path.includes(".."))) return `pack ${id} has a bad asset path`;
  }
  return null;
}
