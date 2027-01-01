// The primary flight display in the film, in three styles: Airbus, Boeing, and a plain one in the brand's colours.
// The numbers on it are for show. Drawn 800 x 800, top left at the context's origin.
import { text } from "./lib.js";

// which style a logged aircraft type gets; anything unsure gets the plain one (the A220 and 717 cockpits are neither)
export const pfdStyle = type => {
  const t = String(type || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^(AIRBUS)?A(3[0-58]|19N|20N|21N)|^AIRBUS3/.test(t) ? "airbus" : /^(BOEING)?(B?7(?!1)\d|B3[789X]M)/.test(t) ? "boeing" : "generic";
};
// centre: the middle of the attitude display; r: the bank scale's radius
export const PFD = {
  airbus: { centre: [380, 400], r: 215, sky: "#1c86e8", ground: "#8a4b14" },   // brand-ok: a real instrument's colours
  boeing: { centre: [385, 365], r: 192, sky: "#0a78d0", ground: "#7a4a1c" },   // brand-ok: a real instrument's colours
  generic: { centre: [400, 400], r: 235, sky: "#3a8bff", ground: "#0d1440" },   // brand-ok: the brand's night and sky
};
const WHITE = "#ffffff", BLACK = "#000000", GREEN = "#22e06a", MAGENTA = "#e54be5", YELLOW = "#ffd500", CYAN = "#36d8ff", GREY = "#55585f", SLATE = "#3b3f46", GOLD = "#ffd54a", MINT = "#3fe0c5", NAVY = "#070a1f";   // brand-ok: instrument colours on a canvas

const path = (c, pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); };
const line = (c, pts, color, w = 3) => { c.strokeStyle = color; c.lineWidth = w; path(c, pts); c.stroke(); };
const poly = (c, pts, fill, stroke, w = 3) => { path(c, pts); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.stroke(); } };
const rect = (c, x, y, w, h, fill, r = 0) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const say = (c, s, x, y, size, color, align = "center") => text(c, String(s), x, y, { size, color, align, base: "middle" });
const clip = (c, shape, fn) => { c.save(); c.beginPath(); shape(); c.clip(); fn(); c.restore(); };

// sky, ground and pitch ladder about (cx, cy)
function attitude(c, cx, cy, { bank, pitch }, { sky, ground }, horizon) {
  c.save(); c.translate(cx, cy); c.rotate(bank); c.translate(0, pitch);
  rect(c, -1200, -1200, 2400, 1200, sky); rect(c, -1200, 0, 2400, 1200, ground); line(c, [[-1200, 0], [1200, 0]], horizon, 4);
  for (const d of [-20, -15, -10, -5, 5, 10, 15, 20]) {
    const y = -d * 9, w = d % 10 ? 34 : 70; line(c, [[-w, y], [w, y]], WHITE);
    if (d % 10 === 0) { say(c, Math.abs(d), -w - 26, y, 22, WHITE); say(c, Math.abs(d), w + 26, y, 22, WHITE); }
  }
  c.restore();
}
// the bank scale: fixed ticks, and a pointer that rolls with the sky
function bankScale(c, cx, cy, r, bank, color) {
  c.save(); c.translate(cx, cy);
  c.strokeStyle = WHITE; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, r, -Math.PI / 2 - 0.52, -Math.PI / 2 + 0.52); c.stroke();
  for (const d of [-45, -30, -20, -10, 10, 20, 30, 45]) { const a = d * Math.PI / 180 - Math.PI / 2, l = Math.abs(d) >= 30 ? 20 : 11; line(c, [[Math.cos(a) * r, Math.sin(a) * r], [Math.cos(a) * (r + l), Math.sin(a) * (r + l)]], WHITE); }
  poly(c, [[0, -r], [-14, -r - 24], [14, -r - 24]], color);
  c.rotate(bank); poly(c, [[0, -r + 3], [-15, -r + 30], [15, -r + 30]], null, color, 4); line(c, [[-19, -r + 40], [19, -r + 40]], color, 6);
  c.restore();
}
// a tape: numbers every `step`, `px` apart, the current value level with the middle; numbers sit on the `side` named
function tape(c, x, top, w, h, value, step, px, side, fill, fmt = v => v) {
  rect(c, x, top, w, h, fill);
  clip(c, () => c.rect(x, top, w, h), () => {
    const cy = top + h / 2, edge = side === "right" ? x + w : x, dir = side === "right" ? -1 : 1;
    for (let v = (Math.floor(value / step) - 5) * step; v <= value + 5 * step; v += step / 2) {
      const y = cy - (v - value) / step * px;
      line(c, [[edge, y], [edge + dir * 14, y]], WHITE);
      if (v % step === 0) say(c, fmt(v), edge + dir * 22, y, 28, WHITE, side === "right" ? "right" : "left");
    }
  });
}
// the fixed aircraft symbol of the Airbus and Boeing displays
function wings(c, cx, cy, reach, drop, edge) {
  for (const d of [-1, 1]) poly(c, [[cx + d * reach, cy - 7], [cx + d * 69, cy - 7], [cx + d * 69, cy + drop], [cx + d * 84, cy + drop], [cx + d * 84, cy + 7], [cx + d * reach, cy + 7]], BLACK, edge);
  poly(c, [[cx - 8, cy - 8], [cx + 8, cy - 8], [cx + 8, cy + 8], [cx - 8, cy + 8]], BLACK, edge);
}
// flight director bars
const bars = (c, cx, cy, { bank, pitch }, color, w, h) => { line(c, [[cx - w, cy - 14 - pitch * 0.25], [cx + w, cy - 14 - pitch * 0.25]], color, 5); line(c, [[cx - bank * 50, cy - h], [cx - bank * 50, cy + h * 0.65]], color, 5); };

