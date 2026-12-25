// Turns the film into an MP4 on this device. Nothing is uploaded.
import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeAudio, canEncodeVideo } from "mediabunny";
import { W, H, FPS } from "./lib.js";

const AUDIO = { numberOfChannels: 2, sampleRate: 48000, bitrate: 160e3 };
const rate = width => (width === 1080 ? 6e6 : 3.5e6);

// onProgress(0 to 1) returns false to stop early; then this returns null.
export async function makeVideo(film, music, onProgress) {
  let width = 0;
  for (const w of [1080, 720]) if (!width && await canEncodeVideo("avc", { width: w, height: w * H / W, bitrate: rate(w) })) width = w;
  if (!width) throw new Error("no H.264 encoder");
  const sounds = typeof AudioEncoder !== "undefined" && await canEncodeAudio("aac", AUDIO);
  const cv = document.createElement("canvas"), ctx = cv.getContext("2d", { alpha: false });
  cv.width = width; cv.height = width * H / W; ctx.scale(width / W, width / W);
  const out = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  const video = new CanvasSource(cv, { codec: "avc", bitrate: rate(width), keyFrameInterval: 2 });
  out.addVideoTrack(video, { frameRate: FPS });
  const audio = sounds ? new AudioBufferSource({ codec: "aac", bitrate: AUDIO.bitrate }) : null;
  if (audio) out.addAudioTrack(audio);
  await out.start();
  const count = Math.round(film.dur * FPS); let stopped = false;
  const frames = async () => {
    for (let i = 0; i < count; i++) {
      film.draw(ctx, i / FPS);
      await video.add(i / FPS, 1 / FPS);   // waits while the encoder is busy
      if (i % 10 === 9) { if (onProgress((i + 1) / count) === false) { stopped = true; return; } await new Promise(r => setTimeout(r)); }
    }
    video.close();
  };
  const sound = async () => { if (audio) { await audio.add(music); audio.close(); } };
  await Promise.all([frames(), sound()]);
  if (stopped) { await out.cancel(); return null; }
  await out.finalize();
  return new Blob([out.target.buffer], { type: "video/mp4" });
}
