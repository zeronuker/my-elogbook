// The space behind the Year in Review story: a real photo on every slide, brought to life, with twinkling stars on top.
// What moves: stars in the photo twinkle one by one, the gas flows and ripples, a soft glow breathes across the bright clouds,
// the picture zooms and drifts slowly, a shooting star crosses now and then, and photos cross-fade as you swipe.
// Photos are drawn by the graphics chip (WebGL) at the screen's full resolution. Only the photos near the current slide are
// loaded, each shrunk once to about the size the screen shows, so they stay sharp without shimmering.
// With `still` (animations off, or reduced motion) it draws a finished picture and only redraws when something changes.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const PREC = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";
const NOISE = `float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(17.3,9.1);a*=.5;}return v;}`;
const VERT = "attribute vec2 p;varying vec2 vUv;void main(){vUv=p*.5+.5;gl_Position=vec4(p,0.,1.);}";
const FRAG = `varying vec2 vUv;uniform sampler2D uA;uniform sampler2D uB;uniform float uMix,uT,uAA,uAB,uAs;uniform vec2 uOff;uniform vec3 uPanA,uPanB,uC;
${NOISE}
/* one photo seen through its own window: flowing gas, twinkling stars, breathing glow */
vec3 look(sampler2D t,float ta,vec3 pan,vec2 w,vec2 drift,float T){
  vec2 base=uAs>ta?vec2(1.,ta/uAs):vec2(uAs/ta,1.);
  vec2 s=base/pan.z;
  vec2 tc=(vUv-.5+w*.022+drift*.5+uOff)*s+.5+pan.xy*(1.-s)*.5*.8;
  vec3 c=texture2D(t,tc).rgb;
  float d=.02*min(s.x,s.y), e=d*.7071;
  vec3 r1=texture2D(t,tc+vec2(d,0.)).rgb, r2=texture2D(t,tc+vec2(-d,0.)).rgb, r3=texture2D(t,tc+vec2(0.,d)).rgb, r4=texture2D(t,tc+vec2(0.,-d)).rgb;
  vec3 r5=texture2D(t,tc+vec2(e,e)).rgb, r6=texture2D(t,tc+vec2(-e,e)).rgb, r7=texture2D(t,tc+vec2(e,-e)).rgb, r8=texture2D(t,tc+vec2(-e,-e)).rgb;
  vec3 b=(r1+r2+r3+r4+r5+r6+r7+r8)*.125;
  vec3 k=vec3(.3,.59,.11);
  float lc=dot(c,k), nb=max(max(max(dot(r1,k),dot(r2,k)),max(dot(r3,k),dot(r4,k))),max(max(dot(r5,k),dot(r6,k)),max(dot(r7,k),dot(r8,k))));
  float star=smoothstep(.05,.2,lc-nb);                         /* a star is brighter than everything around it; the edges of clouds are not */
  float ph=n(tc*160.);                                         /* smooth, so no blocks: each star gets its own rhythm */
  float tw=.5+.5*sin(T*(1.4+1.6*ph)+ph*25.);
  c*=1.+star*(tw-.5)*.9;
  c+=(c-b)*.08;                                                /* a touch of sharpening */
  c+=b*.32*(.6+.4*sin(T*.5+fbm(vUv*2.)*6.));                   /* soft glow that breathes */
  return c;
}
void main(){
  float T=uT;
  vec2 w=vec2(fbm(vUv*4.+T*.06),fbm(vUv*4.+vec2(7.3,2.1)-T*.05))-.5;   /* the gas flows */
  vec2 drift=vec2(sin(T*.05),cos(T*.043))*.03;                          /* slow drift */
  vec3 col=mix(look(uA,uAA,uPanA,w,drift,T),look(uB,uAB,uPanB,w,drift,T),uMix);
  col*=.9+.18*sin(T*.7+fbm(vUv*2.)*6.);                                /* light pulses across the cloud */
  col=mix(col,col*(.55+uC*.9),.34);                                    /* tinted by the slide */
  col*=.62;                                                            /* dimmed so the text stays readable */
  float vg=smoothstep(1.2,.25,length(vUv-.5)*1.25); col*=.6+.4*vg;
  col+=(h(gl_FragCoord.xy)-.5)/200.;                                   /* fine dither hides banding */
  gl_FragColor=vec4(col,1.);
}`;

