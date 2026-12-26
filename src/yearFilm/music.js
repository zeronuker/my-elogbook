// The ClaudeBorne theme, made by code: piano house and synthwave at 120 BPM, in A minor so the signature fits.
// Same notes and noise every time. Each different sound is made once and laid down wherever it repeats:
// scheduling every note in one Web Audio graph took minutes.
import { hash } from "./lib.js";

export const BPM = 120;
const RATE = 48000, hz = m => 440 * 2 ** ((m - 69) / 12);
const SIGNATURE = [76, 81, 83, 88];   // the sound signature (E A B E): at the start, at every change and with the logo
const Am = [57, 60, 64], F = [57, 60, 65], C = [60, 64, 67], G = [59, 62, 67];
const CHORDS = [Am, F, C, G], ROOT = new Map([[Am, 33], [F, 29], [C, 36], [G, 31]]);
// the hook opens on the signature and falls back home: [step over two bars (0-31), note, length in steps]
const HOOK = [[0, 76, 3], [3, 81, 3], [6, 83, 2], [8, 88, 6], [14, 86, 2], [16, 84, 3], [19, 83, 3], [22, 81, 4], [26, 79, 2], [28, 76, 4]];
const DROP = 8;

const roomNoise = (i, c, n) => (hash(i + c * 9e5) * 2 - 1) * (1 - i / n) ** 3;

// A gain that rises to vol and dies away over dur.
function env(ac, vol, dur, attack = 0.004) { const g = ac.createGain(); g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(vol, attack); g.gain.exponentialRampToValueAtTime(0.0001, dur); return g; }

