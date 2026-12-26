// Year in Review film: canvas size, easing, text and the brand look. The film always looks the same, whatever the app's theme.
export const W = 1080, H = 1920, FPS = 30;
export const MINT = "#3FE0C5", INK = "#e8ecf5";   // brand-ok: the brand's dark colours, painted on a canvas
// All words are in the font chosen in Settings, in one medium weight.
let face = "sans-serif";
export const setFace = css => { face = css; };
export const font = size => `500 ${size}px ${face}`;

export const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const seg = (t, a, b) => clamp((t - a) / (b - a));   // 0 to 1 while t goes from a to b
export const outExpo = x => (x >= 1 ? 1 : 1 - 2 ** (-10 * x));
export const outCubic = x => 1 - (1 - x) ** 3;
export const inOut = x => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
export const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export const nf = n => Math.round(n).toLocaleString("en-GB");
// a value that eases through [time, value] keys
export const keys = (t, list, ease = inOut) => {
  if (t <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++) if (t < list[i][0]) return mix(list[i - 1][1], list[i][1], ease(seg(t, list[i - 1][0], list[i][0])));
  return list[list.length - 1][1];
};

// Text with letter spacing (canvas letterSpacing is missing in older Safari). Returns the width.
export function text(ctx, s, x, y, { size = 40, color = INK, align = "center", track = 0, base = "alphabetic" } = {}) {
  ctx.font = font(size); ctx.textBaseline = base; ctx.fillStyle = color;
  if (!track) { ctx.textAlign = align; ctx.fillText(s, x, y); return ctx.measureText(s).width; }
  ctx.textAlign = "left";
  const ws = [...s].map(c => ctx.measureText(c).width + track), w = ws.reduce((a, b) => a + b, 0) - track;
  let cx = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  [...s].forEach((c, i) => { ctx.fillText(c, cx, y); cx += ws[i]; });
  return w;
}
// The size at which s fits in `width`, up to `max`.
export function fit(ctx, s, width, max) { ctx.font = font(100); return Math.min(max, 100 * width / ctx.measureText(s).width); }
// The airliner seen from above, nose along +x (same outline as the elogbook's map).
const PLANE = "M8 0L-2 -1.6L-3 -6L-5 -6L-4 -1.4L-8 -1.2L-9 -3L-10.5 -3L-9.5 0L-10.5 3L-9 3L-8 1.2L-4 1.4L-5 6L-3 6L-2 1.6Z";
let planePath = null;
export function plane(ctx, x, y, angle, scale, fill = "white", stroke = "rgba(6,10,20,.8)") {   // brand-ok: painted on a canvas
  planePath ||= new Path2D(PLANE);
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);
  ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 0.7; ctx.stroke(planePath); ctx.fill(planePath);
  ctx.restore();
}
// the closing picture draws the logo, always in the brand's own font
export const LOGO_FONT = "900 464px Tourney";   // brand-ok: the logo is always in the brand's own font
