"use client";

import { useEffect, useRef, useState } from "react";
import type { FilmFrame } from "./HeroFilm";

/**
 * The paint behind the beetle: large, soft fields of orange, dark orange and a little white that flow slowly into each
 * other, like wet colour moving on paper. It is drawn live by a small shader on the graphics card: noise bent by more
 * noise (domain warping), moving slowly, so the shapes stretch, fold and drift and never repeat.
 *
 * It starts as bare paper; the colour comes in once, spreading out from a few places until it fills the box, and then it
 * keeps moving. Nothing starts until the opening loader has gone; with reduced motion one still frame is drawn.
 */

const VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FS = `
precision highp float;
varying vec2 vUv;
uniform float time;
uniform float reveal;
uniform float aspect;
uniform vec2 seed;
uniform float scale;
uniform float speed;
uniform float grainAmt;
uniform vec3 uPale; uniform vec3 uLight; uniform vec3 uMid; uniform vec3 uDeep; uniform vec3 uGrey;
uniform vec3 uPale2; uniform vec3 uLight2; uniform vec3 uMid2; uniform vec3 uDeep2; uniform vec3 uGrey2;
uniform float uShift;   // 0..1: how far the next colour has spread through the wash
uniform vec2 uOrigin;   // where it began to spread from
uniform vec2 uMouse;    // the cursor over the wash (0..1)
uniform float uStir;    // how much it is being stirred
uniform float uGrass;   // 1: a field of tall grass stands in the lower part of the box
uniform vec2 uRes;      // the canvas, in device pixels
uniform vec4 uBox;      // the box the grass stands in: left, top, width, height (device pixels, from the top left)
uniform float uCamZ;    // the slow drift of the grass past you
uniform vec2 uGM;       // the cursor, in the grass's own space

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p){
  float s = 0.0; float a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * noise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; }
  return s / 0.875;
}

float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n21(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y); }

#define NR 44
const float DZ = 0.16;
const float GHZ = -0.12;   // the horizon, in the box (its height 1, its middle 0, up is +)
const float CAMH = 0.3;    // the eye's height: low, just over the grass

vec3 wash(float f, vec2 r, vec3 pale, vec3 light, vec3 mid, vec3 deep, vec3 grey){
  vec3 col = pale;
  col = mix(col, light, smoothstep(0.22, 0.42, f));
  col = mix(col, mid, smoothstep(0.40, 0.58, f));
  col = mix(col, deep, smoothstep(0.58, 0.8, f + 0.25 * (r.x - 0.5)));
  col = mix(col, grey, smoothstep(0.6, 0.85, r.y) * smoothstep(0.7, 0.4, f) * 0.35);
  return col;
}

void main(){
  vec2 uva = vec2(vUv.x * aspect, vUv.y);
  vec2 p = uva * 0.85 * scale + seed;
  float t = time * 0.022 * speed; // slow
  // the cursor stirs the wet paint: the colour curls round it and drifts after it, as the grass bends and swirls about it
  if (uStir > 0.001) {
    vec2 md = uva - vec2(uMouse.x * aspect, uMouse.y);
    float infl = exp(-dot(md, md) / 0.16) * uStir;
    p += (vec2(-md.y, md.x) * 0.8 + md * 0.4) * infl * scale;
    p += vec2(sin(time * 0.5 + md.y * 5.0), cos(time * 0.4 + md.x * 5.0)) * 0.03 * infl * scale;
  }
  // the flow: noise, bent by noise, bent again, all drifting slowly
  vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, 1.3) - t * 0.8));
  vec2 r = vec2(fbm(p + 1.9 * q + vec2(1.7, 9.2) + t * 0.6), fbm(p + 1.9 * q + vec2(8.3, 2.8) - t * 0.5));
  float f = fbm(p + 2.1 * r + vec2(t * 0.3, -t * 0.2));
  f = clamp((f - 0.5) * 1.4 + 0.5, 0.0, 1.0);

  // a full, rich wash: deep in places, lighter where the water thinned it, a touch of grey
  vec3 paper = vec3(0.935, 0.918, 0.89);
  vec3 col = wash(f, r, uPale, uLight, uMid, uDeep, uGrey);
  float m = 0.0;
  if (uShift > 0.0) {
    // the next colour is let into the wet paper and spreads out like watercolour: from one place, blooming through the
    // wash in soft, uneven edges, the pigment gathering a little darker where it reaches
    float nm = fbm(uva * 1.5 + seed * 0.7 + vec2(t * 2.0, -t * 1.4));
    float dist = clamp(length((vUv - uOrigin) * vec2(aspect, 1.0)) / (aspect + 0.6), 0.0, 1.0);
    float n2 = 0.5 * nm + 0.5 * dist;
    float edge = uShift * 1.5 - 0.3;
    m = smoothstep(0.0, 0.24, edge - n2);
    col = mix(col, wash(f, r, uPale2, uLight2, uMid2, uDeep2, uGrey2), m);
    float rim = smoothstep(0.0, 0.05, edge - n2) * (1.0 - smoothstep(0.05, 0.2, edge - n2));
    col *= 1.0 - 0.14 * rim;
  }

  // ---- the grass: a field of tall grass in the lower part of the box, row after row from the eye back to the horizon,
  // each blade a long thin tapering leaf, swaying; the cursor parts it as it passes. It is the wash's own colours, so as the
  // colour spreads through the wash it spreads through the grass too.
  if (uGrass > 0.5) {
    vec3 gD = mix(uDeep, uDeep2, m);
    vec3 gL = mix(uLight, uLight2, m);
    vec3 gP = mix(uPale, uPale2, m);
    vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    vec2 q = vec2(fc.x - (uBox.x + uBox.z * 0.5), (uBox.y + uBox.w * 0.5) - fc.y) / uBox.w;
    float pxs = 1.0 / uBox.w;
    float gt = time;
    // a soft haze lies along the far end of the field, so it goes back and back into the wash with no edge to it
    col = mix(col, mix(col, gP * 1.2, 0.6), exp(-pow((q.y - GHZ) / 0.09, 2.0)) * 0.45);
    vec3 acc = vec3(0.0);
    float A = 0.0;
    float k0 = floor((uCamZ + 0.16) / DZ) + 1.0;
    for (int i = 0; i < NR; i++){
      float k = k0 + float(i);
      float zr = k * DZ - uCamZ;
      float yb = GHZ + (0.0 - CAMH) / zr;
      float hmax = 0.2;
      if (q.y > yb + hmax / zr + 0.01) continue;
      float fog = 1.0 - exp(-zr * 0.2);
      float nearK = smoothstep(0.09, 0.2, zr);
      float farK = 1.0 - smoothstep(float(NR) * DZ - 1.2, float(NR) * DZ - 0.1, zr);
      float blur = 0.005 * smoothstep(0.7, 0.15, zr); // only just soft, close to the lens: the blades in front are seen
      float aa = pxs * 2.4 + blur * 1.5; // soft-edged, as a brush leaves it
      float cov = 0.0;
      float tip = 0.0;
      if (q.y < yb) {
        // below the blades' feet: the thick of the grass of this row, streaked with the blades' own gaps, so it reads as grass
        cov = mix(1.0, 0.5 + 0.5 * n21(vec2(q.x * zr * 70.0 + k * 3.1, q.y * zr * 12.0)), smoothstep(1.4, 0.3, zr) * 0.8);
      } else {
        float wc = 0.022;
        float xw = q.x * zr;
        float ci = floor(xw / wc);
        for (int c = -1; c <= 1; c++){
          for (int b = 0; b < 3; b++){
            vec2 id = vec2(ci + float(c), k * 3.0 + float(b));
            float r1 = h21(id);
            float r2 = h21(id + 3.7);
            float r3 = h21(id + 9.1);
            float bx = (id.x + r1) * wc;
            float hb = (0.04 + 0.13 * r2 * r2 * r2) * mix(1.5, 1.0, smoothstep(0.35, 1.2, zr));
            float sb = (q.y - yb) * zr / hb;
            if (sb < 0.0 || sb > 1.0) continue;
            // the wind: tips swing slowly, each blade a little out of time with the next, in gusts
            float gust = 0.6 + 0.6 * n21(vec2(bx * 0.6 - gt * 0.35, k * 0.1));
            float lean = ((r3 - 0.5) * 0.22 + 0.018 * gust * sin(gt * 1.3 + bx * 2.1 + k * 0.7)) * hb * 3.0;
            // the cursor passing over the grass parts it, the blades near it bending away and swinging back
            float bxs = bx / zr;
            float md = bxs - uGM.x;
            float push = sign(md) * (1.0 - exp(-abs(md) * 40.0)) * exp(-md * md / 0.0035) * exp(-pow((yb + hb / zr * 0.5 - uGM.y) / 0.11, 2.0)) * uStir * 0.05
              + uStir * 0.008 * sin(gt * 9.0 + bx * 13.0) * exp(-md * md / 0.006) * exp(-pow((yb + hb / zr * 0.5 - uGM.y) / 0.11, 2.0));
            float wob = (n21(vec2(sb * 6.0 + bx * 40.0, k)) - 0.5) * 0.0035 * hb; // the edge wobbles a little, as wet paint does
            float x = bx + lean * sb * sb + push * zr * sb * sb + wob;
            float dx = abs(xw - x) / zr;
            float w = (0.0014 * pow(1.0 - sb, 0.7) + 0.00012) / zr;
            float a = smoothstep(w + aa, max(0.0, w - aa * 0.5), dx);
            if (a > cov) { cov = a; tip = sb; }
          }
        }
      }
      if (cov <= 0.0) continue;
      // dark leaves, their tips catching the light, going into the wash's own colour with distance
      float wsh = fbm(vec2(q.x * zr * 1.3, k * 0.21));
      float lf = clamp((0.1 * wsh + 0.03 * n21(q * 40.0 / max(zr, 0.3)) + 0.3 * tip * tip * smoothstep(0.25, 2.0, zr)) / 0.2, 0.0, 1.0);
      vec3 leaf = mix(gD * 0.4, mix(gL, gP, 0.6) * 1.12, lf);
      // pigment: pooled darker in places, thinned to the paper in others, in washes across the field
      float pig = fbm(vec2(q.x * zr * 2.2 + k * 0.7, q.y * 5.0 + k * 0.31));
      leaf *= 0.78 + 0.5 * pig;
      leaf = mix(leaf, col, fog * 0.95);
      float a = cov * nearK * farK * (1.0 - 0.2 * blur / 0.005) * 0.6 * (1.0 - smoothstep(-0.1, 0.06, q.y)) * (0.3 + 0.7 * smoothstep(GHZ + 0.02, GHZ - 0.3, q.y)); // the grass stays low, and thins as it goes up to the middle: no streaks across the sky
      acc += (1.0 - A) * a * leaf;
      A += (1.0 - A) * a;
      if (A > 0.995) break;
    }
    // beyond: the far field, grass too small to see one by one, melting into the wash at the horizon
    float farA = smoothstep(GHZ + 0.06, GHZ - 0.3, q.y) * 0.8;
    float zg = CAMH / max(1e-4, GHZ - q.y);
    float fogF = exp(-(GHZ - q.y) * 3.2); // the far field is hazed all the way back, thinning only slowly towards you
    float gg = 0.7 + 0.6 * n21(vec2(q.x * zg * 30.0, zg * 1.5)) + 0.3 * smoothstep(0.4, 0.9, n21(vec2(q.x * zg * 90.0, (GHZ - q.y) * 600.0)));
    vec3 farC = mix(gD * 0.5 * gg, col, clamp(fogF * 1.05, 0.0, 1.0));
    acc += (1.0 - A) * farA * farC;
    A += (1.0 - A) * farA;
    col = col * (1.0 - A) + acc;
  }

  // the pigment settles into the grain of the paper: a fine mottle, stronger where the paint is thin
  vec2 gp = gl_FragCoord.xy;
  float gran = noise(gp * 0.45) * 0.6 + noise(gp * 0.9 + 7.0) * 0.4;
  col *= 1.0 + (gran - 0.5) * (0.16 + 0.08 * (1.0 - f));

  // the colour comes in once, as a soft wet front that flows across from the left and fills the box
  vec2 a = vUv * vec2(aspect, 1.0);
  float front = reveal * (aspect + 1.6) - 0.8 - a.x + 0.35 * (vUv.y - 0.5) * (vUv.y - 0.5);
  front += 0.55 * (fbm(a * 1.6 + seed * 1.3 + vec2(0.0, t * 4.0)) - 0.5);
  col = mix(paper, col, smoothstep(0.0, 0.7, front));

  // the grain of the paper
  vec2 g = gl_FragCoord.xy;
  col += (hash(g) - 0.5) * 0.022 + (noise(g * 0.5) - 0.5) * 0.02;
  // a fine film grain over it all: tiny dark specks that shimmer, never larger than a pixel or two
  if (grainAmt > 0.0) {
    // a mottled grain, little worm-like flecks a few pixels across, that crawls as it is redrawn a few times a second
    float fr = floor(time * 4.0);
    vec2 o = vec2(hash(vec2(fr, 1.7)), hash(vec2(fr, 9.1))) * 200.0;
    float m1 = noise(g * 0.33 + o);
    float m2 = noise(g * 0.9 + o * 1.3 + 31.0);
    float mott = m1 * 0.7 + m2 * 0.3;
    col += grainAmt * (smoothstep(0.4, 0.64, mott) - 0.5) * 0.03; // barely there: you feel it more than see it
  }
  gl_FragColor = vec4(col, 1.0);
}`;

