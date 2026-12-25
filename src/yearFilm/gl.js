// The Earth and the Moon, drawn by the graphics chip so a full-screen frame is quick on a phone or iPad.
// Seen from far away (orthographic): the same view() turns places into screen points for the lines drawn on top.
import { RAD, W, H } from "./lib.js";

// A camera looking straight at lat, lon; roll tips the picture. Rows are the screen's right, up and towards-you.
export function view(lat, lon, roll = 0) {
  const a = lat * RAD, o = lon * RAD, r = roll * RAD, cr = Math.cos(r), sr = Math.sin(r);
  const R = [Math.cos(o), 0, -Math.sin(o)], U = [-Math.sin(a) * Math.sin(o), Math.cos(a), -Math.sin(a) * Math.cos(o)], F = [Math.cos(a) * Math.sin(o), Math.sin(a), Math.cos(a) * Math.cos(o)];
  return [R.map((v, i) => v * cr + U[i] * sr), U.map((v, i) => v * cr - R[i] * sr), F];
}
export const unit = (lat, lon) => { const a = lat * RAD, o = lon * RAD; return [Math.cos(a) * Math.sin(o), Math.sin(a), Math.cos(a) * Math.cos(o)]; };
// p on or above the globe: [x, y, hidden]
export function project(v, p, cx, cy, R) {
  const d = r => r[0] * p[0] + r[1] * p[1] + r[2] * p[2], x = d(v[0]), y = d(v[1]), z = d(v[2]);
  return [cx + x * R, cy - y * R, z < 0 && x * x + y * y < 1];
}

const VS = "#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const FS = `#version 300 es
precision highp float;
uniform vec2 res,c;uniform float R,mode,cloudTurn,night;uniform mat3 V;uniform vec3 sun;
uniform sampler2D base,land,lights;out vec4 o;
const float PI=3.14159265;
vec2 uvOf(vec3 n){return vec2(atan(n.x,n.z)/(2.*PI)+.5,.5-asin(clamp(n.y,-1.,1.))/PI);}
vec4 tex(sampler2D s,vec2 uv){ // no seam where longitude wraps round
  vec2 a=dFdx(uv),b=dFdy(uv);a.x-=floor(a.x+.5);b.x-=floor(b.x+.5);return textureGrad(s,uv,a,b);}