function airbus(c, s) {
  const cx = 380, cy = 450;
  rect(c, 0, 50, 800, 800, BLACK);
  [["MAN", ""], ["SPEED", ""], ["ALT CRZ", ""], ["NAV", ""], ["AP1", "1FD2"]].forEach(([a, b], i) => {
    const m = 80 + i * 160; say(c, a, m, 82, 28, i === 4 ? WHITE : GREEN); if (b) { say(c, b, m, 114, 24, WHITE); say(c, "A/THR", m, 144, 24, WHITE); }
    if (i) line(c, [[i * 160, 62], [i * 160, 158]], GREY, 2);
  });
  // the attitude ball: flat top and bottom, bowed sides
  clip(c, () => { c.moveTo(cx - 140, 225); c.quadraticCurveTo(cx, 165, cx + 140, 225); c.quadraticCurveTo(cx + 210, cy, cx + 140, 675); c.quadraticCurveTo(cx, 735, cx - 140, 675); c.quadraticCurveTo(cx - 210, cy, cx - 140, 225); }, () => attitude(c, cx, cy, s, PFD.airbus, WHITE));
  bankScale(c, cx, cy, PFD.airbus.r, s.bank, YELLOW);
  wings(c, cx, cy, 170, 34, YELLOW); bars(c, cx, cy, s, GREEN, 95, 110);
  tape(c, 30, 215, 105, 470, s.speed, 20, 88, "right", GREY, v => String(v).padStart(3, "0"));
  line(c, [[20, cy], [150, cy]], YELLOW, 5); poly(c, [[150, cy], [174, cy - 12], [174, cy + 12]], YELLOW); line(c, [[141, cy], [141, cy - s.pitch * 0.7]], GREEN, 5);
  say(c, 282, 82, 190, 30, MAGENTA); say(c, ".78", 82, 720, 34, GREEN);
  tape(c, 590, 215, 120, 470, s.alt, 500, 96, "left", GREY, v => v / 100);
  poly(c, [[572, cy - 30], [722, cy - 30], [722, cy + 30], [572, cy + 30]], BLACK, YELLOW); say(c, Math.round(s.alt / 20) * 20, 647, cy + 2, 40, GREEN);
  say(c, 35000, 650, 190, 30, MAGENTA); say(c, "STD", 650, 720, 34, CYAN);
  poly(c, [[728, 240], [776, 285], [776, 615], [728, 660]], GREY);
  for (const [v, y] of [[6, 262], [2, 352], [1, 400], [1, 500], [2, 548], [6, 638]]) say(c, v, 742, y, 20, WHITE);
  line(c, [[776, cy], [736, cy - s.pitch * 0.9]], GREEN, 5);
  rect(c, 190, 745, 380, 80, GREY);
  clip(c, () => c.rect(190, 745, 380, 80), () => {
    for (let h = Math.floor(s.hdg / 10) - 3; h <= s.hdg / 10 + 4; h++) {
      const m = cx + (h - s.hdg / 10) * 80; line(c, [[m, 745], [m, 762]], WHITE); line(c, [[m + 40, 745], [m + 40, 755]], WHITE); say(c, h, m, 790, h % 3 ? 22 : 30, WHITE);
    }
  });
  line(c, [[cx, 722], [cx, 775]], YELLOW, 6); poly(c, [[cx + 16, 745], [cx + 26, 732], [cx + 16, 719], [cx + 6, 732]], null, GREEN);
}