// film.music, in beats: beats (the whole length), changes (chapter starts), back (the second drop), reveal (the logo).
export async function makeMusic({ music: { beats, changes, back, reveal } }) {
  const B = 60 / BPM, S = B / 4, len = beats * B, total = Math.ceil(RATE * len), quiet = Math.max(DROP + 8, back - 8);
  const noise = new AudioBuffer({ numberOfChannels: 1, length: RATE * 2, sampleRate: RATE }); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = hash(i * 1.37) * 2 - 1; }

  // every hit of the film: which sound, when, which bus, and how much of it goes to the room
  const voices = new Map(), hits = [], kicks = [];
  const hit = (bus, t, wash, dur, key, build) => { if (!voices.has(key)) voices.set(key, [dur, build]); hits.push([key, t, bus, wash]); };
  const tone = (type, f, t, dur, vol, { out = "master", pan = 0, detune = 0, cut = 0, q = 1, wash = 0, attack } = {}) =>
    hit(out, t, wash, dur + 0.05, `t ${type} ${f} ${dur} ${vol} ${pan} ${detune} ${cut} ${q} ${attack}`, ac => {
      const o = ac.createOscillator(), g = env(ac, vol, dur, attack), p = ac.createStereoPanner(); let head = o;
      o.type = type; o.frequency.value = f; o.detune.value = detune; p.pan.value = Math.max(-1, Math.min(1, pan));
      if (cut) { const fl = ac.createBiquadFilter(); fl.type = "lowpass"; fl.Q.value = q; fl.frequency.setValueAtTime(cut, 0); fl.frequency.exponentialRampToValueAtTime(cut * 0.3, dur); o.connect(fl); head = fl; }
      head.connect(g); g.connect(p); p.connect(ac.destination); o.start(0); o.stop(dur + 0.05);
    });
  const hiss = (t, dur, vol, type, f0, f1 = f0, { rise = false, q = 1, pan = 0, wash = 0 } = {}) =>
    hit("master", t, wash, dur, `h ${dur} ${vol} ${type} ${f0} ${f1} ${rise} ${q} ${pan}`, ac => {
      const n = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner();
      n.buffer = noise; n.loop = true; fl.type = type; fl.Q.value = q; p.pan.value = pan; fl.frequency.setValueAtTime(f0, 0); fl.frequency.exponentialRampToValueAtTime(f1, dur);
      if (rise) { g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(vol, dur * 0.97); g.gain.linearRampToValueAtTime(0, dur); }
      else { g.gain.setValueAtTime(vol, 0); g.gain.exponentialRampToValueAtTime(0.0001, dur); }
      n.connect(fl); fl.connect(g); g.connect(p); p.connect(ac.destination); n.start(0); n.stop(dur);
    });
  const kick = (t, vol = 1) => {
    kicks.push(t);
    hit("master", t, 0, 0.36, `k ${vol}`, ac => {
      const o = ac.createOscillator(), g = env(ac, vol, 0.33, 0.001);
      o.frequency.setValueAtTime(160, 0); o.frequency.exponentialRampToValueAtTime(46, 0.1); o.connect(g); g.connect(ac.destination); o.start(0); o.stop(0.36);
    });
  };
  const clap = t => { for (const d of [0, 0.011, 0.022]) hiss(t + d, 0.03, 0.4, "bandpass", 1500, 1500, { q: 0.8 }); hiss(t + 0.03, 0.18, 0.3, "bandpass", 1600, 1200, { wash: 0.5 }); };
  const impact = t => { tone("sine", 90, t, 1.4, 0.7); hiss(t, 1.6, 0.35, "lowpass", 9000, 200, { wash: 0.8 }); };
  const riser = (from, to) => hiss(from * B, (to - from) * B, 0.3, "bandpass", 300, 8000, { rise: true, q: 2 });
  const signature = (beat, long = 0.9) => SIGNATURE.forEach((n, i) => {
    for (const [h, v] of [[1, 0.22], [3, 0.05]]) tone("sine", hz(n) * h, beat * B + i * S, i === 3 ? long * 1.8 : long, v, { pan: (i - 1.5) / 3, wash: 0.9 });
  });

  // the piano sings the hook first; after the second drop the synth joins it
  const lead = (t, n, d, out, high) => {
    for (const [h, v] of [[1, 0.17], [2, 0.07], [3, 0.03]]) tone("sine", hz(n) * h, t, d * 1.6 / Math.sqrt(h), v, { wash: 0.7 });
    if (high) for (const c of [-12, 12]) tone("sawtooth", hz(n), t, d * 1.5, 0.07, { detune: c, cut: 5000, wash: 0.8, attack: 0.03, pan: c / 30 });
  };
  for (let step = 0; step < reveal * 4; step++) {
    const beat = step / 4, s = step % 16, t = step * S, ch = CHORDS[Math.floor(step / 16) % 4], root = ROOT.get(ch);
    const building = beat < DROP, on = !building && !(beat >= quiet && beat < back), high = beat >= back;
    if ((beat >= DROP - 1 && beat < DROP) || (beat >= back - 0.5 && beat < back)) continue;   // a breath before each drop
    const soft = building ? "intro" : "pump";
    if (building && s % 4 === 0) kick(t, beat >= 4 ? 0.7 : 0.45);   // a pulse from the first second
    if (on && s % 4 === 0) kick(t);
    if (on && (s === 4 || s === 12)) { clap(t); hiss(t, 0.3, 0.25, "bandpass", 1900, 1400, { q: 0.5, wash: 1 }); }   // clap with synthwave's gated snare
    if (on && s % 4 === 2) hiss(t, 0.15, 0.17, "highpass", 8000);
    if (s % 2) hiss(t, 0.025, 0.06, "highpass", 10000, 10000, { pan: -0.3 });
    if (on) tone("sawtooth", hz(root + 12), t, 0.13, s % 4 ? 0.24 : 0.1, { out: "pump", cut: 1100, q: 4 });   // the pulsing bass
    if ([0, 3, 6, 10, 12].includes(s)) ch.concat(ch[0] + 12).forEach((n, i) => {   // the piano
      for (const [h, v] of [[1, 0.085], [2, 0.042], [3, 0.02], [4, 0.012]]) tone("sine", hz(n) * h, t, 0.5 / Math.sqrt(h), v, { out: soft, pan: (i - 1.5) / 4, wash: 0.4 });
    });
    if (high) tone("square", hz(ch[[0, 1, 2, 1][s % 4]] + (s % 8 < 4 ? 12 : 24)), t, 0.2, 0.04, { out: "pump", cut: 3800, pan: s % 2 ? 0.55 : -0.55, wash: 0.6 });
    if (s === 0) ch.forEach((n, i) => { for (const c of [-10, 10]) tone("sawtooth", hz(n), t, 2, 0.026, { out: soft, detune: c, cut: 2600, pan: (i - 1) / 2, attack: 0.1, wash: 0.6 }); });
    if (beat >= 4) for (const [h, n, steps] of HOOK) if (step % 32 === h) lead(t, n, steps * S, soft, high);
    if (high && s % 4 === 2) hiss(t, 0.09, 0.07, "bandpass", 5000, 5000, { q: 2, pan: 0.5 });   // the second section: a tambourine
  }
  for (const to of [DROP, back]) {   // snare roll, riser and hit into each drop
    for (let e = 0; e < 8; e++) clap((to - 4) * B + (e < 4 ? e * B / 2 : 2 * B + (e - 4) * B / 4));
    riser(to - 4, to - 0.1); impact(to * B);
  }
  for (const at of changes) hiss((at - 1.2) * B, 1.2 * B, 0.14, "bandpass", 600, 4000, { rise: true });   // a whoosh into each change

  // under the logo: the signature's notes, then everything is laid down
  riser(reveal + 0.5, reveal + 5.4);
  // the piano says the signature once more, slowly
  SIGNATURE.forEach((n, i) => { for (const [h, v] of [[1, 0.16], [2, 0.06], [3, 0.025]]) tone("sine", hz(n - 12) * h, (reveal + 7 + i) * B, 2.2 / Math.sqrt(h), v, { wash: 0.9 }); });
  impact(0); impact(reveal * B); kick((reveal + 5.5) * B); impact((reveal + 5.5) * B);
  signature(0);
  for (const at of changes) signature(at, 0.6);
  signature(reveal + 5.5, 2);

  const made = new Map();
  const list = [...voices];
  for (let i = 0; i < list.length; i += 16) await Promise.all(list.slice(i, i + 16).map(async ([key, [dur, build]]) => {   // a few at a time
    const ac = new OfflineAudioContext(2, Math.ceil(RATE * dur), RATE); build(ac); made.set(key, await ac.startRendering());
  }));
  const buses = Object.fromEntries(["master", "pump", "intro", "room"].map(n => [n, new AudioBuffer({ numberOfChannels: 2, length: total, sampleRate: RATE })]));
  const lay = (bus, buf, from, gain) => [0, 1].forEach(c => { const out = buses[bus].getChannelData(c), d = buf.getChannelData(c), n = Math.min(d.length, total - from); for (let i = 0; i < n; i++) out[from + i] += d[i] * gain; });
  for (const [key, t, bus, wash] of hits) { const from = Math.round(t * RATE); lay(bus, made.get(key), from, 1); if (wash) lay("room", made.get(key), from, wash); }

  // the mix: the buses through the pump, the opening filter, the room and the compressor
  const ac = new OfflineAudioContext(2, total, RATE);
  const master = ac.createGain(), comp = ac.createDynamicsCompressor(), pump = ac.createGain(), intro = ac.createBiquadFilter(), boost = ac.createGain(), room = ac.createConvolver(), wet = ac.createGain();
  master.gain.value = 0.55; comp.threshold.value = -12; comp.ratio.value = 4; master.connect(comp); comp.connect(ac.destination);
  const ir = ac.createBuffer(2, RATE * 1.8, RATE); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = roomNoise(i, c, d.length); }
  room.buffer = ir; wet.gain.value = 0.22; room.connect(wet); wet.connect(master);
  pump.connect(master);   // bass and chords duck under every kick
  for (const t of kicks.sort((a, b) => a - b)) { pump.gain.setValueAtTime(0.25, t); pump.gain.linearRampToValueAtTime(1, t + B * 0.6); }
  // before the first drop the music comes through a muffled filter
  intro.type = "lowpass"; intro.frequency.setValueAtTime(1100, 0); intro.frequency.exponentialRampToValueAtTime(5000, (DROP - 1) * B); intro.frequency.setValueAtTime(18000, DROP * B);
  boost.gain.value = 2.4; boost.gain.setValueAtTime(1, DROP * B); intro.connect(boost); boost.connect(master);
  for (const [name, to] of [["master", master], ["pump", pump], ["intro", intro], ["room", room]]) { const src = ac.createBufferSource(); src.buffer = buses[name]; src.connect(to); src.start(0); }
  const send = (node, amount) => { const g = ac.createGain(); g.gain.value = amount; node.connect(g); g.connect(room); };

  // a chord that holds under the logo
  [48, 60, 64, 67, 71, 74].forEach((n, i) => { for (const d of [-9, 9]) {
    const o = ac.createOscillator(), fl = ac.createBiquadFilter(), g = ac.createGain();
    o.type = "sawtooth"; o.frequency.value = hz(n); o.detune.value = d; fl.type = "lowpass"; fl.frequency.value = 1500 + i * 150;
    g.gain.setValueAtTime(0, reveal * B); g.gain.linearRampToValueAtTime(0.028, (reveal + 1) * B); g.gain.setValueAtTime(0.028, len - 1.5); g.gain.linearRampToValueAtTime(0, len);
    o.connect(fl); fl.connect(g); g.connect(master); send(g, 0.6); o.start(reveal * B); o.stop(len);
  } });
  const beep = (t, dur, f, vol) => {   // a clean on / off tone
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.setValueAtTime(vol, t + dur - 0.006); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g); g.connect(master); send(g, 0.35); o.start(t); o.stop(t + dur);
  };
  // "CB" in Morse, the way a radio beacon names itself: at the start, and again as the logo is drawn
  for (const [from, vol] of [[0, 0.16], [reveal + 0.5, 0.12]]) {
    let u = 0;
    for (const c of "-.-. -...") { if (c === " ") { u += 2; continue; } const n = c === "-" ? 3 : 1; beep(from * B + u * S, n * S * 0.9, 1046.5, vol); u += n + 1; }
  }
  master.gain.setValueAtTime(0.55, len - 1.2); master.gain.linearRampToValueAtTime(0, len);
  const out = await ac.startRendering(), ch = [0, 1].map(c => out.getChannelData(c)); let peak = 0;   // always equally loud, never clipped
  for (const d of ch) for (const v of d) peak = Math.max(peak, Math.abs(v));
  for (const d of ch) for (let i = 0; i < d.length; i++) d[i] *= 0.89 / peak;
  return out;
}
