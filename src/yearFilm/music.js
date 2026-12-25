// Original music, made by code: at 120 BPM (2 s a bar). Same notes and noise every time.
import { hash } from "./lib.js";
const RATE = 48000;
const hz = m => 440 * 2 ** ((m - 69) / 12);
const ROOT = 57, CHORDS = [[0, 3, 7, 10], [-4, 0, 3, 7], [3, 7, 10, 14], [-2, 2, 5, 9]], HOME = [0, 3, 7, 12];

// Each chapter starts on a new chord, and the number chapters get the drums.
function barsOf(chapters) {
  const out = [];
  chapters.forEach(({ start, end, look }, i) => {
    if (i === chapters.length - 1) out.push({ t0: start, len: end - start, ch: HOME, last: true });
    else for (let s = start; s < end; s += 2) out.push({ t0: s, len: Math.min(2, end - s), ch: CHORDS[out.length % 4], drums: look === "type" });
  });
  return out;
}

const RING = 2.6;   // seconds a piece rings on after its last note
let shared = null;
function sharedNoise() {
  if (shared) return shared;
  const n = RATE * 2.2, room = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: RATE }), noise = new AudioBuffer({ numberOfChannels: 1, length: RATE * 2, sampleRate: RATE });
  for (let c = 0; c < 2; c++) { const d = room.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (hash(i + c * 9e5) * 2 - 1) * (1 - i / n) ** 3; }   // a small room, from decaying noise
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = hash(i * 1.37) * 2 - 1;
  return (shared = { room, noise });
}

// One short piece of music. notes({ tone, hiss, kick }) plays into it from time 0.
function piece(len, notes) {
  const ac = new OfflineAudioContext(2, Math.ceil(RATE * (len + RING)), RATE), master = ac.createGain(), room = ac.createConvolver(), wet = ac.createGain(), { noise } = sharedNoise();
  master.gain.value = 0.62; master.connect(ac.destination);
  room.buffer = sharedNoise().room; wet.gain.value = 0.25; room.connect(wet); wet.connect(master);

  const tone = (type, f, t, dur, vol, { attack = 0.01, cut = 0, pan = 0, detune = 0, send = 0.4 } = {}) => {
    const o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(); let out = g;
    o.type = type; o.frequency.value = f; o.detune.value = detune; p.pan.value = pan;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    if (cut) { const fl = ac.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.setValueAtTime(cut * 0.4, t); fl.frequency.linearRampToValueAtTime(cut, t + dur * 0.4); g.connect(fl); out = fl; }
    out.connect(p); p.connect(master);
    if (send) { const s = ac.createGain(); s.gain.value = send; p.connect(s); s.connect(room); }
    o.start(t); o.stop(t + dur + 0.05);
  };
  const hiss = (t, dur, vol, type, f0, f1 = f0, rise = false) => {
    const n = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    n.buffer = noise; n.loop = true; fl.type = type; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    if (rise) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.95); g.gain.linearRampToValueAtTime(0, t + dur); }
    else { g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
    n.connect(fl); fl.connect(g); g.connect(master); n.start(t); n.stop(t + dur);
  };
  const kick = (t, vol = 0.9) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.35);
  };

  notes({ tone, hiss, kick });
  return ac.startRendering();
}

const bar = ({ len, ch, last, drums }, first) => ({ tone, hiss, kick }) => {
  ch.forEach((n, i) => { for (const d of [-7, 7]) tone("sawtooth", hz(ROOT + n), 0, last ? len : len + 0.2, 0.075, { attack: first ? 0.02 : 0.08, cut: 1500, pan: (i - 1.5) / 2.5, detune: d, send: 0.6 }); });
  tone("sine", hz(ROOT + ch[0] - 24), 0, len - 0.05, 0.42, { send: 0 });
  if (!last) for (let e = 1; e < len * 4; e += 2) tone("sawtooth", hz(ROOT + ch[0] - 12), e * 0.25, 0.2, 0.16, { cut: 700, send: 0 });
  for (let k = 0; k < (last ? 2 : Math.round(len * 4)); k++) tone("triangle", hz(ROOT + 12 + ch[[0, 2, 1, 3, 2, 3, 1, 2][k % 8]]), k * 0.25, 0.6, 0.13, { cut: 4200, pan: k % 2 ? 0.45 : -0.45, send: 0.7 });   // walks up and down the chord
  for (const b of last ? [0] : [0, 1]) if (b < len) kick(b, 0.6);
  if (last) hiss(0, 1.6, 0.22, "lowpass", 6000, 300);
  if (!drums) return;
  for (const b of [0.5, 1.5]) if (b < len) hiss(b, 0.14, 0.16, "bandpass", 2100);
  for (let e = 0; e < len * 4; e++) hiss(e * 0.25, 0.05, e % 2 ? 0.1 : 0.05, "highpass", 7500);
};

// Each different bar is made once and laid down wherever it repeats: about 20 times quicker than playing the whole film's notes at once.
export async function makeMusic({ chapters, dur }) {
  const pieces = new Map(), track = [0, 1].map(() => new Float32Array(Math.round(RATE * dur)));
  const lay = async (key, t, len, notes) => {
    if (!pieces.has(key)) pieces.set(key, piece(len, notes));
    const buf = await pieces.get(key), at = Math.round(t * RATE);
    track.forEach((out, c) => { const d = buf.getChannelData(c), n = Math.min(d.length, out.length - at); for (let i = 0; i < n; i++) out[at + i] += d[i]; });
  };
  await Promise.all([
    ...barsOf(chapters).map((b, i) => lay(JSON.stringify([b.len, b.ch, b.last, b.drums, i === 0]), b.t0, b.len, bar(b, i === 0))),
    ...chapters.slice(1, -1).map(c => lay("breath", c.start - 0.4, 0.8, ({ hiss }) => hiss(0, 0.8, 0.07, "bandpass", 500, 2600, true))),   // as the camera moves
    lay("rise", chapters.at(-1).start - 1, 1, ({ hiss }) => hiss(0, 1, 0.2, "bandpass", 400, 6000, true)),   // into the last scene
  ]);
  const ac = new OfflineAudioContext(2, track[0].length, RATE), src = ac.createBufferSource(), comp = ac.createDynamicsCompressor(), dry = ac.createBuffer(2, track[0].length, RATE);
  track.forEach((d, c) => dry.copyToChannel(d, c)); src.buffer = dry; comp.threshold.value = -14; comp.ratio.value = 4; src.connect(comp); comp.connect(ac.destination); src.start();
  const buf = await ac.startRendering(), ch = [0, 1].map(c => buf.getChannelData(c)); let peak = 0;   // always equally loud, never clipped
  for (const d of ch) for (const x of d) peak = Math.max(peak, Math.abs(x));
  for (const d of ch) for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] / peak * 2) * 0.88;
  return buf;
}