// Each slide looks at a different part of its photo, and a little closer or further: [x, y, zoom]. `seed` changes it every opening.
export const panOf = (i, seed) => { const k = i + seed; return [Math.sin(k * 2.399 + 0.5), Math.sin(k * 1.713 + 2.0), 1.1 + 0.14 * (0.5 + 0.5 * Math.sin(k * 1.9))]; };

function makePhotoLayer(cv, urls, seed, requestDraw) {
  const gl = cv.getContext("webgl", { antialias: false, alpha: false });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, PREC + FRAG);
  if (!vs || !fs) return null;
  const pr = gl.createProgram();
  gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, "p");
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  for (const n of ["uA", "uB", "uMix", "uT", "uAA", "uAB", "uAs", "uOff", "uPanA", "uPanB", "uC"]) U[n] = gl.getUniformLocation(pr, n);
  gl.uniform1i(U.uA, 0); gl.uniform1i(U.uB, 1);

  const N = urls.length, tex = [], asp = Array(N).fill(1), blank = gl.createTexture();
  const setup = t => {
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([4, 6, 13, 255]));
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  };
  setup(blank);
  const want = i => {
    if (tex[i]) return;
    const t = gl.createTexture(); setup(t); tex[i] = t;
    const im = new Image();
    im.onload = () => {
      if (tex[i] !== t) return;
      // shrink the picture once, smoothly, to about the size the screen shows
      const h = Math.min(im.naturalHeight, Math.round(cv.height * 1.3)), w = Math.round(im.naturalWidth * h / im.naturalHeight);
      const c2 = document.createElement("canvas"); c2.width = w; c2.height = h;
      const x = c2.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, w, h);
      gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c2);
      asp[i] = w / h; requestDraw();
    };
    im.src = urls[i];
  };
  const drop = i => { if (tex[i]) { gl.deleteTexture(tex[i]); tex[i] = null; } };

  return {
    fit(dpr) { cv.width = Math.max(2, Math.round(cv.clientWidth * dpr)); cv.height = Math.max(2, Math.round(cv.clientHeight * dpr)); gl.viewport(0, 0, cv.width, cv.height); },
    draw(T, pos, tint) {
      for (let k = 0; k < N; k++) { if (Math.abs(k - pos) <= 1.6) want(k); else if (Math.abs(k - pos) > 2.6) drop(k); }
      const i0 = Math.floor(pos), t = pos - i0, a = i0, b = Math.min(N - 1, i0 + 1), m = a === b ? 0 : t * t * (3 - 2 * t);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[a] || blank);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[b] || blank);
      gl.uniform1f(U.uMix, m); gl.uniform1f(U.uT, T); gl.uniform1f(U.uAA, asp[a]); gl.uniform1f(U.uAB, asp[b]); gl.uniform1f(U.uAs, cv.width / cv.height);
      gl.uniform3fv(U.uPanA, panOf(a, seed)); gl.uniform3fv(U.uPanB, panOf(b, seed));
      gl.uniform2f(U.uOff, 0.05 * Math.sin(pos * 0.7), 0.03 * Math.cos(pos * 0.5));
      gl.uniform3f(U.uC, tint[0], tint[1], tint[2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    destroy() { for (let i = 0; i < N; i++) drop(i); },   // the context itself is not released: a canvas that is set up again would get the same, dead one back
  };
}

