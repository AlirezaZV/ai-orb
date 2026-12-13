// A single full-screen fragment shader draws everything: the glass sphere and its
// liquid, glow, floor reflection, state effects and the wake animation's edge glow.

export const VERT = /* glsl */ `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

export const FRAG = /* glsl */ `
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
uniform float uSpan;     // gradient palettes: how far along the palette the liquid runs
uniform float uPair;     // 1 = two-colour brand palette (uPal0 main, uPal1 bridge, uPal2 second)
uniform float uSplit;    // two-colour: where the second colour takes over (higher = less of it)
uniform float uDark;     // 0 light → 1 dark
uniform float uWarp;     // liquid turbulence
uniform float uTwist;    // vortex
uniform float uWob;      // silhouette wobble
uniform float uGlow;     // aura strength
uniform float uHue;      // palette shift
uniform float uBright;
uniform float uFill;     // amount of liquid light inside (wake / sleep)
uniform float uSheen;    // 0 → 1: band of light sweeping across the glass
uniform float uListen;
uniform float uRipple;   // listening rings phase
uniform float uLevel;    // voice level 0–1
uniform float uSpeak;
uniform vec3  uRipA;     // speaking ripples: age in seconds
uniform vec3  uRipS;     // speaking ripples: strength
uniform vec3  uEq;       // speaking: three voice bands
uniform vec3  uEqPh;     // speaking: band phases
uniform float uThink;
uniform float uOrbR;     // thinking: orbit radius
uniform vec3  uOrbU0;
uniform vec3  uOrbV0;
uniform vec3  uOrbU1;
uniform vec3  uOrbV1;
uniform vec3  uOrbU2;
uniform vec3  uOrbV2;
uniform vec3  uOrbHead;  // thinking: comet position on each orbit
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

// first → second brand colour; the muddy middle of the blend is replaced by the bridge colour
vec3 twoTone(float k) {
  return mix(mix(uPal0, uPal2, k), uPal1, (1.0 - abs(2.0 * k - 1.0)) * 0.85);
}

// liquid and glow colour: 0 = top … 1 = bottom of the sphere
vec3 liquid(float s) {
  s = clamp(s, 0.0, 1.0);
  if (uPair < 0.5) return pal(s * uSpan);
  // mostly the main colour (lighter towards the top), a little of the second at the bottom
  vec3 c = twoTone(smoothstep(uSplit - 0.07, uSplit + 0.07, s));
  return mix(mix(uPal0, vec3(1.0), 0.38 - 0.16 * uDark), c, smoothstep(0.0, 0.45, s));
}

