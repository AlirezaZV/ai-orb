/*!
 * ai-orb.js · v1.0.0
 * A glowing 3D voice-assistant orb as a dependency-free Web Component (WebGL).
 *
 *   <script type="module" src="./ai-orb.js"></script>
 *   <ai-orb theme="auto"></ai-orb>
 *
 *   orb.wake('listening')   // screen-edge glow → condenses into the sphere
 *   orb.state = 'thinking'  // 'idle' | 'listening' | 'thinking' | 'speaking'
 *   orb.sleep()             // sphere → ring → back out to the edges → gone
 *   orb.setLevel(0.6)       // drive it with a real audio level (null = simulated)
 *
 * UI only: while listening/speaking the audio level is simulated unless you
 * feed real values with setLevel().
 */

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2  uRes;
uniform float uDpr;
uniform float uTime;
uniform vec2  uC;        // orb centre (device px, GL coords)
uniform float uR;        // orb radius (device px)
uniform mat3  uRot;      // liquid rotation
uniform vec3  uBlob;     // liquid blob offset
uniform vec3  uPal0;
uniform vec3  uPal1;
uniform vec3  uPal2;
uniform vec3  uPal3;
uniform float uDark;     // 0 light → 1 dark
uniform float uWarp;     // liquid turbulence
uniform float uTwist;    // vortex (thinking)
uniform float uWob;      // silhouette wobble (voice)
uniform float uGlow;     // aura strength
uniform float uHue;      // palette shift
uniform float uBright;
uniform float uThink;
uniform float uComet;
uniform float uListen;
uniform float uRipple;
uniform float uLevel;   // voice level 0–1
uniform float uOrb;      // orb visibility
uniform float uEdge;     // wake glow strength
uniform float uMorph;    // 0 = screen edges, 1 = orb rim
uniform float uReveal;   // edge glow sweep-in
uniform float uFlash;
uniform float uRefl;
uniform float uFloor;    // floor height in orb units
uniform int   uSteps;

const float PI  = 3.14159265;
const float TAU = 6.28318531;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// cyclic 4-stop palette
vec3 pal(float s) {
  s = fract(s) * 4.0;
  vec3 c = mix(uPal0, uPal1, smoothstep(0.0, 1.0, s));
  c = mix(c, uPal2, smoothstep(1.0, 2.0, s));
  c = mix(c, uPal3, smoothstep(2.0, 3.0, s));
  return mix(c, uPal0, smoothstep(3.0, 4.0, s));
}

// soft, slowly churning blob of liquid light inside the sphere
float fluid(vec3 q, out float sc) {
  vec3 w = uRot * (q - uBlob);
  float tw = uTwist * w.y * 2.4;
  float cs = cos(tw);
  float sn = sin(tw);
  w.xz = mat2(cs, -sn, sn, cs) * w.xz;
  w += uWarp * 0.50 * sin(w.yzx * 1.9 + vec3(0.0, 1.7, 3.1) + uTime * vec3(0.63, 0.51, 0.72));
  w += uWarp * 0.25 * sin(w.zxy * 3.1 + vec3(2.1, 0.3, 4.2) - uTime * vec3(0.41, 0.69, 0.37));
  float d = length(w) - 0.58;
  sc = dot(mix(w, q, 0.5), vec3(-0.30, -0.92, 0.24)) * 0.62 + 0.30;
  return 1.0 - smoothstep(-0.24, 0.20, d);
}

// march the refracted ray through the sphere
// x = colour coordinate, y = mean depth (z), z = mean height (y), w = coverage
vec4 volume(vec3 ro, vec3 rd, float len, int steps, float jit) {
  float dt = len / float(steps);
  float t = dt * jit;
  float T = 1.0;
  float wsum = 0.0;
  vec3 agg = vec3(0.0);
  for (int i = 0; i < 24; i++) {
    if (i >= steps) break;
    vec3 q = ro + rd * t;
    float sc;
    float a = clamp(fluid(q, sc) * dt * 2.8, 0.0, 1.0);
    float w = a * T;
    agg += w * vec3(sc, q.z, q.y);
    wsum += w;
    T *= 1.0 - a;
    if (T < 0.02) break;
    t += dt;
  }
  return vec4(agg / max(wsum, 1e-4), 1.0 - T);
}

