// The sky behind the POV globe for the real time at the plane: stars, the Milky Way and shooting stars by night, a blue
// sky by day, a warm glow round sunrise and sunset, and the sun and moon where they really are. Drawn on its own canvas
// under the map, in the map camera's own perspective, so it turns and tilts with the view.
import SunCalc from "suncalc";
import { SKY_COLORS as K } from "./mapBase";
import { povSkyTime, povSkyLight, smoothstep } from "./mapViewData";

const TAU = 2 * Math.PI, RAD = Math.PI / 180;
const FOCAL = 1.5;   // MapLibre's 36.87° field of view: the focal length is 1.5 x the map's height

// Fixed star positions, the same every visit. Directions are x east, y north, z up.
let seed = 7;
const rnd = () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const unit = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const STARS = Array.from({ length: 4000 }, () => {
  const z = rnd() * 2 - 1, a = rnd() * TAU, r = Math.sqrt(1 - z * z);
  return { d: [r * Math.cos(a), r * Math.sin(a), z], m: rnd() ** 4, f: 0.6 + rnd() * 2.2, p: rnd() * TAU };
});
// the Milky Way: faint stars and glow scattered round a tilted great circle
const POLE = unit([0.3, -0.45, 0.84]), E1 = unit([POLE[2], 0, -POLE[0]]);
const E2 = [POLE[1] * E1[2] - POLE[2] * E1[1], POLE[2] * E1[0] - POLE[0] * E1[2], POLE[0] * E1[1] - POLE[1] * E1[0]];
const band = spread => {
  const a = rnd() * TAU, o = (rnd() + rnd() + rnd() - 1.5) / 1.5 * spread;
  return unit([0, 1, 2].map(i => Math.cos(a) * E1[i] + Math.sin(a) * E2[i] + o * POLE[i]));
};
const MILKY = Array.from({ length: 5000 }, () => ({ d: band(0.12), m: rnd() }));
const CLOUD = Array.from({ length: 300 }, () => ({ d: band(0.08), s: 0.05 + rnd() * 0.09, m: 0.4 + rnd() * 0.6 }));

