// Worker for storage-test.html. Sync access handles are the file API every Safari version with OPFS supports.
const NAME = "storage-test.bin", CHUNK = 8 * 1024 * 1024, TOTAL = 500 * 1024 * 1024;

// Every byte depends on its position, so a file that was cut short or cleared cannot pass the check.
const fill = (buf, offset) => { for (let i = 0; i < buf.length; i++) buf[i] = Math.imul(offset + i, 2654435761) >>> 24; };

async function open(create) {
  const root = await navigator.storage.getDirectory();
  return (await root.getFileHandle(NAME, { create })).createSyncAccessHandle();
}

async function write() {
  const h = await open(true);
  try {
    h.truncate(0);
    const buf = new Uint8Array(CHUNK);
    for (let off = 0; off < TOTAL; off += CHUNK) {
      fill(buf, off);
      h.write(buf.subarray(0, Math.min(CHUNK, TOTAL - off)), { at: off });
      postMessage({ progress: Math.min(1, (off + CHUNK) / TOTAL) });
    }
    h.flush();
  } finally { h.close(); }
  return "Wrote 500 MB. Now tap 4 to check it.";
}

async function check() {
  let h;
  try { h = await open(false); } catch { return "FILE IS GONE."; }
  try {
    const size = h.getSize();
    if (size !== TOTAL) return "FILE IS WRONG SIZE: " + (size / 1048576).toFixed(0) + " MB (expected 500 MB)";
    const got = new Uint8Array(CHUNK), want = new Uint8Array(CHUNK);
    for (let off = 0; off < TOTAL; off += CHUNK) {
      const n = Math.min(CHUNK, TOTAL - off);
      h.read(got.subarray(0, n), { at: off });
      fill(want, off);
      for (let i = 0; i < n; i++) if (got[i] !== want[i]) return "FILE IS DAMAGED at byte " + (off + i);
      postMessage({ progress: Math.min(1, (off + CHUNK) / TOTAL) });
    }
    return "FILE OK: all 500 MB intact.";
  } finally { h.close(); }
}

async function del() {
  try { await (await navigator.storage.getDirectory()).removeEntry(NAME); } catch {}
  return "Deleted.";
}

onmessage = async ({ data }) => {
  try { postMessage({ done: await { write, check, del }[data]() }); }
  catch (e) { postMessage({ done: "Error: " + e.name + " " + e.message }); }
};