// the glass sphere, premultiplied rgba. p in orb units (radius 1)
vec4 orbBody(vec2 p, int steps, float soft, float jit, float spec, float refl) {
  float ang = atan(p.y, p.x + 1e-6);
  float wob = uWob * (0.6 * sin(3.0 * ang + uTime * 5.3) + 0.4 * sin(5.0 * ang - uTime * 3.9));
  vec2 pn = p / (1.0 + wob);
  float r2 = dot(pn, pn);
  float cover = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, sqrt(r2));
  if (cover <= 0.0) return vec4(0.0);
  float z = sqrt(max(1.0 - r2, 0.0));
  vec3 n = normalize(vec3(pn, z));
  vec3 rd = refract(vec3(0.0, 0.0, -1.0), n, 0.76);
  float len = max(-2.0 * dot(n, rd), 0.05);
  vec4 v = volume(n, rd, len, steps, jit);
  float cov = v.w;
  float depth = clamp(0.5 - 0.5 * v.y, 0.0, 1.0);
  vec3 fc = pal(clamp(v.x + uHue, 0.0, 0.76)) * (0.86 + 0.28 * (0.5 + 0.5 * v.z)) * uBright;

  float rim = 1.0 - z;
  float fres = rim * rim * rim;
  float frost = pow(rim, 1.6);
  vec3 irid = 0.5 + 0.5 * cos(TAU * (fres * 0.8 + ang * 0.159 + uTime * 0.05 + vec3(0.0, 0.33, 0.67)));
  vec3 tint = pal(0.38 - 0.3 * pn.y + uHue);

  // light: milky frosted glass holding coloured liquid
  vec3 milk = vec3(1.0, 0.996, 1.0);
  vec3 lc = mix(milk, mix(fc, milk, depth * 0.35), cov);
  lc = mix(lc, milk, frost * 0.5);
  lc = mix(lc, mix(milk, irid, 0.45), fres * 0.45);

  // dark: smoked glass, emissive liquid, luminous rim
  vec3 glass = vec3(0.035, 0.03, 0.075) + 0.07 * tint;
  vec3 dc = mix(glass, fc * (1.0 - depth * 0.45) * 1.35, cov);
  dc += (mix(tint, irid, 0.45) * fres * 1.15 + vec3(0.92, 0.94, 1.0) * pow(rim, 8.0) * 0.6) * (1.0 - 0.75 * refl);

  vec3 col = mix(lc, dc, uDark);
  vec2 hp = pn - vec2(-0.36, 0.44);
  float hl = pow(max(dot(n, normalize(vec3(-0.55, 0.7, 0.55))), 0.0), 60.0) * 0.4
           + exp(-dot(hp, hp) * 9.0) * 0.06;
  col += hl * spec * mix(0.5, 1.0, uDark);
  // in the floor reflection mostly the liquid shows, not the glass
  float alpha = mix(0.97, 0.92, uDark) * cover * mix(1.0, 0.25 + 0.75 * cov, refl);
  return vec4(col * alpha, alpha);
}

// light theme: tinted "over" glow · dark theme: additive light
void addGlow(inout vec4 C, vec3 col, float amt) {
  amt = clamp(amt, 0.0, 1.0);
  vec4 lightC = vec4(col * amt, amt) + C * (1.0 - amt);
  vec4 darkC = vec4(C.rgb + col * amt, C.a);
  C = mix(lightC, darkC, uDark);
}

float smax(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return max(a, b) + h * h * k * 0.25;
}

// rounded box distance with a softened inner ridge (no creases in the glow)
float sdRoundBox(vec2 p, vec2 b, float r, float k) {
  vec2 q = abs(p) - b + r;
  return min(smax(q.x, q.y, k), 0.0) + length(max(q, 0.0)) - r;
}