float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*37.7);}
float city(vec2 uv){vec2 g=uv*vec2(1500.,750.),c=floor(g);float k=tex(lights,uv).r,h=h2(c);vec2 d=(g-c-.25-.5*vec2(h2(c+3.),h2(c+11.)))*vec2(max(.2,sin(uv.y*PI)),1.);return (1.-smoothstep(1700.,3000.,R))*smoothstep(.36,.05,length(d))*step(h,k*.55)*(.35+.65*h2(c+7.));} // towns as separate points of light
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,v=0.;for(int i=0;i<6;i++){v+=a*vn(p);p=p*2.03+17.;a*=.5;}return v;}
void main(){
  vec2 q=vec2(gl_FragCoord.x-c.x,gl_FragCoord.y-(res.y-c.y))/R;float r=length(q),px=1./R;
  float glow=mode>1.5?0.:exp(-max(r-1.,0.)*(mode>.5?9.:7.))*(r>1.?1.:0.);
  vec3 qs=vec3(q/max(r,1e-4),0.);float side=smoothstep(-.7,.8,dot(qs,sun));
  vec3 gc=mode>.5?vec3(.28,.58,1.)*(.12+.88*side)*.62:vec3(.2,.55,.95)*.42;
  vec4 air=vec4(gc*glow,glow*.35*(mode>.5?side:1.));
  if(r>1.+px){o=air;return;}
  float z=sqrt(max(0.,1.-min(r,1.)*min(r,1.)));vec3 s=vec3(q,z),n=normalize(V*s);
  vec2 uv=uvOf(n);float lit=dot(s,sun),rim=pow(1.-z,3.);vec3 col;
  if(mode>1.5){ // the Moon
    vec3 t=tex(base,uv).rgb,east=normalize(vec3(n.z,0.,-n.x)),up=cross(n,east);vec2 k=(tex(land,uv).rg-.502)*.637; // slopes from NASA's height map
    vec3 m=normalize(n-2.6*(k.x*east+k.y*up));float a=max(dot(m,V*sun),0.)*smoothstep(-.12,.12,lit);
    col=t*t*(.012+3.6*a/(a+max(dot(m,V*vec3(0.,0.,1.)),.12)));
  }else if(mode>.5){ // the Earth from orbit
    vec3 t=tex(base,uv).rgb;t=mix(t*t,t,.45)*1.5+vec3(.0,.012,.035);
    float sea=1.-smoothstep(.3,.6,tex(land,uv).r),day=smoothstep(-.1,.5,lit);
    vec3 cp=n*2.6+vec3(cloudTurn*6.,0.,0.);cp.y*=1.7;vec3 wp=vec3(fbm(cp+7.),fbm(cp*1.3+19.),fbm(cp+31.));
    float cl=fbm(cp*1.5+2.4*wp);cl=smoothstep(.5,.78,cl+.05*cos(n.y*9.))*.9; // swirling bands of cloud
    t*=1.-.3*cl;
    float sp=pow(max(0.,2.*lit*z-sun.z),38.)*sea*(1.-cl);
    col=t*(.035+1.12*day)+vec3(1.,.93,.8)*sp*.42;
    col=mix(col,vec3(.97,.98,1.)*(.03+1.05*day),cl);
    float dark=1.-smoothstep(-.18,.06,lit);col+=vec3(1.,.74,.4)*city(uv)*dark*(1.-cl*.8)*1.6;
    col+=vec3(1.,.42,.16)*exp(-pow((lit)/.09,2.))*.05;
    col+=vec3(.27,.56,1.)*rim*(.1+.95*smoothstep(-.2,.5,lit));
  }else{ // a night globe in the brand's navy, with a lit coastline
    float m=tex(land,uv).r,w=max(fwidth(m),.02);float L=smoothstep(.5-w,.5+w,m);
    float edge=exp(-pow((m-.5)/.3,2.));
    vec3 seaC=mix(vec3(.022,.045,.098),vec3(.036,.082,.165),z),landC=mix(vec3(.06,.12,.21),vec3(.095,.2,.32),z);
    col=mix(seaC,landC,L)+vec3(.12,.62,.6)*edge*.42;
    vec2 gr=vec2(uv.x*24.,uv.y*12.);vec2 gd=abs(fract(gr-.5)-.5)/max(fwidth(gr),vec2(1e-4));gd.x=fwidth(gr.x)>.4?9.:gd.x;
    col+=vec3(.1,.22,.36)*(1.-min(min(gd.x,gd.y),1.))*.4*z;
    float dk=mix(1.,1.-smoothstep(-.25,.25,lit),1.-night);
    col*=mix(1.5,1.,dk);col+=vec3(1.,.72,.38)*city(uv)*1.15*dk*L;
    col+=vec3(.16,.42,.9)*rim*.75;
  }
  float cov=clamp((1.-r)*R+.5,0.,1.);o=mix(air,vec4(col,1.),cov);
}`;

let users = 0, gl = null, cv = null, U = null, T = null;
const load = async src => { const i = new Image(); i.src = src; await i.decode(); return i; };
// urls: { earth, land, lights, moon, relief }. Does nothing when the globe is ready; also brings it back after the device took the graphics away.
export async function loadPlanets(urls) {
  if (T) return;
  const names = Object.keys(urls), imgs = await Promise.all(names.map(n => load(urls[n])));
  if (T || !users) return;   // another call finished first, or the film was closed meanwhile
  cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  gl = cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) throw new Error("This device has no WebGL 2, which the globe needs.");
  const mine = gl; cv.addEventListener("webglcontextlost", () => { if (gl === mine) T = null; });
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, "p"); gl.vertexAttribPointer(gl.getAttribLocation(pr, "p"), 2, gl.FLOAT, false, 0, 0);
  U = Object.fromEntries(["res", "c", "R", "mode", "cloudTurn", "night", "V", "sun", "base", "land", "lights"].map(n => [n, gl.getUniformLocation(pr, n)]));
  const an = gl.getExtension("EXT_texture_filter_anisotropic");
  const tx = imgs.map(img => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  });
  T = Object.fromEntries(names.map((n, i) => [n, tx[i]]));
}
// Each film on screen holds the globe. When the last one closes, its graphics memory (about 100 MB) is given back.
export const holdPlanets = () => { users++; };
export function freePlanets() { if (--users) return; gl?.getExtension("WEBGL_lose_context")?.loseContext(); gl = cv = T = null; }
// kind: "globe" (brand navy), "earth" (from orbit) or "moon"
export function drawGlobe(ctx, kind, { v, cx, cy, R, sun = [-0.62, 0.35, 0.7], cloudTurn = 0, night = 1 }) {
  if (!T) return;
  gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  [kind === "moon" ? T.moon : T.earth, kind === "moon" ? T.relief : T.land, T.lights].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
  gl.uniform1i(U.base, 0); gl.uniform1i(U.land, 1); gl.uniform1i(U.lights, 2);
  const n = Math.hypot(...sun);
  gl.uniform2f(U.res, W, H); gl.uniform2f(U.c, cx, cy); gl.uniform1f(U.R, R); gl.uniform1f(U.mode, kind === "moon" ? 2 : kind === "earth" ? 1 : 0);
  gl.uniform1f(U.cloudTurn, cloudTurn); gl.uniform1f(U.night, night); gl.uniform3f(U.sun, sun[0] / n, sun[1] / n, sun[2] / n);
  gl.uniformMatrix3fv(U.V, false, v.flat());   // rows of the camera become columns: screen to world
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  ctx.drawImage(cv, 0, 0);
}

// A still sky, painted once.
let sky = null;
export function stars(ctx, dx = 0, dy = 0, a = 1) {
  if (!sky) {
    sky = document.createElement("canvas"); sky.width = W + 200; sky.height = H + 200; const c = sky.getContext("2d");
    let s = 77; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, tint = ["255,255,255", "205,225,255", "255,238,205", "190,210,255"];
    for (let i = 0; i < 900; i++) { const r = 0.5 + rnd() ** 4 * 2.2; c.fillStyle = `rgba(${tint[(rnd() * 4) | 0]},${(0.15 + rnd() * 0.7).toFixed(2)})`; c.beginPath(); c.arc(rnd() * sky.width, rnd() * sky.height, r, 0, 7); c.fill(); }
  }
  ctx.save(); ctx.globalAlpha *= a; ctx.drawImage(sky, -100 + dx, -100 + dy); ctx.restore();
}