// opts: photoCv, starCv (canvases), urls (one photo per slide, in order), seed, still,
//       getTarget() => { x, y, tint: [r, g, b] }   where the slides are, in pixels moved, and the slide's colour (0 to 1)
//       onNearest(i)   called when the photo nearest the screen changes (to show its credit)
export function createBackground({ photoCv, starCv, urls, seed, still, getTarget, onNearest }) {
  const N = urls.length, ctx = starCv.getContext("2d");
  let raf = 0, dead = false, px = 0, py = 0, tint = getTarget().tint.slice(), nearest = -1, last = 0;
  let W = 0, H = 0, dpr = 1, stars = [], shoot = null, nextShoot = 3;
  const photo = makePhotoLayer(photoCv, urls, seed, wake);
  photoCv.style.display = photo ? "block" : "none";

  const fit = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = starCv.width = Math.max(2, Math.round(starCv.clientWidth * dpr)); H = starCv.height = Math.max(2, Math.round(starCv.clientHeight * dpr));
    photo?.fit(dpr);
    stars = Array.from({ length: 110 }, (_, i) => { const layer = i % 3; return { u: Math.random(), v: Math.random(), r: (0.35 + layer * 0.35 + Math.random() * 0.4) * dpr, p: Math.random() * TAU, s: 0.5 + Math.random() * 1.5, d: [0.08, 0.18, 0.32][layer], big: layer === 2 && Math.random() < 0.5 }; });
  };
  const wrap = (v, m) => ((v % m) + m) % m;

  const draw = t => {
    const dt = Math.min(0.1, (t - last) / 1000 || 0.016); last = t;
    const tg = getTarget(), k = still ? 1 : 0.18;
    px += (tg.x - px) * k; py += (tg.y - py) * k;
    for (let i = 0; i < 3; i++) tint[i] += (tg.tint[i] - tint[i]) * (still ? 1 : 0.08);
    const T = still ? 5 : t / 1000, pos = clamp(-(px / starCv.clientWidth) - (py / starCv.clientHeight), 0, N - 1);
    photo?.draw(T, pos, tint);
    const near = Math.round(pos);
    if (near !== nearest) { nearest = near; onNearest?.(near); }

    ctx.clearRect(0, 0, W, H);
    const dim = photo ? 0.5 : 1;   // the photos already have stars, so the extra ones are thinned out
    for (const s of stars) {
      if (dim < 1 && s.p > TAU * 0.55) continue;
      const tw = 0.5 + 0.5 * Math.sin(T * s.s * 1.6 + s.p), rip = 0.78 + 0.22 * Math.sin(T * 0.9 - (s.u + s.v) * 5), a = (still ? 0.6 : (0.25 + 0.65 * tw) * rip) * dim;
      const x = wrap(s.u * W + px * dpr * s.d, W), y = wrap(s.v * H + py * dpr * s.d, H);
      ctx.fillStyle = `rgba(220,230,255,${a.toFixed(2)})`; ctx.beginPath(); ctx.arc(x, y, s.r * (0.9 + 0.25 * tw), 0, TAU); ctx.fill();
      if (s.big) {   // the brightest stars glow and flash in a slow pulse
        const g = still ? 0.6 : 0.5 + 0.5 * Math.sin(T * 1.1 + s.p), L = s.r * (3.5 + 5 * g);
        ctx.fillStyle = `rgba(190,215,255,${((0.05 + 0.12 * g) * dim).toFixed(3)})`; ctx.beginPath(); ctx.arc(x, y, s.r * (3 + 2 * g), 0, TAU); ctx.fill();
        ctx.strokeStyle = `rgba(220,235,255,${(a * 0.55 * g).toFixed(3)})`; ctx.lineWidth = dpr * 0.8; ctx.beginPath(); ctx.moveTo(x - L, y); ctx.lineTo(x + L, y); ctx.moveTo(x, y - L); ctx.lineTo(x, y + L); ctx.stroke();
      }
    }
    if (!still) {   // a shooting star every so often
      nextShoot -= dt;
      if (!shoot && nextShoot <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1, sp = (900 + Math.random() * 500) * dpr, ang = (18 + Math.random() * 22) * Math.PI / 180;
        shoot = { x: (dir > 0 ? Math.random() * 0.5 : 0.5 + Math.random() * 0.5) * W, y: Math.random() * H * 0.45, vx: dir * Math.cos(ang) * sp, vy: Math.sin(ang) * sp, age: 0, life: 0.8 + Math.random() * 0.4 };
        nextShoot = 5 + Math.random() * 8;
      }
      if (shoot) {
        shoot.age += dt; shoot.x += shoot.vx * dt; shoot.y += shoot.vy * dt;
        const f = shoot.age / shoot.life;
        if (f >= 1) shoot = null;
        else {
          const a = Math.sin(Math.PI * f), x0 = shoot.x - shoot.vx * 0.09, y0 = shoot.y - shoot.vy * 0.09, g = ctx.createLinearGradient(x0, y0, shoot.x, shoot.y);
          g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, `rgba(255,255,255,${(0.9 * a).toFixed(2)})`);
          ctx.strokeStyle = g; ctx.lineWidth = dpr * 1.6; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(shoot.x, shoot.y); ctx.stroke();
        }
      }
    }
  };

  const frame = t => {
    raf = 0;
    if (dead || document.hidden) return;
    draw(t);
    if (!still) raf = requestAnimationFrame(frame);
  };
  function wake() { if (!raf && !dead && !document.hidden) raf = requestAnimationFrame(frame); }
  const ro = new ResizeObserver(() => { fit(); wake(); });
  ro.observe(starCv);
  document.addEventListener("visibilitychange", wake);
  fit(); wake();

  return {
    invalidate: wake,
    destroy() { dead = true; cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener("visibilitychange", wake); photo?.destroy(); },
  };
}