function boeing(c, s) {
  const cx = 385, cy = 415;
  rect(c, 0, 50, 800, 800, BLACK);
  rect(c, 180, 66, 410, 56, SLATE);
  ["SPD", "LNAV", "VNAV PTH"].forEach((m, i) => { say(c, m, 248 + i * 137, 95, m.length > 5 ? 26 : 30, GREEN); if (i) line(c, [[180 + i * 137, 66], [180 + i * 137, 122]], WHITE, 2); });
  say(c, "A/P", cx, 150, 32, GREEN);
  clip(c, () => c.roundRect(cx - 190, cy - 230, 380, 460, 60), () => attitude(c, cx, cy, s, PFD.boeing, WHITE));
  bankScale(c, cx, cy, PFD.boeing.r, s.bank, WHITE);
  wings(c, cx, cy, 165, 30, WHITE); bars(c, cx, cy, s, MAGENTA, 110, 130);
  const readout = (x, dir, value) => { poly(c, [[x, cy], [x + dir * 22, cy - 18], [x + dir * 22, cy - 34], [x + dir * 132, cy - 34], [x + dir * 132, cy + 34], [x + dir * 22, cy + 34], [x + dir * 22, cy + 18]], BLACK, WHITE); say(c, value, x + dir * 77, cy + 2, 36, WHITE); };
  tape(c, 40, 170, 110, 490, s.speed, 20, 92, "right", SLATE); readout(160, -1, Math.round(s.speed)); say(c, 282, 95, 142, 34, MAGENTA); say(c, ".780", 95, 695, 34, WHITE);
  tape(c, 615, 170, 125, 490, s.alt, 200, 66, "left", SLATE); readout(608, 1, Math.round(s.alt / 20) * 20); say(c, 35000, 678, 142, 34, MAGENTA); say(c, "STD", 678, 695, 34, GREEN);
  poly(c, [[748, 250], [790, 300], [790, 530], [748, 580]], SLATE); line(c, [[795, cy], [752, cy - s.pitch * 0.9]], WHITE, 4);
  for (const [v, y] of [[6, 268], [2, 340], [2, 490], [6, 562]]) say(c, v, 762, y, 20, WHITE);
  // the compass rose
  const oy = 1000, r = 300;
  clip(c, () => c.rect(100, 670, 600, 178), () => {
    c.fillStyle = SLATE; c.beginPath(); c.arc(cx, oy, r, 0, Math.PI * 2); c.fill();
    for (let h = Math.ceil((s.hdg - 55) / 5) * 5; h <= s.hdg + 55; h += 5) {
      c.save(); c.translate(cx, oy); c.rotate((h - s.hdg) * Math.PI / 180 * 1.6); line(c, [[0, -r], [0, -r + (h % 10 ? 9 : 17)]], WHITE, 2);
      if (h % 10 === 0) say(c, h / 10, 0, -r + (h % 30 ? 38 : 42), h % 30 ? 20 : 30, WHITE);
      c.restore();
    }
    line(c, [[cx, 700], [cx, 800]], MAGENTA, 4);
  });
  poly(c, [[cx, 702], [cx - 13, 682], [cx + 13, 682]], null, WHITE); say(c, `HDG ${Math.round(s.hdg)} MAG`, cx, 828, 22, GREEN);
}

function generic(c, s) {
  const cx = 400, cy = 450, glass = "rgba(7,10,31,.55)";   // brand-ok: see-through tapes
  clip(c, () => c.roundRect(0, 50, 800, 800, 46), () => {
    attitude(c, cx, cy, s, PFD.generic, MINT);
    bankScale(c, cx, cy, PFD.generic.r, s.bank, GOLD);
    for (const d of [-1, 1]) line(c, [[cx + d * 180, cy], [cx + d * 72, cy], [cx + d * 36, cy + 36]], GOLD, 14);
    c.fillStyle = GOLD; c.beginPath(); c.arc(cx, cy, 11, 0, Math.PI * 2); c.fill();
    tape(c, 34, 190, 124, 520, s.speed, 20, 96, "right", glass); tape(c, 642, 190, 124, 520, s.alt, 500, 100, "left", glass);
    for (const [x, v, unit] of [[24, Math.round(s.speed), "KT"], [616, Math.round(s.alt / 20) * 20, "FT"]]) {
      rect(c, x, cy - 36, 160, 72, NAVY, 14); c.strokeStyle = MINT; c.lineWidth = 4; c.stroke(); say(c, v, x + 80, cy + 3, 44, WHITE); say(c, unit, x + 80, 164, 28, MINT);
    }
    rect(c, 190, 742, 420, 86, glass, 16);
    clip(c, () => c.rect(190, 742, 420, 86), () => { for (let h = Math.floor(s.hdg / 10) * 10 - 40; h <= s.hdg + 40; h += 10) { const m = cx + (h - s.hdg) * 7; line(c, [[m, 742], [m, 760]], WHITE); say(c, h, m, 794, 26, WHITE); } });
    poly(c, [[cx, 764], [cx - 14, 736], [cx + 14, 736]], GOLD);
  });
  const g = c.createLinearGradient(0, 50, 800, 850); g.addColorStop(0, MINT); g.addColorStop(0.5, "#5b6bff"); g.addColorStop(1, "#a855f7");   // brand-ok: the brand's gradient
  c.strokeStyle = g; c.lineWidth = 10; c.beginPath(); c.roundRect(0, 50, 800, 800, 46); c.stroke();
}

const STYLES = { airbus, boeing, generic };
// s: { bank (radians), pitch (pixels the horizon sits below the middle), speed, alt, hdg }
export function drawPfd(ctx, style, s) { ctx.save(); ctx.translate(0, -50); ctx.lineCap = "butt"; ctx.lineJoin = "miter"; STYLES[style](ctx, s); ctx.restore(); }