void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 p = (fc - uC) / uR;
  float r = length(p);
  float ang = atan(p.y, p.x + 1e-6);
  float jit = hash12(fc);
  float inBox = 1.0 - smoothstep(1.9, 2.45, r);
  vec4 C = vec4(0.0);

  if (uOrb > 0.001) {
    // mirror image on the floor
    if (uRefl > 0.001 && p.y < uFloor) {
      float dy = uFloor - p.y;
      if (dy < 1.3 && abs(p.x) < 1.3) {
        vec4 rc = orbBody(vec2(p.x, uFloor + dy * 1.7), 8, 0.22, jit, 0.3, 1.0);
        C = rc * (exp(-dy * 2.4) * smoothstep(0.0, 0.1, dy) * uRefl);
      }
    }
    float outside = max(r - 1.0, 0.0);
    vec3 auraC = pal(0.36 - 0.3 * p.y / max(r, 1e-3) + uHue + 0.05 * sin(uTime * 0.6 + ang));
    // pool of light on the floor (dark)
    float fy = (p.y - uFloor) * 5.0;
    addGlow(C, pal(0.55 + uHue), exp(-(p.x * p.x * 1.1 + fy * fy)) * uDark * uGlow * 0.3);
    // aura + soft rim bloom
    addGlow(C, auraC, exp(-outside * mix(3.4, 2.1, uDark)) * uGlow * mix(0.16, 0.5, uDark) * inBox);
    addGlow(C, mix(vec3(1.0), auraC, uDark * 0.7), exp(-outside * 18.0) * mix(0.7, 0.35, uDark));

    // listening: rings of light drawn in towards the sphere
    if (uListen > 0.001) {
      float rip = 0.0;
      for (int i = 0; i < 3; i++) {
        float ph = fract(uRipple + float(i) / 3.0);
        float rr = 1.06 + 0.75 * (1.0 - ph);
        float fade = smoothstep(0.0, 0.45, ph) * (1.0 - smoothstep(0.8, 1.0, ph));
        float x = (r - rr) / (0.012 + 0.035 * (1.0 - ph));
        rip += exp(-x * x) * fade;
      }
      rip *= uListen * (0.35 + 0.9 * uLevel);
      addGlow(C, pal(0.1 + uHue + 0.06 * sin(ang * 2.0 + uTime)), rip * mix(0.16, 0.32, uDark));
    }

    // thinking: two comets orbiting the rim
    if (uThink > 0.001) {
      float x = (r - 1.065) / 0.035;
      float s1 = mod(uComet - ang + PI, TAU) - PI;
      float s2 = mod(uComet - ang, TAU) - PI;
      float c1 = s1 > 0.0 ? exp(-s1 * 1.6) : exp(-s1 * s1 * 30.0);
      float c2 = s2 > 0.0 ? exp(-s2 * 2.2) : exp(-s2 * s2 * 30.0);
      float com = exp(-x * x) * (c1 + 0.5 * c2) + exp(-x * x * 0.4) * 0.1;
      addGlow(C, pal(0.48 + uHue + 0.1 * sin(uTime + ang)), com * uThink * mix(0.6, 0.9, uDark));
    }

    if (r < 1.2) {
      vec4 b = orbBody(p, uSteps, 1.3 / uR + 0.004, jit, 1.0, 0.0);
      C = b + C * (1.0 - b.a);
    }
    C *= uOrb;
  }

  // bloom when the sphere materialises
  if (uFlash > 0.001) {
    addGlow(C, mix(vec3(1.0), pal(0.3 + uHue), 0.35), exp(-r * r * 0.8) * inBox * uFlash * 0.9);
  }

  // wake glow: hugs the screen edges, then condenses into the orb's rim
  if (uEdge > 0.001) {
    vec2 c0 = uRes * 0.5;
    float m = uMorph;
    vec2 cc = mix(c0, uC, m);
    vec2 hh = mix(uRes * 0.5 - 1.5 * uDpr, vec2(uR), m);
    float cr = mix(26.0 * uDpr, min(hh.x, hh.y), smoothstep(0.1, 0.8, m));
    float soft = mix(64.0, 22.0, m) * uDpr;
    vec2 q = fc - cc;
    float d = sdRoundBox(q, hh, cr, soft * 1.2);
    float a2 = atan(q.y, q.x + 1e-6);
    float wv = 1.0 + (1.0 - m) * 0.3 * sin(a2 * 3.0 + uTime * 2.2) * sin(a2 * 2.0 - uTime * 1.4 + 1.3);
    float g = exp(-abs(d) / soft) * 0.75 * wv
            + exp(-abs(d) / (mix(4.0, 2.6, m) * uDpr)) * 0.95;
    vec2 qb = fc - c0;
    float lim = uReveal * (PI + 0.7);
    g *= 1.0 - smoothstep(lim - 0.7, lim, abs(atan(qb.x, -qb.y + 1e-6)));
    addGlow(C, pal(a2 / TAU + uTime * 0.16), g * uEdge * mix(0.9, 1.0, uDark));
  }

  float any = step(0.0005, C.a + C.r + C.g + C.b);
  C.rgb += (hash12(fc + 19.7) - 0.5) * (1.5 / 255.0) * any;
  C = clamp(C, 0.0, 1.0);
  C.a = max(C.a, max(C.r, max(C.g, C.b)));
  gl_FragColor = C;
}
`;

const STATES = ['sleeping', 'idle', 'listening', 'thinking', 'speaking'];
const AWAKE = ['idle', 'listening', 'thinking', 'speaking'];

// Per-mode look. Values ease towards the active mode's targets every frame.
const MODES = {
  idle:      { scale: 1.00, warp: 0.30, spin: 0.22, twist: 0.00, glow: 0.55, hue:  0.00, bright: 1.00, think: 0, listen: 0, speak: 0, bob: 1.00 },
  listening: { scale: 1.05, warp: 0.34, spin: 0.34, twist: 0.00, glow: 0.85, hue: -0.07, bright: 1.05, think: 0, listen: 1, speak: 0, bob: 0.60 },
  thinking:  { scale: 0.94, warp: 0.46, spin: 1.35, twist: 1.00, glow: 0.62, hue:  0.12, bright: 0.98, think: 1, listen: 0, speak: 0, bob: 0.35 },
  speaking:  { scale: 1.00, warp: 0.32, spin: 0.55, twist: 0.15, glow: 0.78, hue: -0.02, bright: 1.06, think: 0, listen: 0, speak: 1, bob: 0.50 },
};
const MODE_KEYS = Object.keys(MODES.idle);

const QUALITY = {
  auto:   { maxPr: 2,   steps: 20 },
  high:   { maxPr: 2,   steps: 22 },
  medium: { maxPr: 1.5, steps: 16 },
  low:    { maxPr: 1,   steps: 11 },
};

const DEFAULT_COLORS = '#25e2f4 #3d7ff8 #8a4df6 #e341d6';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);
const ease = {
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inQuad: (t) => t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
};

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let s = m[1];
  if (s.length === 3) s = s.replace(/./g, (c) => c + c);
  const n = parseInt(s, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// 1–n hex colours → exactly 4 palette stops
function parseColors(value) {
  let list = String(value || '').split(/[\s,]+/).filter(Boolean).map(hexToRgb).filter(Boolean);
  if (!list.length) list = DEFAULT_COLORS.split(' ').map(hexToRgb);
  if (list.length === 1) return [list[0], list[0], list[0], list[0]];
  const out = [];
  for (let i = 0; i < 4; i++) {
    const f = (i / 3) * (list.length - 1);
    const a = list[Math.floor(f)], b = list[Math.min(Math.ceil(f), list.length - 1)], k = f - Math.floor(f);
    out.push([0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * k));
  }
  return out;
}

function mul3(a, b) {
  const r = new Array(9);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  }
  return r;
}

// Ry · Rx · Rz, written column-major into `out`
function rotation(out, ay, ax, az) {
  const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax), cz = Math.cos(az), sz = Math.sin(az);
  const m = mul3(mul3([cy, 0, sy, 0, 1, 0, -sy, 0, cy], [1, 0, 0, 0, cx, -sx, 0, sx, cx]), [cz, -sz, 0, sz, cz, 0, 0, 0, 1]);
  out[0] = m[0]; out[1] = m[3]; out[2] = m[6];
  out[3] = m[1]; out[4] = m[4]; out[5] = m[7];
  out[6] = m[2]; out[7] = m[5]; out[8] = m[8];
  return out;
}

// Speech-like loudness envelope: syllables, short gaps, pauses.
class FakeVoice {
  constructor(o) { this.o = o; this.reset(); }
  reset() { this.v = 0; this.goal = 0; this.timer = 0; this.talk = true; this.burst = rand(1.2, 2.6); }
  next(dt) {
    const o = this.o;
    if (o.bursty) {
      this.burst -= dt;
      if (this.burst <= 0) {
        this.talk = !this.talk;
        this.burst = this.talk ? rand(1.2, 3.0) : rand(0.7, 1.8);
        this.timer = 0;
      }
    }
    this.timer -= dt;
    if (this.timer <= 0) {
      if (!this.talk || Math.random() < o.pause) { this.goal = rand(0, 0.05); this.timer = rand(0.09, 0.32); }
      else { this.goal = rand(o.min, o.max); this.timer = rand(0.06, 0.17); }
    }
    this.v += (this.goal - this.v) * (1 - Math.exp(-dt * (this.goal > this.v ? 32 : 10)));
    return this.v;
  }
}

// Damped spring used for the orb's scale (gives the pop on wake).
class Spring {
  constructor(x) { this.x = x; this.v = 0; this.target = x; }
  step(dt) {
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (170 * (this.target - this.x) - 17 * this.v) * h;
      this.x += this.v * h;
    }
  }
}

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    console.warn('[ai-orb] shader compile failed:\n' + gl.getShaderInfoLog(s));
    return null;
  }
  return s;
}

const STYLE = `
:host {
  --ai-orb-bg-light: linear-gradient(180deg, #fdfcff 0%, #f7f2fe 36%, #efe6fb 66%, #e7dbf7 100%);
  --ai-orb-bg-dark: radial-gradient(120% 85% at 50% 38%, #1b1640 0%, #0f0d22 52%, #07060e 100%);
  display: block;
  position: relative;
  overflow: hidden;
  min-height: 280px;
  isolation: isolate;
}
:host([hidden]) { display: none; }
.bg { position: absolute; inset: 0; pointer-events: none; }
.light { background: var(--ai-orb-bg-light); }
.dark { background: var(--ai-orb-bg-dark); opacity: 0; }
:host([background="none"]) .bg { display: none; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; }
.layer { position: absolute; inset: 0; z-index: 1; pointer-events: none; }
::slotted(*) { pointer-events: auto; }
.fallback {
  display: none; position: absolute; pointer-events: none;
  left: var(--ai-orb-cx, 50%); top: var(--ai-orb-cy, 42%);
  width: calc(var(--ai-orb-r, 140px) * 2); aspect-ratio: 1; border-radius: 50%;
  background:
    radial-gradient(circle at 34% 28%, rgba(255,255,255,.9) 0 8%, rgba(255,255,255,0) 36%),
    radial-gradient(circle at 50% 50%, rgba(255,255,255,0) 52%, rgba(255,255,255,.85) 71%),
    conic-gradient(from 200deg at 50% 56%, #25e2f4, #3d7ff8, #8a4df6, #e341d6, #25e2f4);
  box-shadow: 0 0 80px -10px rgba(124, 92, 255, .55);
  opacity: 0; transform: translate(-50%, -50%) scale(.6);
  transition: opacity .6s ease, transform .8s cubic-bezier(.2, .9, .25, 1.2);
}
:host([data-fallback]) .fallback { display: block; }
:host([data-fallback][data-awake]) .fallback { opacity: 1; transform: translate(-50%, -50%) scale(1); }
`;

export class AIOrbElement extends HTMLElement {
  static get observedAttributes() {
    return ['state', 'theme', 'colors', 'orb-size', 'orb-y', 'quality', 'reflection'];
  }

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${STYLE}</style>
      <div class="bg light" part="background"></div>
      <div class="bg dark" part="background-dark"></div>
      <canvas part="canvas" aria-hidden="true"></canvas>
      <div class="fallback" part="fallback"></div>
      <div class="layer"><slot></slot></div>`;
    this._canvas = root.querySelector('canvas');
    this._bgDark = root.querySelector('.dark');

    /** Slow-motion factor for the whole animation (handy while designing). */
    this.timeScale = 1;

    this._state = 'sleeping';   // requested state
    this._phase = 'sleeping';   // sleeping | waking | awake | falling-asleep
    this._mode = 'idle';        // look currently being animated towards
    this._next = 'listening';
    this._seq = 0;
    this._ready = false;
    this._visible = true;
    this._raf = 0;
    this._running = false;
    this._t = 0;
    this._p = { edge: 0, morph: 0, reveal: 0, orb: 0, flash: 0 };
    this._tweens = new Map();
    this._timers = [];
    this._spring = new Spring(1);
    this._S = { ...MODES.idle, dark: 0 };
    this._darkTarget = 0;
    this._lvl = 0;
    this._manual = null;
    this._spin = 0;
    this._ripple = 0;
    this._comet = 0;
    this._rot = new Float32Array(9);
    this._voices = {
      speaking: new FakeVoice({ pause: 0.16, min: 0.35, max: 1.0, bursty: false }),
      listening: new FakeVoice({ pause: 0.2, min: 0.2, max: 0.75, bursty: true }),
    };
    this._colors = parseColors(null);
    this._quality = 'auto';
    this._reflection = true;
    this._renderScale = 1;
    this._perf = { warm: 0, n: 0, sum: 0 };
    this._mqDark = window.matchMedia('(prefers-color-scheme: dark)');
    this._mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this._onScheme = () => this._applyTheme();
    this._onVisibility = () => (document.hidden ? this._stop() : this._kick());
    this._frame = this._frame.bind(this);
  }

  // ───────────────────────────── public API ─────────────────────────────

  /** 'sleeping' | 'idle' | 'listening' | 'thinking' | 'speaking' */
  get state() { return this._state; }
  set state(v) { this.setAttribute('state', v); }

  /** 'light' | 'dark' | 'auto' */
  get theme() { return this.getAttribute('theme') || 'auto'; }
  set theme(v) { this.setAttribute('theme', v); }

  /** 'sleeping' | 'waking' | 'awake' | 'falling-asleep' */
  get phase() { return this._phase; }
  get resolvedTheme() { return this._darkTarget ? 'dark' : 'light'; }
  /** Current (smoothed) audio level 0–1, real or simulated. */
  get level() { return this._lvl; }
  /** Orb centre and radius in CSS px, relative to the element. */
  get orbBounds() {
    const g = this._geom;
    return g ? { x: g.cxCss, y: g.cyCss, r: g.rCss } : { x: 0, y: 0, r: 0 };
  }

  /** Play the wake animation (if asleep) and settle into `next`. */
  wake(next = 'listening') {
    this.state = AWAKE.includes(next) ? next : 'listening';
    return this._pending || Promise.resolve();
  }

  /** Play the sleep animation. */
  sleep() {
    this.state = 'sleeping';
    return this._pending || Promise.resolve();
  }

  /** Feed a real audio level (0–1) every frame, or null to go back to the simulated voice. */
  setLevel(level) {
    this._manual = level == null || Number.isNaN(+level) ? null : clamp(+level);
  }

  // ───────────────────────────── lifecycle ─────────────────────────────

  connectedCallback() {
    this._upgradeProperty('state');
    this._upgradeProperty('theme');
    clearTimeout(this._releaseTimer);
    if (!this._gl && !this._glFailed) this._initGL();
    if (!this._ro) this._ro = new ResizeObserver(() => { this._resize(); this._kick(); });
    this._ro.observe(this);
    if (!this._io) {
      this._io = new IntersectionObserver((entries) => {
        this._visible = entries[entries.length - 1].isIntersecting;
        if (this._visible) this._kick(); else this._stop();
      });
    }
    this._io.observe(this);
    this._mqDark.addEventListener('change', this._onScheme);
    document.addEventListener('visibilitychange', this._onVisibility);
    this._applyTheme();
    this._resize();
    requestAnimationFrame(() => { this._bgDark.style.transition = 'opacity .6s ease'; });

    if (!this._ready) {
      this._ready = true;
      if (AWAKE.includes(this._state)) {
        // declared awake in markup: appear without the wake animation
        this._mode = this._state;
        Object.assign(this._S, MODES[this._state]);
        this._S.dark = this._darkTarget;
        this._p.orb = 1;
        this._setPhase('awake');
      } else if (this.hasAttribute('autowake')) {
        const next = this.getAttribute('autowake');
        requestAnimationFrame(() => this.wake(AWAKE.includes(next) ? next : 'listening'));
      }
    }
    this._kick();
  }

  disconnectedCallback() {
    this._stop();
    this._ro?.disconnect();
    this._io?.disconnect();
    this._mqDark.removeEventListener('change', this._onScheme);
    document.removeEventListener('visibilitychange', this._onVisibility);
    // free the GL context if we were really removed (not just moved)
    this._releaseTimer = setTimeout(() => this._releaseGL(), 1500);
  }

  attributeChangedCallback(name, oldValue, value) {
    if (oldValue === value) return;
    switch (name) {
      case 'state': this._request(String(value || 'sleeping').trim().toLowerCase()); break;
      case 'theme': this._applyTheme(); break;
      case 'colors': this._colors = parseColors(value); this._kick(); break;
      case 'quality':
        this._quality = QUALITY[value] ? value : 'auto';
        this._renderScale = 1;
        this._resize();
        this._kick();
        break;
      case 'reflection': this._reflection = !/^(off|false|none|0)$/i.test(value || ''); this._kick(); break;
      default: this._resize(); this._kick();
    }
  }

  _upgradeProperty(prop) {
    // a framework may have set the property before the element was defined
    if (Object.prototype.hasOwnProperty.call(this, prop)) {
      const v = this[prop];
      delete this[prop];
      this[prop] = v;
    }
  }

  // ───────────────────────────── state machine ─────────────────────────────

  _request(v) {
    if (!STATES.includes(v)) v = 'sleeping';
    const changed = v !== this._state;
    this._state = v;
    if (this._ready) {
      const asleep = this._phase === 'sleeping' || this._phase === 'falling-asleep';
      if (v === 'sleeping') { if (!asleep) this._pending = this._sleepSequence(); }
      else if (asleep) this._pending = this._wakeSequence(v);
      else if (this._phase === 'waking') this._next = v;
      else this._setMode(v);
    }
    if (changed) this._emit();
    this._kick();
  }

  _setMode(mode) {
    if (this._mode === mode) return;
    this._mode = mode;
    this._voices[mode]?.reset();
  }

  _setPhase(phase) {
    if (this._phase === phase) return;
    this._phase = phase;
    this.toggleAttribute('data-awake', phase === 'awake' || phase === 'waking');
    this._emit();
  }

  _emit() {
    const key = `${this._state}/${this._phase}`;
    if (key === this._lastEmit) return;
    this._lastEmit = key;
    this.dispatchEvent(new CustomEvent('statechange', {
      detail: { state: this._state, phase: this._phase },
      bubbles: true,
      composed: true,
    }));
  }

  async _wakeSequence(next) {
    const id = ++this._seq;
    const alive = () => id === this._seq;
    const P = this._p, sp = this._spring;
    this._next = next;
    this._setPhase('waking');
    this._setMode('idle');

    if (!this._gl) {
      // no WebGL: CSS fallback handles the visuals
    } else if (this._mqMotion.matches) {
      sp.x = 0.88; sp.v = 0; sp.target = 1;
      this._tween('edge', 0, 0.2);
      await this._tween('orb', 1, 0.6, ease.outCubic);
    } else if (P.orb > 0.3) {
      // interrupted while falling asleep: just come back
      sp.target = 1;
      this._tween('edge', 0, 0.35);
      this._tween('morph', 1, 0.3);
      await this._tween('orb', 1, 0.35, ease.outCubic);
    } else {
      sp.x = Math.min(sp.x, 0.5); sp.v = 0; sp.target = 0.5;
      P.orb = 0;
      if (P.edge < 0.05) { P.morph = 0; P.reveal = 0; }
      // 1 · light sweeps in along the edges of the screen
      this._tween('edge', 1, 0.5, ease.outQuad);
      this._tween('morph', 0, 0.5, ease.inOutCubic);
      await this._tween('reveal', 1, 0.85, ease.outCubic);
      if (!alive()) return;
      await this._wait(0.3);
      if (!alive()) return;
      // 2 · the frame of light condenses towards the centre
      await this._tween('morph', 1, 0.95, ease.inOutCubic);
      if (!alive()) return;
      // 3 · and blooms into the sphere
      this._setMode(this._next);
      P.flash = 1;
      this._tween('flash', 0, 1.0, ease.outCubic);
      this._tween('orb', 1, 0.2, ease.outQuad);
      this._tween('edge', 0, 0.5, ease.outQuad);
      sp.target = 1;
      await this._wait(0.35);
    }
    if (!alive()) return;
    this._setMode(this._next);
    this._setPhase('awake');
  }

  async _sleepSequence() {
    const id = ++this._seq;
    const alive = () => id === this._seq;
    const P = this._p, sp = this._spring;
    this._setPhase('falling-asleep');
    this._setMode('idle');

    if (!this._gl) {
      // CSS fallback
    } else if (this._mqMotion.matches || P.orb < 0.05) {
      this._tween('edge', 0, 0.4);
      await this._tween('orb', 0, 0.5, ease.outCubic);
    } else {
      // sphere → ring of light → back out to the screen edges → gone
      P.morph = 1;
      P.reveal = 1;
      this._tween('edge', 0.9, 0.3, ease.outQuad);
      sp.target = 0.5;
      P.flash = Math.max(P.flash, 0.35);
      this._tween('flash', 0, 0.6, ease.outCubic);
      await this._tween('orb', 0, 0.38, ease.inQuad);
      if (!alive()) return;
      await this._tween('morph', 0, 0.85, ease.inOutCubic);
      if (!alive()) return;
      await this._tween('edge', 0, 0.55, ease.outQuad);
    }
    if (!alive()) return;
    this._setPhase('sleeping');
  }

  _tween(key, to, dur, fn = ease.outQuad) {
    return new Promise((done) => {
      this._tweens.get(key)?.done();
      this._tweens.set(key, { from: this._p[key], to, t0: this._t, dur: Math.max(dur, 1e-4), fn, done });
      this._kick();
    });
  }

  _wait(seconds) {
    return new Promise((done) => {
      this._timers.push({ at: this._t + seconds, done });
      this._kick();
    });
  }

  // ───────────────────────────── theme & size ─────────────────────────────

  _applyTheme() {
    const t = (this.getAttribute('theme') || 'auto').toLowerCase();
    const dark = t === 'dark' || (t !== 'light' && this._mqDark.matches);
    this._darkTarget = dark ? 1 : 0;
    this._bgDark.style.opacity = dark ? '1' : '0';
    if (this.isConnected) this.setAttribute('resolved-theme', dark ? 'dark' : 'light');
    this._kick();
  }

  _resize() {
    if (!this.isConnected) return;
    const cssW = Math.max(1, this.clientWidth);
    const cssH = Math.max(1, this.clientHeight);
    const q = QUALITY[this._quality];
    const dpr = window.devicePixelRatio || 1;
    const pr = Math.min(dpr, q.maxPr) * this._renderScale;
    const W = Math.max(1, Math.round(cssW * pr));
    const H = Math.max(1, Math.round(cssH * pr));
    if (this._canvas.width !== W) this._canvas.width = W;
    if (this._canvas.height !== H) this._canvas.height = H;

    const size = parseFloat(this.getAttribute('orb-size'));
    const rCss = size > 0 ? size : clamp(Math.min(cssW * 0.3, cssH * 0.18), 48, 230);
    let y = parseFloat(this.getAttribute('orb-y'));
    if (y > 1) y /= 100;
    const cxCss = cssW / 2;
    const cyCss = cssH * (y >= 0 && y <= 1 ? y : 0.42);
    const k = W / cssW;
    this._geom = { W, H, pr: k, cx: cxCss * k, cy: H - cyCss * k, R0: rCss * k, cxCss, cyCss, rCss, dpr };

    // let overlay content line up with the orb
    this.style.setProperty('--ai-orb-cx', `${cxCss}px`);
    this.style.setProperty('--ai-orb-cy', `${cyCss}px`);
    this.style.setProperty('--ai-orb-r', `${rCss}px`);
  }

  // ───────────────────────────── WebGL ─────────────────────────────

  _initGL() {
    const canvas = this._canvas;
    if (!canvas._aiOrbHooked) {
      canvas._aiOrbHooked = true;
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        if (canvas !== this._canvas) return;
        this._stop();
        this._gl = null;
      });
      canvas.addEventListener('webglcontextrestored', () => {
        if (canvas !== this._canvas) return;
        this._initGL();
        this._kick();
      });
    }
    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'default',
    });
    if (!gl) return this._useFallback();

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return this._useFallback();
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, 'aPos');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('[ai-orb] program link failed:\n' + gl.getProgramInfoLog(prog));
      return this._useFallback();
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    const u = {};
    const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const name = gl.getActiveUniform(prog, i).name.replace(/\[0\]$/, '');
      u[name] = gl.getUniformLocation(prog, name);
    }
    this._gl = gl;
    this._u = u;
    this.removeAttribute('data-fallback');
  }

  _useFallback() {
    this._gl = null;
    this._glFailed = true;
    this.setAttribute('data-fallback', '');
  }

  _releaseGL() {
    if (this.isConnected || !this._gl) return;
    this._gl.getExtension('WEBGL_lose_context')?.loseContext();
    this._gl = null;
    const fresh = document.createElement('canvas');
    fresh.setAttribute('part', 'canvas');
    fresh.setAttribute('aria-hidden', 'true');
    this._canvas.replaceWith(fresh);
    this._canvas = fresh;
  }

  // ───────────────────────────── loop ─────────────────────────────

  _kick() {
    if (this._raf || !this._gl || !this.isConnected || !this._visible || document.hidden) return;
    if (!this._running) {
      this._running = true;
      this._last = performance.now();
    }
    this._raf = requestAnimationFrame(this._frame);
  }

  _stop() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
    this._running = false;
  }

  _frame(now) {
    this._raf = 0;
    if (!this._gl) { this._running = false; return; }
    const real = clamp((now - this._last) / 1000, 0, 0.1);
    this._last = now;
    const dt = real * this.timeScale;
    this._t += dt;
    if (!this._geom || window.devicePixelRatio !== this._geom.dpr) this._resize();
    this._step(dt);
    this._render();
    this._adapt(real);
    if (this._dormant()) { this._running = false; return; }
    this._kick();
  }

  _dormant() {
    const P = this._p;
    return this._phase === 'sleeping' && !this._tweens.size && !this._timers.length
      && P.edge < 0.001 && P.orb < 0.001 && P.flash < 0.001;
  }

  _step(dt) {
    for (const [key, tw] of this._tweens) {
      const k = clamp((this._t - tw.t0) / tw.dur);
      this._p[key] = tw.from + (tw.to - tw.from) * tw.fn(k);
      if (k >= 1) { this._tweens.delete(key); tw.done(); }
    }
    if (this._timers.length) {
      const due = this._timers.filter((x) => x.at <= this._t);
      if (due.length) {
        this._timers = this._timers.filter((x) => x.at > this._t);
        due.forEach((x) => x.done());
      }
    }

    const S = this._S, M = MODES[this._mode], P = this._p;
    const k = 1 - Math.exp(-dt * 3.2);
    for (const key of MODE_KEYS) S[key] += (M[key] - S[key]) * k;
    if (P.orb < 0.001 && P.edge < 0.001) S.dark = this._darkTarget;
    else S.dark += (this._darkTarget - S.dark) * (1 - Math.exp(-dt * 5));
    this._spring.step(dt);

    let raw = 0;
    if (this._manual != null) raw = this._manual;
    else if (this._phase === 'awake' && this._voices[this._mode]) raw = this._voices[this._mode].next(dt);
    this._lvl += (raw - this._lvl) * (1 - Math.exp(-dt * 18));

    const calm = this._mqMotion.matches ? 0.5 : 1;
    this._spin += dt * (S.spin + this._lvl * S.speak * 0.9) * calm;
    this._ripple += dt * (0.42 + this._lvl * 0.5) * calm;
    this._comet += dt * (3.3 + 0.8 * Math.sin(this._t * 0.9)) * calm;
  }

  _render() {
    const gl = this._gl, g = this._geom;
    if (!gl || !g) return;
    const P = this._p, S = this._S, u = this._u;
    gl.viewport(0, 0, g.W, g.H);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (P.edge < 0.001 && P.orb < 0.001 && P.flash < 0.001) return;

    const t = this._t, lv = this._lvl, sp = S.speak, li = S.listen, th = S.think;
    const breathe = 1 + 0.012 * Math.sin(t * 1.7) * (1 - th) + 0.022 * Math.sin(t * 4.6) * th;
    const scale = this._spring.x * S.scale * (1 + lv * (0.075 * sp + 0.035 * li)) * breathe;
    const R = Math.max(1, g.R0 * scale);
    const cy = g.cy + Math.sin(t * 0.95) * 0.035 * S.bob * g.R0;
    const floorPx = g.cy - g.R0 * 1.25;

    // outside the wake animation only the area around the orb needs shading
    if (P.edge < 0.001) {
      const x0 = Math.max(0, Math.floor(g.cx - 2.5 * R));
      const x1 = Math.min(g.W, Math.ceil(g.cx + 2.5 * R));
      const y0 = Math.max(0, Math.floor(Math.min(cy - 2.5 * R, floorPx - 1.35 * R)));
      const y1 = Math.min(g.H, Math.ceil(cy + 2.5 * R));
      if (x1 <= x0 || y1 <= y0) return;
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x0, y0, x1 - x0, y1 - y0);
    }

    const f1 = (n, v) => { if (u[n]) gl.uniform1f(u[n], v); };
    const [c0, c1, c2, c3] = this._colors;
    gl.uniform2f(u.uRes, g.W, g.H);
    f1('uDpr', g.pr);
    f1('uTime', t % 3600);
    gl.uniform2f(u.uC, g.cx, cy);
    f1('uR', R);
    gl.uniformMatrix3fv(u.uRot, false, rotation(this._rot, this._spin, this._spin * 0.41 + 0.5, 0.3 * Math.sin(t * 0.13)));
    gl.uniform3f(u.uBlob, 0.08 * Math.sin(t * 0.31), 0.06 * Math.cos(t * 0.23) - 0.02, 0.08 * Math.sin(t * 0.19 + 1));
    gl.uniform3fv(u.uPal0, c0);
    gl.uniform3fv(u.uPal1, c1);
    gl.uniform3fv(u.uPal2, c2);
    gl.uniform3fv(u.uPal3, c3);
    f1('uDark', S.dark);
    f1('uWarp', S.warp + lv * (0.28 * sp + 0.12 * li));
    f1('uTwist', S.twist);
    f1('uWob', lv * (0.022 * sp + 0.008 * li) + 0.005 * th);
    f1('uGlow', S.glow * (1 + lv * (1.1 * sp + 0.6 * li)));
    f1('uHue', S.hue + 0.03 * Math.sin(t * 0.21));
    f1('uBright', S.bright * (1 + lv * 0.18 * sp));
    f1('uThink', S.think);
    f1('uComet', this._comet % (Math.PI * 2));
    f1('uListen', S.listen);
    f1('uRipple', this._ripple % 1);
    f1('uLevel', lv);
    f1('uOrb', P.orb);
    f1('uEdge', P.edge);
    f1('uMorph', P.morph);
    f1('uReveal', P.reveal);
    f1('uFlash', P.flash);
    f1('uRefl', this._reflection ? 0.42 + 0.13 * S.dark : 0);
    f1('uFloor', (floorPx - cy) / R);
    if (u.uSteps) gl.uniform1i(u.uSteps, QUALITY[this._quality].steps);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // quality="auto": drop render resolution if the device can't keep up
  _adapt(real) {
    if (this._quality !== 'auto' || (this._p.orb < 0.5 && this._p.edge < 0.5)) return;
    const pf = this._perf;
    if (pf.warm < 45) { pf.warm++; return; }
    pf.n++;
    pf.sum += real;
    if (pf.n < 50) return;
    const avg = pf.sum / pf.n;
    pf.n = 0;
    pf.sum = 0;
    if (avg > 0.04 && this._renderScale > 0.5) {
      this._renderScale = Math.max(0.5, this._renderScale * 0.8);
      pf.warm = 20;
      this._resize();
    }
  }
}

if (!customElements.get('ai-orb')) customElements.define('ai-orb', AIOrbElement);