const glows = {};
function glow(c) {   // a soft round light in this colour, drawn once and scaled
  const k = c.join();
  if (!glows[k]) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const g = cv.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${c},1)`);
    gr.addColorStop(0.35, `rgba(${c},0.35)`);
    gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    glows[k] = cv;
  }
  return glows[k];
}
const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
const rgb = c => `rgb(${c})`;
const dirOf = (az, alt) => [Math.sin(az) * Math.cos(alt), Math.cos(az) * Math.cos(alt), Math.sin(alt)];

// The sky for sector s, part rp of the way, seen from lat/lng. A sector without STD and STA has no time: dark theme
// gets night and light theme gets day, with no sun or moon.
export function skyAt(s, rp, lat, lng, isLight) {
  const t = s ? povSkyTime(s, rp) : null;
  if (t == null) return { light: povSkyLight(isLight ? 45 : -45), sun: null, moon: null };
  const d = new Date(t), sp = SunCalc.getPosition(d, lat, lng), mp = SunCalc.getMoonPosition(d, lat, lng);
  return {   // SunCalc's azimuth runs from the south; +180° makes it a compass bearing
    light: povSkyLight(sp.altitude / RAD),
    sun: { az: sp.azimuth + Math.PI, alt: sp.altitude },
    moon: { az: mp.azimuth + Math.PI, alt: mp.altitude, phase: SunCalc.getMoonIllumination(d).phase },
  };
}

// cam: the map's bearing, pitch (degrees), zoom and latitude, its top padding (px), which moves the point it looks at
// down the screen, and globe, 1 for a full globe down to 0 when unrolled flat. st keeps the shooting star between
// frames. With animations off the stars hold still and none shoot.
export function drawSky(ctx, w, h, cam, sky, now, animate, st) {
  const f = FOCAL * h, cx = w / 2, cy = (h + cam.pad) / 2;
  // Over the globe the camera is far above the earth, so the earth's edge lies well below its level. The sky tilts down
  // by that much (the camera's tilt against the ground below it, plus the dip to the edge), so sunrise, the sun and the
  // stars meet the edge of the earth the way they would at the plane. d: camera distance in earth radii (as povViewer).
  const d = FOCAL * h * TAU * Math.cos(cam.lat * RAD) / (512 * 2 ** cam.zoom), cp = Math.cos(cam.pitch * RAD), sp = Math.sin(cam.pitch * RAD);
  const tilt = (Math.atan2(d * sp, 1 + d * cp) + Math.acos(1 / Math.hypot(1 + d * cp, d * sp))) * cam.globe;
  const b = cam.bearing * RAD, e = (cam.pitch - 90) * RAD + tilt, sb = Math.sin(b), cb = Math.cos(b), se = Math.sin(e), ce = Math.cos(e);
  const F = [sb * ce, cb * ce, se], R = [cb, -sb, 0], U = [-sb * se, -cb * se, ce];
  const P = d => {
    const z = d[0] * F[0] + d[1] * F[1] + d[2] * F[2];
    if (z < 0.05) return null;
    return [cx + f * (d[0] * R[0] + d[1] * R[1]) / z, cy - f * (d[0] * U[0] + d[1] * U[1] + d[2] * U[2]) / z];
  };
  const on = q => q && q[0] > -4 && q[0] < w + 4 && q[1] > -4 && q[1] < h + 4;
  const L = sky.light;
  const low = mix(K.nightLow, K.dayLow, L.day), top = mix(K.nightTop, K.dayTop, L.day);
  // each row takes the colour for how high it looks: the low colour at and below the horizon, the top one overhead, and
  // at dawn and dusk a warm band along the horizon
  const gr = ctx.createLinearGradient(0, 0, 0, h);
  for (let i = 0; i <= 12; i++) {
    const yc = (cy - h * i / 12) / f, D = [F[0] + yc * U[0], F[1] + yc * U[1], F[2] + yc * U[2]], alt = Math.asin(D[2] / Math.hypot(...D));
    gr.addColorStop(i / 12, rgb(mix(mix(low, top, smoothstep(0, 0.6, alt)), K.dusk, L.dusk * 0.7 * (1 - smoothstep(0, 0.1, alt)))));
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, w, h);

  if (L.stars > 0.01) {
    ctx.globalCompositeOperation = "lighter";
    const cl = glow(K.milky);
    CLOUD.forEach(c => {
      const q = P(c.d), r = c.s * f;
      if (!q) return;
      ctx.globalAlpha = 0.08 * c.m * L.stars;
      ctx.drawImage(cl, q[0] - r, q[1] - r, 2 * r, 2 * r);
    });
    ctx.fillStyle = rgb(K.star);
    MILKY.forEach(s => {
      const q = P(s.d);
      if (!on(q)) return;
      ctx.globalAlpha = (0.15 + 0.35 * s.m) * L.stars;
      ctx.fillRect(q[0], q[1], 1, 1);
    });
    const t = now / 1000;
    STARS.forEach(s => {
      const q = P(s.d);
      if (!on(q)) return;
      ctx.globalAlpha = (0.45 + 0.55 * s.m) * (animate ? 0.65 + 0.35 * Math.sin(t * s.f + s.p) : 1) * L.stars;
      const r = 0.6 + 1.3 * s.m;
      if (r < 0.9) ctx.fillRect(q[0] - r, q[1] - r, 2 * r, 2 * r);
      else { ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, TAU); ctx.fill(); }
    });
    // a shooting star every 6 to 12 seconds, somewhere in the sky above the horizon
    const yh = cy + f * Math.tan(e);
    if (!animate || L.stars < 0.5) st.shot = null;
    else if (!st.shot && now > (st.next ||= now + 2500 + Math.random() * 4000)) {
      st.next = now + 6000 + Math.random() * 6000;
      if (yh > h * 0.15) {
        const ang = (15 + Math.random() * 25) * RAD, side = Math.random() < 0.5 ? 1 : -1;
        st.shot = { x: w * (0.15 + Math.random() * 0.7), y: Math.min(yh, h) * Math.random() * 0.6, dx: side * Math.cos(ang), dy: Math.sin(ang),
          len: Math.min(w, h) * (0.18 + Math.random() * 0.12), t0: now, dur: 650 + Math.random() * 400 };
      }
    }
    const S = st.shot, k = S && (now - S.t0) / S.dur;
    if (S && k >= 1) st.shot = null;
    else if (S) {
      const d = S.len * k, tl = S.len * 0.45 * Math.sin(Math.PI * k), hx = S.x + S.dx * d, hy = S.y + S.dy * d;
      const g = ctx.createLinearGradient(hx - S.dx * tl, hy - S.dy * tl, hx, hy);
      g.addColorStop(0, `rgba(${K.star},0)`);
      g.addColorStop(1, `rgba(${K.star},${L.stars})`);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(hx - S.dx * tl, hy - S.dy * tl);
      ctx.lineTo(hx, hy);
      ctx.stroke();
    }
  }

  const sun = sky.sun && sky.sun.alt > -3 * RAD && P(dirOf(sky.sun.az, sky.sun.alt));
  if (sun) {
    const r = 0.022 * h;
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.9 * (sky.sun.alpha ?? 1);
    ctx.drawImage(glow(K.sun), sun[0] - r * 9, sun[1] - r * 9, r * 18, r * 18);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = sky.sun.alpha ?? 1;
    ctx.fillStyle = rgb(K.sun);
    ctx.beginPath();
    ctx.arc(sun[0], sun[1], r, 0, TAU);
    ctx.fill();
  }
  const moon = sky.moon && sky.moon.alt > -3 * RAD && P(dirOf(sky.moon.az, sky.moon.alt));
  if (moon) {   // lit from the right while waxing, from the left while waning (as seen from the north)
    const r = 0.017 * h, k = Math.cos(sky.moon.phase * TAU), a = (0.45 + 0.55 * (1 - L.day)) * (sky.moon.alpha ?? 1);
    ctx.save();
    ctx.translate(moon[0], moon[1]);
    if (sky.moon.phase > 0.5) ctx.scale(-1, 1);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.25 * a;
    ctx.drawImage(glow(K.moon), -r * 4, -r * 4, r * 8, r * 8);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = rgb(K.moon);
    ctx.globalAlpha = 0.12 * a;   // the dark part, faintly
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
    ctx.ellipse(0, 0, r * Math.abs(k), r, 0, Math.PI / 2, -Math.PI / 2, k > 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}