type Rgb = [number, number, number];
/** The five tones of a wash, palest to deepest, plus a grey that drifts through, each as 0..1 RGB. */
export type InkPalette = { pale: Rgb; light: Rgb; mid: Rgb; deep: Rgb; grey: Rgb };

/** The home hero's burnt orange. */
export const TERRACOTTA: InkPalette = {
  pale: [0.8, 0.63, 0.5],
  light: [0.74, 0.52, 0.38],
  mid: [0.66, 0.39, 0.25],
  deep: [0.56, 0.3, 0.19],
  grey: [0.58, 0.5, 0.46],
};

/**
 * `spread`: the colour first spreads in over bare paper (the home hero); without it the wash is there from the start
 * and only moves (the paintings at the foot of the pages).
 */
/**
 * `refHeight`: draw the shapes at the size they have in a box this many pixels tall, so a shorter box shows the same
 * painting (the home hero shows the AI agent case study's 900px painting, at its size).
 */
/** `fixedScale`: draw the shapes at this size whatever the box's size (the hero's wash, laid over the whole screen but seen
 * through its box, keeps the size it has in the box, also as the box opens out). */
export default function HeroInk({ palette = TERRACOTTA, cycle, hold = 5, spreadSecs = 7, stir = false, grass = false, anchor, win, spread = true, refHeight, speed = 1, grain = 0, fixedScale }: { palette?: InkPalette; /** colours it moves through, one after another, each spreading in over the last */ cycle?: InkPalette[]; /** seconds each stays before the next begins to spread */ hold?: number; /** seconds the next takes to spread */ spreadSecs?: number; /** the cursor stirs the wash */ stir?: boolean; /** a field of grass in the lower part of the box (`anchor`: the box it stands in, else the whole canvas) */ grass?: boolean; anchor?: { current: HTMLElement | null }; /** the window it is seen through, on the canvas (-1..1): the grass reaches up to the middle of it */ win?: { current: FilmFrame }; spread?: boolean; refHeight?: number; speed?: number; grain?: number; fixedScale?: number }) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const [key, setKey] = useState(0);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const host = cv.parentElement as HTMLElement;
    const hb = host.getBoundingClientRect();
    const W = Math.max(300, Math.round(hb.width));
    const H = Math.max(240, Math.round(hb.height));
    // drawn sharp enough for the grain of the paper to show
    const ps = Math.min(window.devicePixelRatio || 1, 1.5);
    cv.width = Math.round(W * ps);
    cv.height = Math.round(H * ps);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const cleanup: (() => void)[] = [];

    const gl = cv.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl) return () => cleanup.forEach((f) => f());
    const lost = (e: Event) => {
      e.preventDefault();
      setKey((k) => k + 1);
    };
    cv.addEventListener("webglcontextlost", lost);
    cleanup.push(() => cv.removeEventListener("webglcontextlost", lost));

    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(prog, 0, "aPos");
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const uTime = u("time");
    const uReveal = u("reveal");
    gl.uniform1f(u("aspect"), W / H);
    gl.uniform1f(u("speed"), speed);
    gl.uniform1f(u("grainAmt"), grain);
    gl.uniform1f(u("scale"), fixedScale ?? (refHeight ? Math.min(1, Math.max(0.2, H / refHeight)) : 1));
    gl.uniform2f(u("seed"), Math.random() * 50, Math.random() * 50);
    const setPal = (sfx: string, pl: InkPalette) => {
      gl.uniform3f(u("uPale" + sfx), ...pl.pale);
      gl.uniform3f(u("uLight" + sfx), ...pl.light);
      gl.uniform3f(u("uMid" + sfx), ...pl.mid);
      gl.uniform3f(u("uDeep" + sfx), ...pl.deep);
      gl.uniform3f(u("uGrey" + sfx), ...pl.grey);
    };
    const pals = cycle && cycle.length > 1 ? cycle : null;
    setPal("", pals ? pals[0] : palette);
    setPal("2", pals ? pals[1] : palette);
    const uShift = u("uShift");
    const uOrigin = u("uOrigin");
    const uMouse = u("uMouse");
    const uStir = u("uStir");
    const uGrass = u("uGrass");
    const uRes = u("uRes");
    const uBox = u("uBox");
    const uCamZ = u("uCamZ");
    const uGM = u("uGM");
    gl.uniform1f(uGrass, grass ? 1 : 0);
    let idx = -1;
    // the cursor, over the wash: where it is (eased), and how much it has been moving
    let mx = 0.5;
    let my = 0.5;
    let mtx = 0.5;
    let mty = 0.5;
    let stirT = 0;
    let stirV = 0;
    let lx = -1;
    let ly = -1;
    if (stir && !still) {
      const move = (e: PointerEvent) => {
        const r = cv.getBoundingClientRect();
        mtx = (e.clientX - r.left) / r.width;
        mty = 1 - (e.clientY - r.top) / r.height;
        if (lx >= 0) stirT = Math.min(0.7, stirT + Math.hypot(e.clientX - lx, e.clientY - ly) * 0.004);
        lx = e.clientX;
        ly = e.clientY;
      };
      window.addEventListener("pointermove", move, { passive: true });
      cleanup.push(() => window.removeEventListener("pointermove", move));
    }
    gl.viewport(0, 0, cv.width, cv.height);
    // a new size (the assistant opening beside the page, a window resized) is taken in place: the wash keeps flowing, with no
    // restart and no blank frame
    const uAspect = u("aspect");
    const uScale = u("scale");
    let fitW = W;
    let fitH = H;
    const ro = new ResizeObserver(() => {
      const r = host.getBoundingClientRect();
      const w = Math.max(300, Math.round(r.width));
      const hh = Math.max(240, Math.round(r.height));
      if (w === fitW && hh === fitH) return;
      fitW = w;
      fitH = hh;
      cv.width = Math.round(w * ps);
      cv.height = Math.round(hh * ps);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform1f(uAspect, w / hh);
      gl.uniform1f(uScale, fixedScale ?? (refHeight ? Math.min(1, Math.max(0.2, hh / refHeight)) : 1));
      draw(clock); // setting the size clears the canvas: draw straight away
    });
    ro.observe(host);
    cleanup.push(() => ro.disconnect());

    const draw = (t: number) => {
      // the colour spreads in over the first seven seconds, slowing as it reaches the edges
      const k = spread ? Math.min(1, t / 7) : 1;
      gl.uniform1f(uTime, t + 20);
      if (pals) {
        // each colour stays a while, then the next spreads through it, slowly, and so on round
        const per = hold + spreadSecs;
        const i = Math.floor(t / per);
        const ph = t - i * per;
        if (i !== idx) {
          idx = i;
          setPal("", pals[i % pals.length]);
          setPal("2", pals[(i + 1) % pals.length]);
          gl.uniform2f(uOrigin, 0.15 + Math.random() * 0.7, 0.15 + Math.random() * 0.7);
        }
        const k2 = Math.min(1, Math.max(0, (ph - hold) / spreadSecs));
        gl.uniform1f(uShift, k2 * k2 * (3 - 2 * k2));
      }
      gl.uniform1f(uStir, stirV);
      if (grass) {
        // the grass is drawn as large as in a screen, seen through the box (as the beetle is): its frame is a few times the
        // box's height, set so the horizon falls low in the box, and the cursor is told where it is in that frame
        const cr = cv.getBoundingClientRect();
        const sr = anchor?.current?.getBoundingClientRect();
        const sc = cr.width > 0 ? cv.width / cr.width : 1;
        const bl = sr ? sr.left - cr.left : 0;
        const bt = sr ? sr.top - cr.top : 0;
        const bw = sr ? sr.width : cr.width;
        const bh = sr ? sr.height : cr.height;
        const Hf = sr ? bh * 2.3 : cr.height * 1.3;
        const cx = bl + bw / 2;
        // the grass reaches up to the middle of the window it is seen through (the box; the whole screen as it opens out)
        const fr = win?.current;
        const wTop = fr ? ((1 - fr.y1) / 2) * cr.height : bt;
        const wBot = fr ? ((1 - fr.y0) / 2) * cr.height : bt + bh;
        const cy = (wTop + wBot) / 2 - 0.12 * Hf; // (the horizon is at -0.12 in the frame)
        gl.uniform2f(uRes, cv.width, cv.height);
        gl.uniform4f(uBox, cx * sc, (cy - Hf / 2) * sc, 0, Hf * sc);
        gl.uniform1f(uCamZ, t * 0.045);
        gl.uniform2f(uGM, (mx * cr.width - cx) / Hf, (cy - (1 - my) * cr.height) / Hf);
      }
      gl.uniform2f(uMouse, mx, my);
      gl.uniform1f(uReveal, k * k * (3 - 2 * k)); // eases in and out
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    let raf = 0;
    let alive = true;
    let visible = true;
    let clock = 0;
    let tPrev = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible) {
        tPrev = now;
        return;
      }
      if (!tPrev) tPrev = now;
      const dt = Math.min(0.05, (now - tPrev) / 1000);
      clock += dt;
      tPrev = now;
      mx += (mtx - mx) * Math.min(1, dt * 2.2);
      my += (mty - my) * Math.min(1, dt * 2.2);
      stirT *= Math.exp(-dt * 0.7);
      stirV += (stirT - stirV) * Math.min(1, dt * 1.6);
      draw(clock);
    };
    draw(0);

    const begin = () => {
      if (!alive) return;
      if (still) {
        draw(30);
        return;
      }
      raf = requestAnimationFrame(frame);
      const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
      io.observe(cv);
      cleanup.push(() => io.disconnect());
    };

    const html = document.documentElement;
    if (!html.hasAttribute("data-loading")) begin();
    else {
      const mo = new MutationObserver(() => {
        if (!html.hasAttribute("data-loading")) {
          mo.disconnect();
          begin();
        }
      });
      mo.observe(html, { attributes: true, attributeFilter: ["data-loading"] });
      cleanup.push(() => mo.disconnect());
    }

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cleanup.forEach((f) => f());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <canvas key={key} ref={cvRef} style={{ width: "100%", height: "100%", display: "block" }} />
    </div>
  );
}