// cyclic colour for the edge glow and the glass shimmer
vec3 cycle(float s) {
  if (uPair < 0.5) return pal(s);
  s = fract(s);
  return twoTone(smoothstep(0.6, 0.68, s) * (1.0 - smoothstep(0.86, 0.94, s)));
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
  float d = length(w) - 0.58 * uFill * (1.0 + 0.12 * uSpeak * uLevel);
  sc = dot(mix(w, q, 0.5), vec3(-0.30, -0.92, 0.24)) * 0.62 + 0.30;
  return (1.0 - smoothstep(-0.24, 0.20, d)) * smoothstep(0.0, 0.3, uFill);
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
  vec3 fc = liquid((v.x + uHue) * 1.32) * (0.86 + 0.28 * (0.5 + 0.5 * v.z)) * uBright;

  float rim = 1.0 - z;
  float fres = rim * rim * rim;
  float frost = pow(rim, 1.6);
  vec3 irid = cycle(fres * 0.8 + ang * 0.159 + uTime * 0.05);
  vec3 tint = liquid((0.38 - 0.3 * pn.y + uHue) * 1.32);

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

  // sheen: a band of light sweeping across the glass (wake, start of an answer)
  float sx = dot(pn, vec2(0.83, 0.56)) - mix(-1.7, 1.7, uSheen);
  col += exp(-sx * sx * 30.0) * (0.35 + 0.65 * frost) * (1.0 - refl) * 0.75 * mix(vec3(1.0), irid, 0.4);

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

// thinking: a comet on a tilted circular orbit around the sphere.
// U, V span the orbit plane. Returns x = brightness, y = depth (z > 0 is in front).
vec2 orbit(vec2 p, vec3 U, vec3 V, float head) {
  float det = U.x * V.y - V.x * U.y;
  vec2 ab = vec2(V.y * p.x - V.x * p.y, U.x * p.y - U.y * p.x) / det;
  float ro = max(length(ab), 1e-4);
  vec2 g = vec2(V.y * ab.x - U.y * ab.y, U.x * ab.y - V.x * ab.x) / (det * ro);
  float x = abs(ro - uOrbR) / max(length(g), 1e-3) / 0.016;
  float th = atan(ab.y, ab.x + 1e-6);
  float s = mod(head - th + PI, TAU) - PI;
  float tail = s > 0.0 ? exp(-s * 1.3) : exp(-s * s * 50.0);
  float line = exp(-x * x) * (0.04 + tail) + exp(-x * x * 0.06) * tail * 0.22;
  return vec2(line, uOrbR * (cos(th) * U.z + sin(th) * V.z));
}

// speaking: a ring of light that leaves the sphere on a syllable
float ring(float r, float age, float amp) {
  if (age > 1.3) return 0.0;
  float x = (r - 1.03 - age * 0.9) / (0.015 + 0.06 * age);
  float f = 1.0 - age / 1.3;
  return exp(-x * x) * f * f * amp;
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

    // speaking: the glow reaches out in lobes that follow three voice bands
    float eq = 0.0;
    if (uSpeak > 0.001) {
      eq = (uEq.x * sin(3.0 * ang + uEqPh.x) + uEq.y * sin(5.0 * ang - uEqPh.y) + uEq.z * sin(7.0 * ang + uEqPh.z)) * uSpeak * 0.55;
    }
    float reach = 1.0 + 0.8 * max(eq, 0.0);

    vec3 auraC = liquid((0.36 - 0.3 * p.y / max(r, 1e-3) + uHue + 0.05 * sin(uTime * 0.6 + ang)) * 1.32);
    // pool of light on the floor (dark)
    float fy = (p.y - uFloor) * 5.0;
    addGlow(C, liquid(0.5 + uHue), exp(-(p.x * p.x * 1.1 + fy * fy)) * uDark * uGlow * 0.3);
    // aura + soft rim bloom
    addGlow(C, auraC, exp(-outside * mix(3.4, 2.1, uDark) / reach) * uGlow * mix(0.16, 0.5, uDark) * max(1.0 + eq, 0.3) * inBox);
    addGlow(C, mix(vec3(1.0), auraC, uDark * 0.7), exp(-outside * 18.0 / reach) * mix(0.7, 0.35, uDark));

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
      addGlow(C, liquid((0.1 + uHue + 0.06 * sin(ang * 2.0 + uTime)) * 1.32), rip * mix(0.16, 0.32, uDark));
    }

    // speaking: rings of light pushed out on syllables
    if (uSpeak > 0.001) {
      float sr = ring(r, uRipA.x, uRipS.x) + ring(r, uRipA.y, uRipS.y) + ring(r, uRipA.z, uRipS.z);
      addGlow(C, liquid(0.55 + 0.4 * sin(ang + uTime)), sr * uSpeak * mix(0.25, 0.45, uDark) * inBox);
    }

    // thinking: three comets on tilted orbits, passing behind and in front of the sphere
    vec3 frontC = vec3(0.0);
    float frontA = 0.0;
    if (uThink > 0.001) {
      vec2 o0 = orbit(p, uOrbU0, uOrbV0, uOrbHead.x);
      vec2 o1 = orbit(p, uOrbU1, uOrbV1, uOrbHead.y);
      vec2 o2 = orbit(p, uOrbU2, uOrbV2, uOrbHead.z);
      vec3 c0 = liquid(0.05);
      vec3 c1 = liquid(0.95);
      vec3 c2 = mix(liquid(0.0), vec3(1.0), 0.45);
      float f0 = smoothstep(-0.08, 0.08, o0.y);
      float f1 = smoothstep(-0.08, 0.08, o1.y);
      float f2 = smoothstep(-0.08, 0.08, o2.y);
      float k = uThink * mix(0.75, 1.0, uDark) * inBox;
      float backA = o0.x * (1.0 - f0) + o1.x * (1.0 - f1) + o2.x * (1.0 - f2);
      vec3 backC = c0 * o0.x * (1.0 - f0) + c1 * o1.x * (1.0 - f1) + c2 * o2.x * (1.0 - f2);
      addGlow(C, backC / max(backA, 1e-4), backA * k);
      frontA = o0.x * f0 + o1.x * f1 + o2.x * f2;
      frontC = (c0 * o0.x * f0 + c1 * o1.x * f1 + c2 * o2.x * f2) / max(frontA, 1e-4);
      frontA *= k;
    }

    if (r < 1.2) {
      vec4 b = orbBody(p, uSteps, 1.3 / uR + 0.004, jit, 1.0, 0.0);
      C = b + C * (1.0 - b.a);
    }
    if (frontA > 0.0) addGlow(C, frontC, frontA);
    C *= uOrb;
  }

  // bloom when the sphere materialises / an answer starts
  if (uFlash > 0.001) {
    addGlow(C, mix(vec3(1.0), liquid(0.4), 0.35), exp(-r * r * 0.8) * inBox * uFlash * 0.9);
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
    addGlow(C, cycle(a2 / TAU + uTime * 0.16), g * uEdge * mix(0.9, 1.0, uDark));
  }

  float any = step(0.0005, C.a + C.r + C.g + C.b);
  C.rgb += (hash12(fc + 19.7) - 0.5) * (1.5 / 255.0) * any;
  C = clamp(C, 0.0, 1.0);
  C.a = max(C.a, max(C.r, max(C.g, C.b)));
  gl_FragColor = C;
}
`
