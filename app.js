import * as THREE from './three.module.min.js';

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* value noise ------------------------------------------------------- */
function hash3(x, y, z) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  const x00 = lerp(c(0, 0, 0), c(1, 0, 0), u);
  const x10 = lerp(c(0, 1, 0), c(1, 1, 0), u);
  const x01 = lerp(c(0, 0, 1), c(1, 0, 1), u);
  const x11 = lerp(c(0, 1, 1), c(1, 1, 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w);
}
function fbm(x, y, z, oct) {
  let a = 0.5, f = 1, s = 0, norm = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, z * f); norm += a; f *= 2.03; a *= 0.5; }
  return s / norm;
}

/* ------------------------------------------------------------------ */
/* moon texture                                                        */
/* ------------------------------------------------------------------ */
function makeMoonTexture() {
  const TW = 1024, TH = 512;
  const cv = document.createElement('canvas');
  cv.width = TW; cv.height = TH;
  const ctx = cv.getContext('2d');

  // low frequency albedo: maria + regolith
  const NW = 256, NH = 128;
  const nc = document.createElement('canvas');
  nc.width = NW; nc.height = NH;
  const nctx = nc.getContext('2d');
  const img = nctx.createImageData(NW, NH);
  for (let y = 0; y < NH; y++) {
    for (let x = 0; x < NW; x++) {
      const lon = (x + 0.5) / NW * Math.PI * 2;
      const lat = ((y + 0.5) / NH - 0.5) * Math.PI;
      const dx = Math.cos(lat) * Math.cos(lon);
      const dy = Math.sin(lat);
      const dz = Math.cos(lat) * Math.sin(lon);
      const n1 = fbm(dx * 2.6 + 3.1, dy * 2.6, dz * 2.6, 4);
      const maria = fbm(dx * 0.92 - 7.3, dy * 0.92 + 2.2, dz * 0.92, 3);
      const fine = fbm(dx * 11.0, dy * 11.0, dz * 11.0, 2);
      let v = 0.690 + (n1 - 0.5) * 0.22 + (fine - 0.5) * 0.060;
      const m = smoothstep(0.455, 0.700, maria);
      v -= 0.165 * m;
      v = clamp(v, 0, 1);
      const g = Math.round(v * 255);
      const i = (y * NW + x) * 4;
      img.data[i] = g;
      img.data[i + 1] = g;
      img.data[i + 2] = Math.round(g * 0.995);
      img.data[i + 3] = 255;
    }
  }
  nctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(nc, 0, 0, TW, TH);

  // craters
  const rnd = mulberry32(20260822);
  ctx.save();
  // fine grain: many tiny, low-contrast pocks
  for (let i = 0; i < 340; i++) {
    const cx = rnd() * TW;
    const cy = TH * 0.06 + rnd() * TH * 0.88;
    const lat = (cy / TH - 0.5) * Math.PI;
    const stretch = 1 / Math.max(0.42, Math.cos(lat));
    const r0 = 0.6 + Math.pow(rnd(), 7) * 8;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(stretch, 1);
    ctx.filter = 'blur(0.85px)';
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r0);
    g.addColorStop(0.00, 'rgba(40,40,44,0.030)');
    g.addColorStop(0.70, 'rgba(30,30,34,0.042)');
    g.addColorStop(0.90, 'rgba(255,255,255,0.050)');
    g.addColorStop(1.00, 'rgba(255,255,255,0.000)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // three loose clusters of medium craters
  const clusters = [[TW * 0.30, TH * 0.40], [TW * 0.56, TH * 0.62], [TW * 0.74, TH * 0.34]];
  for (let c = 0; c < clusters.length; c++) {
    for (let i = 0; i < 30; i++) {
      const a = rnd() * Math.PI * 2, rr = Math.pow(rnd(), 0.6) * TW * 0.11;
      const cx = (clusters[c][0] + Math.cos(a) * rr + TW) % TW;
      const cy = clusters[c][1] + Math.sin(a) * rr * 0.55;
      const lat = (cy / TH - 0.5) * Math.PI;
      const stretch = 1 / Math.max(0.45, Math.cos(lat));
      const r0 = 3.2 + Math.pow(rnd(), 1.45) * 9.0;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(stretch, 1);
      ctx.filter = 'blur(1.0px)';
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r0);
      g.addColorStop(0.00, 'rgba(34,34,38,0.048)');
      g.addColorStop(0.70, 'rgba(24,24,28,0.060)');
      g.addColorStop(0.905, 'rgba(255,255,255,0.110)');
      g.addColorStop(1.00, 'rgba(255,255,255,0.000)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, r0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
  // a few large craters with real depth (dark bowl, sunlit rim upper-left)
  const heroes = [[0.335, 0.455, 17], [0.395, 0.545, 12], [0.585, 0.640, 21],
                  [0.640, 0.505, 10], [0.245, 0.610, 15], [0.735, 0.360, 14],
                  [0.505, 0.380, 9], [0.690, 0.700, 12], [0.300, 0.360, 8],
                  [0.560, 0.470, 7], [0.680, 0.585, 16], [0.440, 0.700, 10],
                  [0.820, 0.470, 11], [0.150, 0.470, 9]];
  for (let i = 0; i < heroes.length; i++) {
    const cx = heroes[i][0] * TW, cy = heroes[i][1] * TH;
    const lat = (cy / TH - 0.5) * Math.PI;
    const stretch = 1 / Math.max(0.50, Math.cos(lat));
    const r0 = heroes[i][2];
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(stretch, 1);
    ctx.filter = 'blur(0.6px)';
    // floor
    const gf = ctx.createRadialGradient(0, 0, 0, 0, 0, r0 * 0.94);
    gf.addColorStop(0.00, 'rgba(20,20,24,0.190)');
    gf.addColorStop(0.55, 'rgba(26,26,30,0.150)');
    gf.addColorStop(1.00, 'rgba(30,30,34,0.030)');
    ctx.fillStyle = gf;
    ctx.beginPath(); ctx.arc(0, 0, r0 * 0.94, 0, Math.PI * 2); ctx.fill();
    // inner shadow on the far side (light from upper-left)
    const gs = ctx.createRadialGradient(r0 * 0.16, r0 * 0.20, r0 * 0.10, r0 * 0.16, r0 * 0.20, r0 * 0.92);
    gs.addColorStop(0.00, 'rgba(0,0,0,0.10)');
    gs.addColorStop(1.00, 'rgba(0,0,0,0.00)');
    ctx.fillStyle = gs;
    ctx.beginPath(); ctx.arc(0, 0, r0 * 0.94, 0, Math.PI * 2); ctx.fill();
    // sunlit rim
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, r0 * 1.00, 0, Math.PI * 2); ctx.clip();
    const gr = ctx.createRadialGradient(-r0 * 0.14, -r0 * 0.18, r0 * 0.62, -r0 * 0.14, -r0 * 0.18, r0 * 1.06);
    gr.addColorStop(0.00, 'rgba(255,255,255,0.00)');
    gr.addColorStop(0.72, 'rgba(255,255,255,0.34)');
    gr.addColorStop(1.00, 'rgba(255,255,255,0.04)');
    ctx.fillStyle = gr;
    ctx.fillRect(-r0 * 1.2, -r0 * 1.2, r0 * 2.4, r0 * 2.4);
    ctx.restore();
    ctx.restore();
  }
  ctx.restore();
  ctx.filter = 'none';

  const soft = document.createElement('canvas');
  soft.width = TW; soft.height = TH;
  const sctx = soft.getContext('2d');
  sctx.filter = 'blur(0.05px)';
  sctx.drawImage(cv, 0, 0);
  const tex = new THREE.CanvasTexture(soft);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/* ------------------------------------------------------------------ */
/* renderer / scene                                                    */
/* ------------------------------------------------------------------ */
const canvas = document.getElementById('scene');
const button = document.getElementById('toggle');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor(0x000000, 1);

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -500, 500);

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* shared uniforms --------------------------------------------------- */
const U = {
  uNight:   { value: 0 },
  uEclipse: { value: 0 },
  uSpin:    { value: 0 },
  uVortex:  { value: 0 },
  uWarm:    { value: 0 },
  uPush:    { value: 0 },
  uTime:    { value: 0 },
  uRes:     { value: new THREE.Vector2(1, 1) },
  uSun:     { value: new THREE.Vector2(0, 0) },
  uSunR:    { value: 100 },
  uMoonR:   { value: 100 },
  uPillW:   { value: 400 },
  uPillH:   { value: 200 },
  uDpr:     { value: 1 },
  uSunOffset: { value: new THREE.Vector2(0, 0) },
};

/* geometry helpers -------------------------------------------------- */
function quad(w, h) { return new THREE.PlaneGeometry(w, h); }
function setQuad(mesh, w, h) {
  mesh.geometry.dispose();
  mesh.geometry = new THREE.PlaneGeometry(w, h);
}

const VERT_QUAD = `
  varying vec2 vPos;
  void main(){
    vPos = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/* ------------------------------------------------------------------ */
/* sky                                                                 */
/* ------------------------------------------------------------------ */
const skyMat = new THREE.ShaderMaterial({
  uniforms: { uRes: U.uRes, uSun: U.uSun, uSunR: U.uSunR, uNight: U.uNight },
  vertexShader: VERT_QUAD,
  fragmentShader: `
    varying vec2 vPos;
    uniform vec2 uRes;
    uniform vec2 uSun;
    uniform float uSunR;
    uniform float uNight;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    void main(){
      vec2 p = vPos;
      float vy = clamp(p.y / uRes.y + 0.5, 0.0, 1.0);
      float ux = p.x / uRes.x + 0.5;
      vec3 edgeCol = vec3(0.908, 0.904, 0.884);
      vec3 midCol  = vec3(0.966, 0.949, 0.914);
      float gl = exp(-pow(length((vec2(ux, vy) - vec2(0.62, 0.50)) * vec2(1.0 / 0.45, 1.0 / 0.85)), 2.0));
      vec3 day = mix(edgeCol, midCol, clamp(gl, 0.0, 1.0));
      float ds = length(p - uSun);
      day += vec3(0.020, 0.016, 0.006) * exp(-max(0.0, ds - uSunR * 0.7) / (uSunR * 5.2));
      day += vec3(0.014, 0.011, 0.002) * exp(-max(0.0, ds - uSunR * 0.6) / (uSunR * 0.95));
      float vig = length(p / uRes * vec2(1.0, 0.85));
      day *= 1.0 - 0.030 * smoothstep(0.34, 1.0, vig);
      vec3 night = vec3(0.062, 0.077, 0.089) * mix(0.84, 1.14, vy);
      vec3 twilight = vec3(0.315, 0.350, 0.425) * mix(0.92, 1.06, vy);
      vec3 col = uNight < 0.5 ? mix(day, twilight, uNight * 2.0)
                              : mix(twilight, night, (uNight - 0.5) * 2.0);
      col *= 1.0 - 0.10 * smoothstep(0.30, 1.05, length(p / uRes * vec2(1.0, 0.9))) * uNight;
      col += (hash(gl_FragCoord.xy) - 0.5) * 0.004;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
  depthWrite: true,
  depthTest: true,
});
const sky = new THREE.Mesh(quad(1, 1), skyMat);
sky.position.z = -100;
sky.renderOrder = 0;
scene.add(sky);

/* ------------------------------------------------------------------ */
/* track (pill groove)                                                 */
/* ------------------------------------------------------------------ */
const trackMat = new THREE.ShaderMaterial({
  uniforms: {
    uPillW: U.uPillW, uPillH: U.uPillH, uNight: U.uNight,
    uDpr: U.uDpr, uMoonX: { value: 0 }, uSun: U.uSun,
  },
  vertexShader: VERT_QUAD,
  fragmentShader: `
    varying vec2 vPos;
    uniform float uPillW, uPillH, uNight, uDpr, uMoonX;
    uniform vec2 uSun;
    float sdRR(vec2 p, vec2 b, float r){
      vec2 q = abs(p) - b + r;
      return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
    }
    void main(){
      vec2 p = vPos;
      float d = sdRR(p, vec2(uPillW * 0.5, uPillH * 0.5), uPillH * 0.5);
      float aa = mix(2.0, 22.0, uNight);
      float inside = smoothstep(aa * 0.5, -aa * 0.5, d);
      float dd = max(0.0, -d);
      float v = p.y / uPillH + 0.5;

      // ---- day interior
      float ds = length(p - uSun);
      float nearSun = exp(-ds / (uPillH * 0.52));
      vec3 dayIn = mix(vec3(0.972, 0.945, 0.870), vec3(0.992, 0.982, 0.962), nearSun);
      float topShade = exp(-dd / (uPillH * 0.085)) * smoothstep(0.10, 1.0, v);
      dayIn *= 1.0 - 0.125 * topShade;
      dayIn += vec3(0.020, 0.017, 0.008) * exp(-dd / (uPillH * 0.05)) * (1.0 - smoothstep(0.0, 0.60, v));
      dayIn *= 1.0 - 0.055 * exp(-dd / (uPillH * 0.010));

      // ---- night interior
      vec3 nightIn = vec3(0.074, 0.076, 0.086);
      nightIn += vec3(0.030, 0.031, 0.037) * exp(-dd / (uPillH * 0.13)) * smoothstep(0.42, 1.0, v);
      nightIn *= 1.0 - 0.42 * exp(-dd / (uPillH * 0.16)) * smoothstep(0.55, 0.0, v);
      nightIn *= 1.0 - 0.35 * exp(-dd / (uPillH * 0.30)) * smoothstep(0.55, 0.0, v);

      // moon cast shadow, clipped to the pill
      float dmx = (p.x - uMoonX) / (uPillH * 0.60);
      float dmy = (p.y + uPillH * 0.20) / (uPillH * 0.52);
      float dm = length(vec2(dmx, dmy));
      float msh = exp(-pow(max(0.0, dm - 0.62) / 0.46, 2.0)) * 0.34;
      vec3 inner = mix(dayIn, nightIn, pow(uNight, 0.55));
      inner *= 1.0 - msh * mix(1.0, 0.12, uNight);

      // groove line hugging the inner edge
      float gw = max(1.0, uPillH * 0.008);
      float groove = exp(-pow((dd - gw * 2.2) / (gw * 1.35), 2.0)) * mix(0.070, 0.016, uNight) * smoothstep(0.95, 0.10, v);
      // dark lip right at the edge
      float lip = exp(-dd / (gw * 1.9)) * mix(0.032, 0.004, uNight);
      vec3 col = inner + groove - lip;
      col += vec3(0.020, 0.021, 0.026) * exp(-dd / (gw * 2.6)) * smoothstep(0.34, 0.98, v) * uNight;

      // ---- outer drop shadow
      float dOut = max(0.0, d);
      float sh = exp(-dOut / (uPillH * 0.050)) * 0.13;
      float sh2 = exp(-dOut / (uPillH * 0.34)) * 0.026;
      vec3 shadowCol = mix(vec3(0.30, 0.28, 0.26), vec3(0.0), uNight);
      float finalA = inside + (1.0 - inside) * (sh + sh2) * mix(1.0, 0.45, uNight);
      vec3 finalCol = mix(shadowCol, col, inside);
      gl_FragColor = vec4(finalCol, finalA);
    }
  `,
  transparent: true,
  depthWrite: false,
  depthTest: true,
});
const track = new THREE.Mesh(quad(1, 1), trackMat);
track.position.z = -40;
track.renderOrder = 6;
scene.add(track);

/* ------------------------------------------------------------------ */
/* moon shadow (grounding the thumb in the groove)                     */
/* ------------------------------------------------------------------ */
const moonShadowMat = new THREE.ShaderMaterial({
  uniforms: { uMoonR: U.uMoonR, uNight: U.uNight },
  vertexShader: VERT_QUAD,
  fragmentShader: `
    varying vec2 vPos;
    uniform float uMoonR, uNight;
    void main(){
      vec2 p = vPos;
      float r = length(p / vec2(uMoonR * 1.06, uMoonR * 1.02));
      float a = exp(-pow(max(0.0, r - 0.88) / 0.42, 2.0)) * 0.105 * (1.0 - uNight * 0.90);
      a += exp(-pow(max(0.0, r - 1.35) / 0.70, 2.0)) * 0.07 * (1.0 - uNight);
      a *= 1.0 - smoothstep(1.30, 2.00, r);
      gl_FragColor = vec4(vec3(0.135, 0.125, 0.115), a);
    }
  `,
  transparent: true,
  depthWrite: false,
  depthTest: true,
});
const moonShadow = new THREE.Mesh(quad(1, 1), moonShadowMat);
moonShadow.position.z = -30;
moonShadow.renderOrder = 5;
scene.add(moonShadow);

/* ------------------------------------------------------------------ */
/* sun: halo + core                                                    */
/* ------------------------------------------------------------------ */
const haloMat = new THREE.ShaderMaterial({
  uniforms: { uSunR: U.uSunR, uNight: U.uNight, uEclipse: U.uEclipse },
  vertexShader: VERT_QUAD,
  fragmentShader: `
    varying vec2 vPos;
    uniform float uSunR, uNight, uEclipse;
    void main(){
      float r = length(vPos);
      float R = uSunR;
      float half_ = R * 4.5;
      float x = max(0.0, r - R * 0.97);
      float inner = exp(-x / (R * 0.085)) * 0.13;
      float mid   = exp(-x / (R * 0.26))  * 0.115;
      float outer = exp(-x / (R * 0.95))  * 0.045 * (1.0 - uNight * 0.55);
      float h = (inner + mid) * (1.0 - uNight * 0.97) + outer;
      float window = 1.0 - smoothstep(half_ * 0.40, half_ * 0.96, r);
      vec3 warm = mix(vec3(1.0, 0.905, 0.60), vec3(1.0, 0.99, 0.94), clamp(inner * 3.4, 0.0, 1.0));
      vec3 cool = vec3(0.93, 0.95, 1.0);
      vec3 col = mix(warm, cool, uNight * 0.72);
      float inten = 1.0;
      gl_FragColor = vec4(col * h * window * inten, 1.0);
    }
  `,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  depthTest: true,
});
const halo = new THREE.Mesh(quad(1, 1), haloMat);
halo.position.z = -20;
halo.renderOrder = 7;
scene.add(halo);

const sunCoreMat = new THREE.ShaderMaterial({
  uniforms: { uSunR: U.uSunR, uNight: U.uNight, uEclipse: U.uEclipse },
  vertexShader: VERT_QUAD,
  fragmentShader: `
    varying vec2 vPos;
    uniform float uSunR, uNight, uEclipse;
    void main(){
      float r = length(vPos) / uSunR;
      float a = smoothstep(1.005, 0.905, r) * (1.0 - uEclipse);
      vec3 c = mix(vec3(1.0, 1.0, 0.976), vec3(1.0, 0.988, 0.790), smoothstep(0.42, 1.05, r));
      c = mix(c, vec3(1.0, 0.998, 0.972), exp(-pow(r / 0.80, 2.0)) * 0.45);
      c *= (1.0 - 0.030 * smoothstep(0.45, 1.00, r)) * 0.965;
      gl_FragColor = vec4(c, a);
    }
  `,
  transparent: true,
  depthWrite: false,
  depthTest: true,
});
const sunCore = new THREE.Mesh(quad(1, 1), sunCoreMat);
sunCore.position.z = -10;
sunCore.renderOrder = 8;
scene.add(sunCore);

/* ------------------------------------------------------------------ */
/* corona ring (the eclipse rim around the moon)                       */
/* ------------------------------------------------------------------ */
const coronaMat = new THREE.ShaderMaterial({
  uniforms: { uMoonR: U.uMoonR, uSunR: U.uSunR, uEclipse: U.uEclipse, uSunOffset: U.uSunOffset, uNight: U.uNight },
  vertexShader: VERT_QUAD,
  fragmentShader: `
    varying vec2 vPos;
    uniform float uMoonR, uSunR, uEclipse, uNight;
    uniform vec2 uSunOffset;
    void main(){
      float r = length(vPos);
      float w = max(1.05, uMoonR * 0.008);
      float ring = exp(-pow((r - uMoonR * 0.998) / w, 2.0)) * 0.34;
      ring += exp(-pow((r - uMoonR * 1.002) / (w * 2.6), 2.0)) * 0.12;
      float glow = exp(-max(0.0, r - uMoonR) / (uMoonR * 0.34)) * 0.13;
      float lowBias = 0.62 + 0.55 * (0.5 - 0.5 * (vPos.y / uMoonR));
      float ds = length(vPos - uSunOffset);
      float behind = exp(-max(0.0, ds - uSunR * 0.86) / (uSunR * 0.46));
      float a = (ring + glow) * behind * uEclipse * lowBias;
      gl_FragColor = vec4(vec3(1.0, 0.898, 0.772) * a, 1.0);
    }
  `,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  depthTest: true,
});
const corona = new THREE.Mesh(quad(1, 1), coronaMat);
corona.position.z = 10;
corona.renderOrder = 9;
scene.add(corona);

/* ------------------------------------------------------------------ */
/* moon                                                                */
/* ------------------------------------------------------------------ */
const moonTex = makeMoonTexture();
const moonMat = new THREE.ShaderMaterial({
  uniforms: {
    uTex: { value: moonTex },
    uLight: { value: new THREE.Vector3(0.52, 0.46, 0.72).normalize() },
    uNight: { value: 0 },
    uRim: { value: 0 },
  },
  vertexShader: `
    varying vec3 vN;
    varying vec2 vUv;
    void main(){
      vUv = uv;
      vN = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    varying vec3 vN;
    varying vec2 vUv;
    uniform sampler2D uTex;
    uniform vec3 uLight;
    uniform float uNight, uRim;
    void main(){
      vec3 N = normalize(vN);
      vec3 V = vec3(0.0, 0.0, 1.0);
      vec3 alb = texture2D(uTex, vUv).rgb;
      float ndl = dot(N, uLight);
      float diff = pow(clamp(ndl * 0.5 + 0.5, 0.0, 1.0), 1.45);
      float amb = mix(0.715, 0.062, uNight);
      float dstr = mix(0.610, 0.030, uNight);
      vec3 col = alb * (amb + diff * dstr);
      float ndv = clamp(dot(N, V), 0.0, 1.0);
      col *= mix(0.795, 1.0, pow(ndv, 0.52));
      vec3 R = reflect(-uLight, N);
      float spec = pow(clamp(dot(R, V), 0.0, 1.0), 26.0);
      col += vec3(0.020, 0.020, 0.019) * spec * (1.0 - uNight);
      float rim = pow(1.0 - ndv, 4.2);
      col += vec3(0.92, 0.94, 1.0) * rim * uRim;
      col = mix(col, col * vec3(0.88, 0.95, 1.07), uNight);
      col += vec3(0.30, 0.32, 0.36) * pow(1.0 - ndv, 9.0) * uNight * 0.10;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
  depthWrite: true,
  depthTest: true,
});
const moon = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), moonMat);
moon.position.z = 0;
moon.renderOrder = 1;
scene.add(moon);

/* ------------------------------------------------------------------ */
/* static stars                                                        */
/* ------------------------------------------------------------------ */
function buildStars(count) {
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const seed = new Float32Array(count);
  const col = new Float32Array(count * 3);
  const stk = new Float32Array(count);
  const ang = new Float32Array(count);
  const rnd = mulberry32(99117);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = rnd() - 0.5;
    pos[i * 3 + 1] = rnd() - 0.5;
    pos[i * 3 + 2] = 0;
    const m = Math.pow(rnd(), 3.4);
    size[i] = 0.45 + m * 6.2;
    seed[i] = rnd();
    stk[i] = 0.0;
    ang[i] = -1.05 + (rnd() - 0.5) * 0.55;
    if (stk[i] > 0) size[i] = 6.0 + rnd() * 16.0;
    const warm = rnd();
    const base = 0.42 + 0.58 * Math.pow(rnd(), 1.6);
    col[i * 3] = base * lerp(1.0, 0.95, warm);
    col[i * 3 + 1] = base * lerp(1.0, 0.97, warm);
    col[i * 3 + 2] = base * lerp(1.0, 0.88, warm);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aStreak', new THREE.BufferAttribute(stk, 1));
  g.setAttribute('aAng', new THREE.BufferAttribute(ang, 1));
  return g;
}
const starMat = new THREE.ShaderMaterial({
  uniforms: { uRes: U.uRes, uNight: U.uNight, uTime: U.uTime, uDpr: U.uDpr },
  vertexShader: `
    attribute float aSize;
    attribute float aSeed;
    attribute vec3 aColor;
    attribute float aStreak;
    attribute float aAng;
    uniform vec2 uRes;
    uniform float uDpr, uTime;
    varying vec3 vC;
    varying float vA;
    varying float vS;
    varying float vAng;
    void main(){
      vC = aColor; vS = aStreak; vAng = aAng;
      vec2 p = position.xy * uRes;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
      float tw = 0.78 + 0.22 * sin(uTime * (0.5 + aSeed * 1.6) + aSeed * 40.0);
      vA = tw * (1.0 - aStreak * 0.35);
      gl_PointSize = aSize * uDpr * (1.0 + aSeed * 0.25) * 0.88;
    }
  `,
  fragmentShader: `
    varying vec3 vC;
    varying float vA;
    varying float vS;
    varying float vAng;
    uniform float uNight;
    void main(){
      vec2 q = gl_PointCoord - 0.5;
      float c = cos(vAng), sn = sin(vAng);
      vec2 qq = vec2(c * q.x + sn * q.y, -sn * q.x + c * q.y);
      qq.y *= mix(1.0, 5.5, vS);
      float r = length(qq) * 2.0;
      float a = exp(-pow(r / 0.42, 2.0));
      a += exp(-pow(r / 0.90, 2.0)) * 0.26;
      a *= mix(1.0, 0.85, vS);
      gl_FragColor = vec4(vC * a * vA * uNight * 1.12, 1.0);
    }
  `,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  depthTest: true,
});
const stars = new THREE.Points(buildStars(430), starMat);
stars.position.z = -60;
stars.renderOrder = 2;
scene.add(stars);

/* ------------------------------------------------------------------ */
/* star-trail vortex                                                   */
/* ------------------------------------------------------------------ */
const COOL = [[1.00, 0.34, 0.55], [0.96, 0.24, 0.62], [0.74, 0.42, 1.00], [0.52, 0.48, 1.00], [0.92, 0.46, 0.78], [1.00, 0.55, 0.72]];
const WARM = [[1.00, 0.62, 0.26], [1.00, 0.80, 0.42], [1.00, 0.44, 0.22], [1.00, 0.90, 0.62], [1.00, 0.34, 0.30], [1.00, 0.55, 0.52], [0.98, 0.72, 0.66]];

function buildVortex(count, innerR, outerR) {
  const segs = 9;
  const verts = (segs + 1) * 2;
  const tri = segs * 6;
  const pos = new Float32Array(count * verts * 3);
  const aT = new Float32Array(count * verts);
  const aR = new Float32Array(count * verts);
  const cA = new Float32Array(count * verts * 3);
  const cB = new Float32Array(count * verts * 3);
  const seed = new Float32Array(count * verts);
  const idx = new Uint32Array(count * tri);
  const rnd = mulberry32(4242);
  const unit = innerR / 100;
  let vp = 0, ip = 0;
  for (let i = 0; i < count; i++) {
    const rr = innerR + (outerR - innerR) * Math.pow(rnd(), 1.70);
    const arm = (i % 3) * (Math.PI * 2 / 3);
    const onArm = rnd() < 0.93;
    const a0 = onArm
      ? arm + 2.35 * Math.log(rr / innerR) + (rnd() - 0.5) * 0.80
      : rnd() * Math.PI * 2;
    const lenPx = (7 + Math.pow(rnd(), 1.75) * 62) * unit * (0.70 + 0.60 * (rr / outerR));
    const kRad = (rnd() - 0.5) * 1.35;
    const arc = lenPx / Math.max(rr, 1.0);
    const w = (0.65 + rnd() * 1.55) * unit;
    const s = rnd();
    const rn = clamp((rr - innerR) / (outerR - innerR), 0, 1);
    const ca = COOL[(rnd() * COOL.length) | 0];
    const cb = WARM[(rnd() * WARM.length) | 0];
    const base = vp;
    for (let k = 0; k <= segs; k++) {
      const t = k / segs;
      const ang = a0 + arc * t;
      const rr2 = rr + kRad * lenPx * t;
      const ca2 = Math.cos(ang), sa2 = Math.sin(ang);
      const px = ca2 * rr2, py = sa2 * rr2;
      const hw = w * 0.5 * (1.0 - 0.62 * t);
      for (let side = 0; side < 2; side++) {
        const sgn = side === 0 ? 1 : -1;
        pos[vp * 3] = px + ca2 * hw * sgn;
        pos[vp * 3 + 1] = py + sa2 * hw * sgn;
        pos[vp * 3 + 2] = 0;
        aT[vp] = t;
        aR[vp] = rn;
        seed[vp] = s;
        cA[vp * 3] = ca[0]; cA[vp * 3 + 1] = ca[1]; cA[vp * 3 + 2] = ca[2];
        cB[vp * 3] = cb[0]; cB[vp * 3 + 1] = cb[1]; cB[vp * 3 + 2] = cb[2];
        vp++;
      }
    }
    for (let k = 0; k < segs; k++) {
      const a = base + k * 2, b = a + 1, c = a + 2, d = a + 3;
      idx[ip++] = a; idx[ip++] = b; idx[ip++] = c;
      idx[ip++] = b; idx[ip++] = d; idx[ip++] = c;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aT', new THREE.BufferAttribute(aT, 1));
  g.setAttribute('aR', new THREE.BufferAttribute(aR, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.setAttribute('aCool', new THREE.BufferAttribute(cA, 3));
  g.setAttribute('aWarm', new THREE.BufferAttribute(cB, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

const vortexMat = new THREE.ShaderMaterial({
  uniforms: {
    uSpin: U.uSpin, uVortex: U.uVortex, uWarm: U.uWarm, uPush: U.uPush, uMoonR: U.uMoonR,
  },
  vertexShader: `
    attribute float aT;
    attribute float aR;
    attribute float aSeed;
    attribute vec3 aCool;
    attribute vec3 aWarm;
    uniform float uSpin, uPush, uMoonR;
    varying float vT;
    varying float vR;
    varying float vSeed;
    varying vec3 vCool;
    varying vec3 vWarm;
    void main(){
      vec2 p = position.xy;
      float r = length(p);
      r *= 1.0 + uPush * (0.10 + 0.55 * aSeed);
      float ang = atan(p.y, p.x) + uSpin;
      vec2 q = vec2(cos(ang), sin(ang)) * r;
      vT = aT; vR = aR; vSeed = aSeed;
      vCool = aCool; vWarm = aWarm;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 0.0, 1.0);
    }
  `,
  fragmentShader: `
    varying float vT;
    varying float vR;
    varying float vSeed;
    varying vec3 vCool;
    varying vec3 vWarm;
    uniform float uVortex, uWarm;
    void main(){
      float taper = smoothstep(0.0, 0.05, vT) * (1.0 - 0.72 * vT);
      vec3 c = mix(vCool, vWarm, clamp(uWarm * 1.35 + 0.42, 0.0, 1.0));
      float radial = smoothstep(0.0, 0.07, vR) * mix(1.0, 0.30, pow(vR, 0.95));
      float b = 0.35 + 0.65 * vSeed;
      gl_FragColor = vec4(c * taper * uVortex * b * radial * 0.52, 1.0);
    }
  `,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  depthTest: true,
  side: THREE.DoubleSide,
});
let vortexGeo = buildVortex(30000, 110, 500);
const vortex = new THREE.Mesh(vortexGeo, vortexMat);
vortex.position.z = -35;
vortex.renderOrder = 3;
scene.add(vortex);

/* ------------------------------------------------------------------ */
/* layout                                                              */
/* ------------------------------------------------------------------ */
const L = { pillW: 0, pillH: 0, moonR: 0, sunR: 0, dayX: 0, nightX: 0, sunX: 0, y: 0 };
let W = 1, H = 1;

function layout() {
  W = Math.max(1, window.innerWidth);
  H = Math.max(1, window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  U.uDpr.value = dpr;
  U.uRes.value.set(W, H);
  camera.left = -W / 2; camera.right = W / 2; camera.top = H / 2; camera.bottom = -H / 2;
  camera.updateProjectionMatrix();

  const pillH = clamp(Math.min(H * 0.395, (W * 0.86) / 2.0), 92, 380);
  const pillW = pillH * 2.00;
  L.pillH = pillH; L.pillW = pillW;
  L.moonR = pillH * 0.472;
  L.sunR = pillH * 0.472;
  L.dayX = -pillH * 0.635;
  L.sunX = pillH * 0.615;
  L.nightX = L.sunX;
  L.y = 0;

  U.uPillW.value = pillW;
  U.uPillH.value = pillH;
  U.uMoonR.value = L.moonR;
  U.uSunR.value = L.sunR;
  U.uSun.value.set(L.sunX, L.y);

  setQuad(sky, W * 1.2, H * 1.2);
  setQuad(track, pillW * 1.75, pillH * 2.5);
  track.position.set(0, L.y, -40);

  moon.scale.setScalar(L.moonR);
  setQuad(moonShadow, L.moonR * 4.2, L.moonR * 4.2);

  setQuad(halo, L.sunR * 9.0, L.sunR * 9.0);
  halo.position.set(L.sunX, L.y, -20);
  setQuad(sunCore, L.sunR * 2.1, L.sunR * 2.1);
  sunCore.position.set(L.sunX, L.y, -10);
  setQuad(corona, L.moonR * 4.4, L.moonR * 4.4);

  // accessible button sits exactly on the pill
  const pad = Math.max(0, (44 - pillH) / 2);
  button.style.left = ((W - pillW) / 2) + 'px';
  button.style.top = ((H - pillH) / 2) + 'px';
  button.style.width = pillW + 'px';
  button.style.height = pillH + 'px';

  vortex.geometry.dispose();
  vortexGeo = buildVortex(16000, L.moonR * 1.02, L.moonR * 4.6);
  vortex.geometry = vortexGeo;

  applyState();
}

/* ------------------------------------------------------------------ */
/* state machine                                                       */
/* ------------------------------------------------------------------ */
const S = {
  night: false,
  animating: false,
  from: 0, to: 0, t: 1,
  dur: reduced ? 0.5 : 2.3,
  spin: 0,
};

function setNight(v, animate) {
  v = !!v;
  const target = v ? 1 : 0;
  if (target === S.to && !S.animating && Math.abs(S.t - 1) < 1e-6) {
    // already there
  }
  S.night = v;
  button.setAttribute('aria-checked', v ? 'true' : 'false');
  button.setAttribute('aria-label', v ? 'Night mode, on' : 'Night mode, off');
  document.documentElement.dataset.theme = v ? 'night' : 'day';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', v ? '#0d1114' : '#f1efe9');
  try { localStorage.setItem('dnt-theme', v ? 'night' : 'day'); } catch (e) {}
  if (animate && !reduced) {
    S.from = S.to; // start from wherever we are now
    S.to = target;
    S.t = 0;
    S.animating = true;
  } else {
    S.from = target; S.to = target; S.t = 1; S.animating = false;
    applyState();
  }
}

function applyState() {
  const t = S.t;
  const from = S.from, to = S.to;
  const moving = S.animating;
  const peak = moving ? smoothstep(0.0, 0.26, t) * (1.0 - smoothstep(0.42, 0.95, t)) : 0;

  // night factor for sky / track / stars
  const nf = moving ? lerp(from, to, smoothstep(0.0, 0.36, t)) : to;
  U.uNight.value = nf;

  // moon travel
  const travel = moving ? easeInOutCubic(clamp(t / 0.42, 0, 1)) : 1;
  const x0 = from === 0 ? L.dayX : L.nightX;
  const x1 = to === 0 ? L.dayX : L.nightX;
  const moonX = lerp(x0, x1, travel);
  moon.position.set(moonX, L.y, 0);
  vortex.position.x = moonX;
  trackMat.uniforms.uMoonX.value = moonX;
  moonShadow.position.set(moonX, L.y - L.moonR * 0.20, -30);
  corona.position.set(moonX, L.y, 10);

  const dist = Math.abs(moonX - L.sunX);
  const cover = clamp((L.moonR + L.sunR - dist) / (L.moonR + L.sunR), 0, 1);
  U.uEclipse.value = Math.pow(cover, 1.7);
  U.uSunOffset.value.set(L.sunX - moonX, 0);

  // moon lighting
  const moonNight = smoothstep(0.35, 0.92, nf);
  moonMat.uniforms.uNight.value = moonNight;
  moonMat.uniforms.uRim.value = moonNight * 0.16 + Math.pow(cover, 2.0) * 0.10 + (1 - moonNight) * 0.14;

  // vortex
  const steady = 0.0;
  U.uVortex.value = steady + 0.72 * peak;
  if (moving) {
    if (to === 1) U.uWarm.value = 1.0 - smoothstep(0.30, 0.80, t);
    else U.uWarm.value = 0.30 + 0.70 * smoothstep(0.0, 0.25, t);
    U.uPush.value = to === 0 ? 1.1 * Math.pow(peak, 1.3) : 0;
  } else {
    U.uWarm.value = to === 1 ? 0.0 : 0.6;
    U.uPush.value = 0;
  }

  // spin speed handled in the loop
  U.uSpin.value = S.spin;
}

/* ------------------------------------------------------------------ */
/* loop                                                                */
/* ------------------------------------------------------------------ */
const clock = new THREE.Clock();
let last = 0;

function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  const now = clock.elapsedTime;
  U.uTime.value = now;

  if (S.animating) {
    S.t = Math.min(1, S.t + dt / S.dur);
    if (S.t >= 1) { S.animating = false; }
  }

  const peak = S.animating ? Math.sin(Math.PI * clamp(S.t, 0, 1)) : 0;
  const speed = reduced ? 0 : (0.035 + 1.9 * Math.pow(peak, 1.2));
  S.spin -= speed * dt;

  applyState();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* ------------------------------------------------------------------ */
/* input                                                               */
/* ------------------------------------------------------------------ */
let downX = 0, downY = 0, downT = 0, swiped = false;
button.addEventListener('pointerdown', e => {
  downX = e.clientX; downY = e.clientY; downT = performance.now(); swiped = false;
});
button.addEventListener('pointerup', e => {
  const dx = e.clientX - downX, dy = e.clientY - downY;
  if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy)) swiped = true;
});
button.addEventListener('click', e => {
  if (swiped) { swiped = false; return; }
  setNight(!S.night, true);
});
button.addEventListener('keydown', e => {
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setNight(!S.night, true); }
});

window.addEventListener('resize', () => layout());
window.addEventListener('orientationchange', () => setTimeout(layout, 120));

/* ------------------------------------------------------------------ */
/* boot                                                                */
/* ------------------------------------------------------------------ */
let startNight = false;
try {
  const saved = localStorage.getItem('dnt-theme');
  if (saved === 'night') startNight = true;
  else if (saved === 'day') startNight = false;
  else startNight = window.matchMedia('(prefers-color-scheme: dark)').matches;
} catch (e) {
  startNight = window.matchMedia('(prefers-color-scheme: dark)').matches;
}

const params = new URLSearchParams(location.search);
const dbg = params.get('d');
if (dbg) {
  if (dbg === 'day') startNight = false;
  if (dbg === 'night') startNight = true;
}

layout();
setNight(startNight, false);

if (dbg === 'in' || dbg === 'out') {
  const t = parseFloat(params.get('t') || '0.5');
  S.from = dbg === 'in' ? 0 : 1;
  S.to = dbg === 'in' ? 1 : 0;
  S.t = t;
  S.animating = true;
  S.spin = -0.9;
  // freeze: render a single state without advancing
  window.__freeze = true;
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = (cb) => 0;
  applyState();
  renderer.render(scene, camera);
  window.__ready = true;
} else {
  requestAnimationFrame(frame);
  window.__ready = true;
}
window.__setNight = setNight;
import * as THREE from './three.module.min.js';

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* value noise ------------------------------------------------------- */
function hash3(x, y, z) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  const x00 = lerp(c(0, 0, 0), c(1, 0, 0), u);
  const x10 = lerp(c(0, 1, 0), c(1, 1, 0), u);
  const x01 = lerp(c(0, 0, 1), c(1, 0, 1), u);
  const x11 = lerp(c(0, 1, 1), c(1, 1, 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w);
}
function fbm(x, y, z, oct) {
  let a = 0.5, f = 1, s = 0, norm = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, z * f); norm += a; f *= 2.03; a *= 0.5; }
  return s / norm;
}

/* ------------------------------------------------------------------ */
/* moon texture                                                        */
/* ------------------------------------------------------------------ */
function makeMoonTexture() {
  const TW = 1024, TH = 512;
  const cv = document.createElement('canvas');
  cv.width = TW; cv.height = TH;
  const ctx = cv.getContext('2d');

  // low frequency albedo: maria + regolith
  const NW = 256, NH = 128;
  const nc = document.createElement('canvas');
  nc.width = NW; nc.height = NH;
  const nctx = nc.getContext('2d');
  const img = nctx.createImageData(NW, NH);
  for (let y = 0; y < NH; y++) {
    for (let x = 0; x < NW; x++) {
      const lon = (x + 0.5) / NW * Math.PI * 2;
      const lat = ((y + 0.5) / NH - 0.5) * Math.PI;
      const dx = Math.cos(lat) * Math.cos(lon);
      const dy = Math.sin(lat);
      const dz = Math.cos(lat) * Math.sin(lon);
      const n1 = fbm(dx * 2.6 + 3.1, dy * 2.6, dz * 2.6, 4);
      const maria = fbm(dx * 1.35 - 7.3, dy * 1.35 + 2.2, dz * 1.35, 3);
      const fine = fbm(dx * 11.0, dy * 11.0, dz * 11.0, 2);
      let v = 0.720 + (n1 - 0.5) * 0.27 + (fine - 0.5) * 0.075;
      const m = smoothstep(0.44, 0.63, maria);
      v -= 0.200 * m;
      v = clamp(v, 0, 1);
      const g = Math.round(v * 255);
      const i = (y * NW + x) * 4;
      img.data[i] = g;
      img.data[i + 1] = g;
      img.data[i + 2] = Math.round(g * 0.995);
      img.data[i + 3] = 255;
    }
  }
  nctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(nc, 0, 0, TW, TH);

  // craters
  const rnd = mulberry32(20260822);
  ctx.save();
  for (let i = 0; i < 900; i++) {
    const cx = rnd() * TW;
    const cy = TH * 0.05 + rnd() * TH * 0.90;
    const lat = (cy / TH - 0.5) * Math.PI;
    const stretch = 1 / Math.max(0.42, Math.cos(lat));
    const r0 = 0.8 + Math.pow(rnd(), 4.6) * 21;
    const r = r0 * stretch;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(stretch, 1);
    ctx.filter = `blur(${Math.min(2.2, 0.5 + r0 * 0.05).toFixed(2)}px)`;

    // bowl
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r0);
    g.addColorStop(0.00, 'rgba(40,40,42,0.055)');
    g.addColorStop(0.58, 'rgba(36,36,38,0.075)');
    g.addColorStop(0.84, 'rgba(14,14,16,0.060)');
    g.addColorStop(0.93, 'rgba(255,255,255,0.34)');
    g.addColorStop(1.00, 'rgba(255,255,255,0.00)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r0, 0, Math.PI * 2); ctx.fill();

    // sunlit inner wall (light from the right)
    const g2 = ctx.createRadialGradient(r0 * 0.35, -r0 * 0.28, 0, r0 * 0.35, -r0 * 0.28, r0 * 0.9);
    g2.addColorStop(0, 'rgba(255,255,255,0.13)');
    g2.addColorStop(1, 'rgba(255,255,255,0.00)');
    ctx.fillStyle = g2;
    ctx.beginPath(); ctx.arc(0, 0, r0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // a few ray craters
  for (let i = 0; i < 4; i++) {
    const cx = TW * (0.12 + rnd() * 0.76);
    const cy = TH * (0.25 + rnd() * 0.5);
    const r = 3 + rnd() * 5;
    ctx.filter = 'blur(0.6px)';
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 3.2);
    g.addColorStop(0, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.28)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r * 3.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.filter = 'none';

  const soft = document.createElement('canvas');
  soft.width = TW; soft.height = TH;
  const sctx = soft.getContext('2d');
  sctx.filter = 'blur(0.05px)';
  sctx.drawImage(cv, 0, 0);
  const tex = new THREE.CanvasTexture(soft);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/* ------------------------------------------------------------------ */
/* renderer / scene                                                    */
/* ------------------------------------------------------------------ */
const canvas = document.getElementById('scene');
const button = document.getElementById('toggle');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor(0x000000, 1);

const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -500, 500);

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* shared uniforms --------------------------------------------------- */
const U = {
  uNight:   { value: 0 },
  uEclipse: { value: 0 },
  uSpin:    { value: 0 },
  uVortex:  { value: 0 },
  uWarm:    { value: 0 },
  uPush:    { value: 0 },
  uTime:    { value: 0 },
  uRes:     { value: new THREE.Vector2(1, 1) },
  uSun:     { value: new THREE.Vector2(0, 0) },
  uSunR:    { value: 100 },
  uMoonR:   { value: 100 },
  uPillW:   { value: 400 },
  uPillH:   { value: 200 },
  uDpr:     { value: 1 },
  uSunOffset: { value: new THREE.Vector2(0, 0) },
};

/* geometry helpers -------------------------------------------------- */
function quad(w, h) { return new THREE.PlaneGeometry(w, h); }
function setQuad(mesh, w, h) {
  mesh.geometry.dispose();
  mesh.geometry = new THREE.PlaneGeometry(w, h);
}

const VERT_QUAD = `
  varying vec2 vPos;
  void main(){
    vPos = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/* ------------------------------------------------------------------ */
/* sky                                                                 */
/* ------------------------------------------------------------------ */
const skyMat = new THREE.ShaderMaterial({
  uniforms: { uRes: U.uRes, uSun: U.uSun, uSunR: U.uSunR, uNight: U.uNight },
  vertexShader: VERT_QUAD,
  fragmentShader: `
    varying vec2 vPos;
    uniform vec2 uRes;
    uniform vec2 uSun;
    uniform float uSunR;
    uniform float uNight;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    void main(){
      vec2 p = vPos;
      float vy = clamp(p.y / uRes.y + 0.5, 0.0, 1.0);
      float ux = p.x / uRes.x + 0.5;
      vec3 dayBot = vec3(0.918, 0.896, 0.852);
      vec3 dayTop = vec3(0.906, 0.886, 0.844);
      vec3 day = mix(dayBot, dayTop, pow(vy, 0.85));
      // sun light falling across the whole page (reference ramps 226 -> 250 l->r)
      day *= 1.0 + 0.075 * smoothstep(-0.05, 1.0, ux);
      float ds = length(p - uSun);
      day += vec3(0.062, 0.052, 0.018) * exp(-max(0.0, ds - uSunR * 0.7) / (uSunR * 5.2));
      day += vec3(0.030, 0.024, 0.004) * exp(-max(0.0, ds - uSunR * 0.6) / (uSunR * 0.95));
      float vig = length(p / uRes * vec2(1.0, 0.85));
      day *= 1.0 - 0.030 * smoothstep(0.34, 1.0, vig);
      vec3 night = vec3(0.050, 0.064, 0.078) * mix(0.84, 1.14, vy);
      vec3 twilight = vec3(0.315, 0.350, 0.425) * mix(0.92, 1.06, vy);
      vec3 col = uNight < 0.5 ? mix(day, twilight, uNight * 2.0)
                              : mix(twilight, night, (uNight - 0.5) * 2.0);
      col *= 1.0 - 0.10 * smoothstep(0.30, 1.05, length(p / uRes * vec2(1.0, 0.9))) * uNight;
      col += (hash(gl_FragCoord.xy) - 0.5) * 0.004;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
  depthWrite: true,
  depthTest: true,
});
const sky = new THREE.Mesh(quad(1, 1), skyMat);
sky.position.z = -100;
sky.renderOrder = 0;
scene.add(sky);

/* ------------------------------------------------------------------ */
/* track (pill groove)                                                 */
/* ------------------------------------------------------------------ */
const trackMat = new THREE.ShaderMaterial({
  uniforms: {
    uPillW: U.uPillW, uPillH: U.uPillH, uNight: U.uNight,
    uDpr: U.uDpr, uMoonX: { value: 0 }, uSun: U.uSun,
  },
  vertexShader: VERT_QUAD,
  fragmentShader: `
    varying vec2 vPos;
    uniform float uPillW, uPillH, uNight, uDpr, uMoonX;
    uniform vec2 uSun;
    float sdRR(vec2 p, vec2 b, float r){
      vec2 q = abs(p) - b + r;
      return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
    }
    void main(){
      vec2 p = vPos;
      float d = sdRR(p, vec2(uPillW * 0.5, uPillH * 0.5), uPillH * 0.5);
      float aa = mix(2.0, 22.0, uNight);
      float inside = smoothstep(aa * 0.5, -aa * 0.5, d);
      float dd = max(0.0, -d);
      float v = p.y / uPillH + 0.5;

      // ---- day interior
      float ds = length(p - uSun);
      float nearSun = exp(-ds / (uPillH * 0.52));
      vec3 dayIn = mix(vec3(0.951, 0.921, 0.868), vec3(0.986, 0.976, 0.958), nearSun);
      float topShade = exp(-dd / (uPillH * 0.085)) * smoothstep(0.10, 1.0, v);
      dayIn *= 1.0 - 0.125 * topShade;
      dayIn += vec3(0.020, 0.017, 0.008) * exp(-dd / (uPillH * 0.05)) * (1.0 - smoothstep(0.0, 0.60, v));
      dayIn *= 1.0 - 0.055 * exp(-dd / (uPillH * 0.010));

      // ---- night interior
      vec3 nightIn = vec3(0.047, 0.055, 0.066);
      nightIn += vec3(0.016, 0.017, 0.021) * exp(-dd / (uPillH * 0.10)) * (1.0 - smoothstep(0.25, 1.0, v));
      nightIn += vec3(0.026, 0.027, 0.032) * exp(-dd / (uPillH * 0.020)) * smoothstep(0.40, 1.0, v);
      nightIn *= 1.0 - 0.35 * exp(-dd / (uPillH * 0.30)) * smoothstep(0.55, 0.0, v);

      // moon cast shadow, clipped to the pill
      float dmx = (p.x - uMoonX) / (uPillH * 0.60);
      float dmy = (p.y + uPillH * 0.20) / (uPillH * 0.52);
      float dm = length(vec2(dmx, dmy));
      float msh = exp(-pow(max(0.0, dm - 0.62) / 0.46, 2.0)) * 0.46;
      vec3 inner = mix(dayIn, nightIn, pow(uNight, 0.55));
      inner *= 1.0 - msh * mix(1.0, 0.12, uNight);

      // groove line hugging the inner edge
      float gw = max(1.0, uPillH * 0.008);
      float groove = exp(-pow((dd - gw * 2.2) / (gw * 1.35), 2.0)) * mix(0.070, 0.016, uNight) * smoothstep(0.95, 0.10, v);
      // dark lip right at the edge
      float lip = exp(-dd / (gw * 1.9)) * mix(0.032, 0.004, uNight);
      vec3 col = inner + groove - lip;

      // ---- outer drop shadow
      float dOut = max(0.0, d);
      float sh = exp(-dOut / (uPillH * 0.050)) * 0.13;
      float sh2 = exp(-dOut / (uPillH * 0.34)) * 0.026;
      vec3 shadowCol = mix(vec3(0.30, 0.28, 0.26), vec3(0.0), uNight);
      float finalA = inside + (1.0 - inside) * (sh + sh2) * mix(1.0, 0.45, uNight);
      vec3 finalCol = mix(shadowCol, col, inside);
      gl_FragColor = vec4(finalCol, finalA);
    }
  `,
  transparent: true,
  depthWrite: false,
  depthTest: true,
});
const track = new THREE.Mesh(quad(1, 1), trackMat);
track.position.z = -40;
track.renderOrder = 6;
scene.add(track);

/* ------------------------------------------------------------------ */
/* moon shadow (grounding the thumb in the groove)                     */
/* ------------------------------------------------------------------ */
const moonShadowMat = new THREE.ShaderMaterial({
  uniforms: { uMoonR: U.uMoonR, uNight: U.uNight },
  vertexShader: VERT_QUAD,
  fragmentShader: `
    varying vec2 vPos;
    uniform float uMoonR, uNight;
    void main(){
      vec2 p = vPos;
      float r = length(p / vec2(uMoonR * 1.06, uMoonR * 1.02));
      float a = exp(-pow(max(0.0, r - 0.55) / 0.42, 2.0)) * 0.30 * (1.0 - uNight * 0.90);
      a += exp(-pow(max(0.0, r - 1.35) / 0.70, 2.0)) * 0.07 * (1.0 - uNight);
      a *= 1.0 - smoothstep(1.30, 2.00, r);
      gl_FragColor = vec4(vec3(0.135, 0.125, 0.115), a);
    }
  `,
  transparent: true,
  depthWrite: false,
  depthTest: true,
});
const moonShadow = new THREE.Mesh(quad(1, 1), moonShadowMat);
moonShadow.position.z = -30;
moonShadow.renderOrder = 5;
scene.add(moonShadow);

/* ------------------------------------------------------------------ */
/* sun: halo + core                                                    */
/* ------------------------------------------------------------------ */
const haloMat = new THREE.ShaderMaterial({
  uniforms: { uSunR: U.uSunR, uNight: U.uNight, uEclipse: U.uEclipse },
  vertexShader: VERT_QUAD,
  fragmentShader: `
    varying vec2 vPos;
    uniform float uSunR, uNight, uEclipse;
    void main(){
      float r = length(vPos);
      float R = uSunR;
      float half_ = R * 4.5;
      float x = max(0.0, r - R * 0.97);
      float inner = exp(-x / (R * 0.050)) * 0.24;
      float mid   = exp(-x / (R * 0.26))  * 0.115;
      float outer = exp(-x / (R * 1.55))  * 0.085;
      float h = (inner + mid) * (1.0 - uNight * 0.97) + outer;
      float window = 1.0 - smoothstep(half_ * 0.40, half_ * 0.96, r);
      vec3 warm = mix(vec3(1.0, 0.905, 0.60), vec3(1.0, 0.99, 0.94), clamp(inner * 3.4, 0.0, 1.0));
      vec3 cool = vec3(0.93, 0.95, 1.0);
      vec3 col = mix(warm, cool, uNight * 0.72);
      float inten = 1.0;
      gl_FragColor = vec4(col * h * window * inten, 1.0);
    }
  `,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  depthTest: true,
});
const halo = new THREE.Mesh(quad(1, 1), haloMat);
halo.position.z = -20;
halo.renderOrder = 7;
scene.add(halo);

const sunCoreMat = new THREE.ShaderMaterial({
  uniforms: { uSunR: U.uSunR, uNight: U.uNight, uEclipse: U.uEclipse },
  vertexShader: VERT_QUAD,
  fragmentShader: `
    varying vec2 vPos;
    uniform float uSunR, uNight, uEclipse;
    void main(){
      float r = length(vPos) / uSunR;
      float a = smoothstep(1.035, 0.955, r) * (1.0 - uEclipse);
      vec3 c = mix(vec3(1.0, 1.0, 0.972), vec3(1.0, 0.992, 0.700), smoothstep(0.25, 1.0, r));
      c = mix(c, vec3(1.0, 1.0, 0.985), exp(-pow(r / 0.72, 2.0)) * 0.70);
      c *= 1.0 - 0.030 * smoothstep(0.90, 1.02, r);
      gl_FragColor = vec4(c, a);
    }
  `,
  transparent: true,
  depthWrite: false,
  depthTest: true,
});
const sunCore = new THREE.Mesh(quad(1, 1), sunCoreMat);
sunCore.position.z = -10;
sunCore.renderOrder = 8;
scene.add(sunCore);

/* ------------------------------------------------------------------ */
/* corona ring (the eclipse rim around the moon)                       */
/* ------------------------------------------------------------------ */
const coronaMat = new THREE.ShaderMaterial({
  uniforms: { uMoonR: U.uMoonR, uSunR: U.uSunR, uEclipse: U.uEclipse, uSunOffset: U.uSunOffset, uNight: U.uNight },
  vertexShader: VERT_QUAD,
  fragmentShader: `
    varying vec2 vPos;
    uniform float uMoonR, uSunR, uEclipse, uNight;
    uniform vec2 uSunOffset;
    void main(){
      float r = length(vPos);
      float w = max(1.2, uMoonR * 0.010);
      float ring = exp(-pow((r - uMoonR * 0.998) / w, 2.0)) * 0.50;
      ring += exp(-pow((r - uMoonR * 1.002) / (w * 3.4), 2.0)) * 0.24;
      float glow = exp(-max(0.0, r - uMoonR) / (uMoonR * 0.60)) * 0.30;
      float lowBias = 0.80 + 0.35 * (0.5 - 0.5 * (vPos.y / uMoonR));
      float ds = length(vPos - uSunOffset);
      float behind = exp(-max(0.0, ds - uSunR * 0.86) / (uSunR * 0.46));
      float a = (ring + glow) * behind * uEclipse * lowBias;
      gl_FragColor = vec4(vec3(1.0, 0.928, 0.812) * a, 1.0);
    }
  `,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  depthTest: true,
});
const corona = new THREE.Mesh(quad(1, 1), coronaMat);
corona.position.z = 10;
corona.renderOrder = 9;
scene.add(corona);

/* ------------------------------------------------------------------ */
/* moon                                                                */
/* ------------------------------------------------------------------ */
const moonTex = makeMoonTexture();
const moonMat = new THREE.ShaderMaterial({
  uniforms: {
    uTex: { value: moonTex },
    uLight: { value: new THREE.Vector3(0.74, 0.30, 0.60).normalize() },
    uNight: { value: 0 },
    uRim: { value: 0 },
  },
  vertexShader: `
    varying vec3 vN;
    varying vec2 vUv;
    void main(){
      vUv = uv;
      vN = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    varying vec3 vN;
    varying vec2 vUv;
    uniform sampler2D uTex;
    uniform vec3 uLight;
    uniform float uNight, uRim;
    void main(){
      vec3 N = normalize(vN);
      vec3 V = vec3(0.0, 0.0, 1.0);
      vec3 alb = texture2D(uTex, vUv).rgb;
      float ndl = dot(N, uLight);
      float diff = pow(clamp(ndl * 0.5 + 0.5, 0.0, 1.0), 1.45);
      float amb = mix(0.790, 0.082, uNight);
      float dstr = mix(0.430, 0.045, uNight);
      vec3 col = alb * (amb + diff * dstr);
      float ndv = clamp(dot(N, V), 0.0, 1.0);
      col *= mix(0.86, 1.0, pow(ndv, 0.38));
      vec3 R = reflect(-uLight, N);
      float spec = pow(clamp(dot(R, V), 0.0, 1.0), 26.0);
      col += vec3(0.020, 0.020, 0.019) * spec * (1.0 - uNight);
      float rim = pow(1.0 - ndv, 4.2);
      col += vec3(0.92, 0.94, 1.0) * rim * uRim;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
  depthWrite: true,
  depthTest: true,
});
const moon = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), moonMat);
moon.position.z = 0;
moon.renderOrder = 1;
scene.add(moon);

/* ------------------------------------------------------------------ */
/* static stars                                                        */
/* ------------------------------------------------------------------ */
function buildStars(count) {
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const seed = new Float32Array(count);
  const col = new Float32Array(count * 3);
  const stk = new Float32Array(count);
  const ang = new Float32Array(count);
  const rnd = mulberry32(99117);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = rnd() - 0.5;
    pos[i * 3 + 1] = rnd() - 0.5;
    pos[i * 3 + 2] = 0;
    const m = Math.pow(rnd(), 2.1);
    size[i] = 0.55 + m * 4.4;
    seed[i] = rnd();
    stk[i] = 0.0;
    ang[i] = -1.05 + (rnd() - 0.5) * 0.55;
    if (stk[i] > 0) size[i] = 6.0 + rnd() * 16.0;
    const warm = rnd();
    const base = 0.55 + 0.45 * rnd();
    col[i * 3] = base * lerp(1.0, 0.95, warm);
    col[i * 3 + 1] = base * lerp(1.0, 0.97, warm);
    col[i * 3 + 2] = base * lerp(1.0, 0.88, warm);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aStreak', new THREE.BufferAttribute(stk, 1));
  g.setAttribute('aAng', new THREE.BufferAttribute(ang, 1));
  return g;
}
const starMat = new THREE.ShaderMaterial({
  uniforms: { uRes: U.uRes, uNight: U.uNight, uTime: U.uTime, uDpr: U.uDpr },
  vertexShader: `
    attribute float aSize;
    attribute float aSeed;
    attribute vec3 aColor;
    attribute float aStreak;
    attribute float aAng;
    uniform vec2 uRes;
    uniform float uDpr, uTime;
    varying vec3 vC;
    varying float vA;
    varying float vS;
    varying float vAng;
    void main(){
      vC = aColor; vS = aStreak; vAng = aAng;
      vec2 p = position.xy * uRes;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
      float tw = 0.78 + 0.22 * sin(uTime * (0.5 + aSeed * 1.6) + aSeed * 40.0);
      vA = tw * (1.0 - aStreak * 0.35);
      gl_PointSize = aSize * uDpr * (1.0 + aSeed * 0.25);
    }
  `,
  fragmentShader: `
    varying vec3 vC;
    varying float vA;
    varying float vS;
    varying float vAng;
    uniform float uNight;
    void main(){
      vec2 q = gl_PointCoord - 0.5;
      float c = cos(vAng), sn = sin(vAng);
      vec2 qq = vec2(c * q.x + sn * q.y, -sn * q.x + c * q.y);
      qq.y *= mix(1.0, 5.5, vS);
      float r = length(qq) * 2.0;
      float a = exp(-pow(r / 0.42, 2.0));
      a += exp(-pow(r / 0.95, 2.0)) * 0.18;
      a *= mix(1.0, 0.85, vS);
      gl_FragColor = vec4(vC * a * vA * uNight * (1.1 + vS * 0.0 + 0.35), 1.0);
    }
  `,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  depthTest: true,
});
const stars = new THREE.Points(buildStars(900), starMat);
stars.position.z = -60;
stars.renderOrder = 2;
scene.add(stars);

/* ------------------------------------------------------------------ */
/* star-trail vortex                                                   */
/* ------------------------------------------------------------------ */
const COOL = [[1.00, 0.34, 0.55], [0.96, 0.24, 0.62], [0.74, 0.42, 1.00], [0.52, 0.48, 1.00], [0.92, 0.46, 0.78], [1.00, 0.55, 0.72]];
const WARM = [[1.00, 0.62, 0.26], [1.00, 0.80, 0.42], [1.00, 0.44, 0.22], [1.00, 0.90, 0.62], [1.00, 0.34, 0.30], [1.00, 0.55, 0.52], [0.98, 0.72, 0.66]];

function buildVortex(count, innerR, outerR) {
  const segs = 9;
  const verts = (segs + 1) * 2;
  const tri = segs * 6;
  const pos = new Float32Array(count * verts * 3);
  const aT = new Float32Array(count * verts);
  const aR = new Float32Array(count * verts);
  const cA = new Float32Array(count * verts * 3);
  const cB = new Float32Array(count * verts * 3);
  const seed = new Float32Array(count * verts);
  const idx = new Uint32Array(count * tri);
  const rnd = mulberry32(4242);
  const unit = innerR / 100;
  let vp = 0, ip = 0;
  for (let i = 0; i < count; i++) {
    const rr = innerR + (outerR - innerR) * Math.pow(rnd(), 2.15);
    const arm = (i % 3) * (Math.PI * 2 / 3);
    const onArm = rnd() < 0.86;
    const a0 = onArm
      ? arm + 2.35 * Math.log(rr / innerR) + (rnd() - 0.5) * 1.15
      : rnd() * Math.PI * 2;
    const lenPx = (6 + Math.pow(rnd(), 1.9) * 46) * unit * (0.70 + 0.60 * (rr / outerR));
    const kRad = (rnd() - 0.5) * 1.35;
    const arc = lenPx / Math.max(rr, 1.0);
    const w = (1.0 + rnd() * 2.9) * unit;
    const s = rnd();
    const rn = clamp((rr - innerR) / (outerR - innerR), 0, 1);
    const ca = COOL[(rnd() * COOL.length) | 0];
    const cb = WARM[(rnd() * WARM.length) | 0];
    const base = vp;
    for (let k = 0; k <= segs; k++) {
      const t = k / segs;
      const ang = a0 + arc * t;
      const rr2 = rr + kRad * lenPx * t;
      const ca2 = Math.cos(ang), sa2 = Math.sin(ang);
      const px = ca2 * rr2, py = sa2 * rr2;
      const hw = w * 0.5 * (1.0 - 0.62 * t);
      for (let side = 0; side < 2; side++) {
        const sgn = side === 0 ? 1 : -1;
        pos[vp * 3] = px + ca2 * hw * sgn;
        pos[vp * 3 + 1] = py + sa2 * hw * sgn;
        pos[vp * 3 + 2] = 0;
        aT[vp] = t;
        aR[vp] = rn;
        seed[vp] = s;
        cA[vp * 3] = ca[0]; cA[vp * 3 + 1] = ca[1]; cA[vp * 3 + 2] = ca[2];
        cB[vp * 3] = cb[0]; cB[vp * 3 + 1] = cb[1]; cB[vp * 3 + 2] = cb[2];
        vp++;
      }
    }
    for (let k = 0; k < segs; k++) {
      const a = base + k * 2, b = a + 1, c = a + 2, d = a + 3;
      idx[ip++] = a; idx[ip++] = b; idx[ip++] = c;
      idx[ip++] = b; idx[ip++] = d; idx[ip++] = c;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aT', new THREE.BufferAttribute(aT, 1));
  g.setAttribute('aR', new THREE.BufferAttribute(aR, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.setAttribute('aCool', new THREE.BufferAttribute(cA, 3));
  g.setAttribute('aWarm', new THREE.BufferAttribute(cB, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

const vortexMat = new THREE.ShaderMaterial({
  uniforms: {
    uSpin: U.uSpin, uVortex: U.uVortex, uWarm: U.uWarm, uPush: U.uPush, uMoonR: U.uMoonR,
  },
  vertexShader: `
    attribute float aT;
    attribute float aR;
    attribute float aSeed;
    attribute vec3 aCool;
    attribute vec3 aWarm;
    uniform float uSpin, uPush, uMoonR;
    varying float vT;
    varying float vR;
    varying float vSeed;
    varying vec3 vCool;
    varying vec3 vWarm;
    void main(){
      vec2 p = position.xy;
      float r = length(p);
      r *= 1.0 + uPush * (0.10 + 0.55 * aSeed);
      float ang = atan(p.y, p.x) + uSpin;
      vec2 q = vec2(cos(ang), sin(ang)) * r;
      vT = aT; vR = aR; vSeed = aSeed;
      vCool = aCool; vWarm = aWarm;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 0.0, 1.0);
    }
  `,
  fragmentShader: `
    varying float vT;
    varying float vR;
    varying float vSeed;
    varying vec3 vCool;
    varying vec3 vWarm;
    uniform float uVortex, uWarm;
    void main(){
      float taper = smoothstep(0.0, 0.05, vT) * (1.0 - 0.72 * vT);
      vec3 c = mix(vCool, vWarm, uWarm);
      float radial = mix(1.15, 0.16, pow(vR, 1.35));
      float b = 0.40 + 0.60 * vSeed;
      gl_FragColor = vec4(c * taper * uVortex * b * radial, 1.0);
    }
  `,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  depthTest: true,
  side: THREE.DoubleSide,
});
let vortexGeo = buildVortex(16000, 110, 500);
const vortex = new THREE.Mesh(vortexGeo, vortexMat);
vortex.position.z = -50;
vortex.renderOrder = 3;
scene.add(vortex);

/* ------------------------------------------------------------------ */
/* layout                                                              */
/* ------------------------------------------------------------------ */
const L = { pillW: 0, pillH: 0, moonR: 0, sunR: 0, dayX: 0, nightX: 0, sunX: 0, y: 0 };
let W = 1, H = 1;

function layout() {
  W = Math.max(1, window.innerWidth);
  H = Math.max(1, window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  U.uDpr.value = dpr;
  U.uRes.value.set(W, H);
  camera.left = -W / 2; camera.right = W / 2; camera.top = H / 2; camera.bottom = -H / 2;
  camera.updateProjectionMatrix();

  const pillH = clamp(Math.min(H * 0.335, W * 0.340), 92, 330);
  const pillW = pillH * 2.60;
  L.pillH = pillH; L.pillW = pillW;
  L.moonR = pillH * 0.520;
  L.sunR = pillH * 0.498;
  L.dayX = -pillW * 0.5 + L.moonR * 0.975;
  L.sunX = pillH * 0.755;
  L.nightX = L.sunX;
  L.y = 0;

  U.uPillW.value = pillW;
  U.uPillH.value = pillH;
  U.uMoonR.value = L.moonR;
  U.uSunR.value = L.sunR;
  U.uSun.value.set(L.sunX, L.y);

  setQuad(sky, W * 1.2, H * 1.2);
  setQuad(track, pillW * 1.75, pillH * 2.5);
  track.position.set(0, L.y, -40);

  moon.scale.setScalar(L.moonR);
  setQuad(moonShadow, L.moonR * 4.2, L.moonR * 4.2);

  setQuad(halo, L.sunR * 9.0, L.sunR * 9.0);
  halo.position.set(L.sunX, L.y, -20);
  setQuad(sunCore, L.sunR * 2.1, L.sunR * 2.1);
  sunCore.position.set(L.sunX, L.y, -10);
  setQuad(corona, L.moonR * 4.4, L.moonR * 4.4);

  // accessible button sits exactly on the pill
  const pad = Math.max(0, (44 - pillH) / 2);
  button.style.left = ((W - pillW) / 2) + 'px';
  button.style.top = ((H - pillH) / 2) + 'px';
  button.style.width = pillW + 'px';
  button.style.height = pillH + 'px';

  vortex.geometry.dispose();
  vortexGeo = buildVortex(16000, L.moonR * 1.02, L.moonR * 4.6);
  vortex.geometry = vortexGeo;

  applyState();
}

/* ------------------------------------------------------------------ */
/* state machine                                                       */
/* ------------------------------------------------------------------ */
const S = {
  night: false,
  animating: false,
  from: 0, to: 0, t: 1,
  dur: reduced ? 0.5 : 2.3,
  spin: 0,
};

function setNight(v, animate) {
  v = !!v;
  const target = v ? 1 : 0;
  if (target === S.to && !S.animating && Math.abs(S.t - 1) < 1e-6) {
    // already there
  }
  S.night = v;
  button.setAttribute('aria-checked', v ? 'true' : 'false');
  button.setAttribute('aria-label', v ? 'Night mode, on' : 'Night mode, off');
  document.documentElement.dataset.theme = v ? 'night' : 'day';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', v ? '#0d1114' : '#f1efe9');
  try { localStorage.setItem('dnt-theme', v ? 'night' : 'day'); } catch (e) {}
  if (animate && !reduced) {
    S.from = S.to; // start from wherever we are now
    S.to = target;
    S.t = 0;
    S.animating = true;
  } else {
    S.from = target; S.to = target; S.t = 1; S.animating = false;
    applyState();
  }
}

function applyState() {
  const t = S.t;
  const from = S.from, to = S.to;
  const moving = S.animating;
  const peak = moving ? smoothstep(0.0, 0.26, t) * (1.0 - smoothstep(0.42, 0.95, t)) : 0;

  // night factor for sky / track / stars
  const nf = moving ? lerp(from, to, smoothstep(0.0, 0.36, t)) : to;
  U.uNight.value = nf;

  // moon travel
  const travel = moving ? easeInOutCubic(clamp(t / 0.42, 0, 1)) : 1;
  const x0 = from === 0 ? L.dayX : L.nightX;
  const x1 = to === 0 ? L.dayX : L.nightX;
  const moonX = lerp(x0, x1, travel);
  moon.position.set(moonX, L.y, 0);
  vortex.position.x = moonX;
  trackMat.uniforms.uMoonX.value = moonX;
  moonShadow.position.set(moonX, L.y - L.moonR * 0.20, -30);
  corona.position.set(moonX, L.y, 10);

  const dist = Math.abs(moonX - L.sunX);
  const cover = clamp((L.moonR + L.sunR - dist) / (L.moonR + L.sunR), 0, 1);
  U.uEclipse.value = Math.pow(cover, 1.7);
  U.uSunOffset.value.set(L.sunX - moonX, 0);

  // moon lighting
  const moonNight = smoothstep(0.35, 0.92, nf);
  moonMat.uniforms.uNight.value = moonNight;
  moonMat.uniforms.uRim.value = moonNight * 0.16 + Math.pow(cover, 2.0) * 0.10 + (1 - moonNight) * 0.14;

  // vortex
  const steady = 0.0;
  U.uVortex.value = steady + 0.72 * peak;
  if (moving) {
    if (to === 1) U.uWarm.value = 1.0 - smoothstep(0.30, 0.80, t);
    else U.uWarm.value = 0.30 + 0.70 * smoothstep(0.0, 0.25, t);
    U.uPush.value = to === 0 ? 1.1 * Math.pow(peak, 1.3) : 0;
  } else {
    U.uWarm.value = to === 1 ? 0.0 : 0.6;
    U.uPush.value = 0;
  }

  // spin speed handled in the loop
  U.uSpin.value = S.spin;
}

/* ------------------------------------------------------------------ */
/* loop                                                                */
/* ------------------------------------------------------------------ */
const clock = new THREE.Clock();
let last = 0;

function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  const now = clock.elapsedTime;
  U.uTime.value = now;

  if (S.animating) {
    S.t = Math.min(1, S.t + dt / S.dur);
    if (S.t >= 1) { S.animating = false; }
  }

  const peak = S.animating ? Math.sin(Math.PI * clamp(S.t, 0, 1)) : 0;
  const speed = reduced ? 0 : (0.035 + 1.9 * Math.pow(peak, 1.2));
  S.spin -= speed * dt;

  applyState();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* ------------------------------------------------------------------ */
/* input                                                               */
/* ------------------------------------------------------------------ */
let downX = 0, downY = 0, downT = 0, swiped = false;
button.addEventListener('pointerdown', e => {
  downX = e.clientX; downY = e.clientY; downT = performance.now(); swiped = false;
});
button.addEventListener('pointerup', e => {
  const dx = e.clientX - downX, dy = e.clientY - downY;
  if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy)) swiped = true;
});
button.addEventListener('click', e => {
  if (swiped) { swiped = false; return; }
  setNight(!S.night, true);
});
button.addEventListener('keydown', e => {
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setNight(!S.night, true); }
});

window.addEventListener('resize', () => layout());
window.addEventListener('orientationchange', () => setTimeout(layout, 120));

/* ------------------------------------------------------------------ */
/* boot                                                                */
/* ------------------------------------------------------------------ */
let startNight = false;
try {
  const saved = localStorage.getItem('dnt-theme');
  if (saved === 'night') startNight = true;
  else if (saved === 'day') startNight = false;
  else startNight = window.matchMedia('(prefers-color-scheme: dark)').matches;
} catch (e) {
  startNight = window.matchMedia('(prefers-color-scheme: dark)').matches;
}

const params = new URLSearchParams(location.search);
const dbg = params.get('d');
if (dbg) {
  if (dbg === 'day') startNight = false;
  if (dbg === 'night') startNight = true;
}

layout();
setNight(startNight, false);

if (dbg === 'in' || dbg === 'out') {
  const t = parseFloat(params.get('t') || '0.5');
  S.from = dbg === 'in' ? 0 : 1;
  S.to = dbg === 'in' ? 1 : 0;
  S.t = t;
  S.animating = true;
  S.spin = -0.9;
  // freeze: render a single state without advancing
  window.__freeze = true;
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = (cb) => 0;
  applyState();
  renderer.render(scene, camera);
  window.__ready = true;
} else {
  requestAnimationFrame(frame);
  window.__ready = true;
}
window.__setNight = setNight;
