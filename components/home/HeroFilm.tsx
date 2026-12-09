"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { SCHEMES, inkPalette } from "@/lib/painting";
import { ambience } from "@/lib/ambience";
import type { InkPalette } from "./HeroInk";

/** The AI agent case study's terracotta: its closing painting's wash. */
const GREY = inkPalette(SCHEMES.charcoal); // the home page's dark grey: the ground, the smoke and the paint it leaves

/**
 * The home hero as a short film, like a car being revealed on a stage.
 *
 *  1. The colour blooms in: the warm watercolour wash behind everything.
 *  2. Smoke rolls in low across the floor, light glows through it from behind, motes drift and glint.
 *  3. Far back in the smoke the beetle appears, face to face with you, at your eye level, and walks towards you,
 *     coming out of the haze and into focus.
 *  4. Close in front of you it stops, lifts its wing cases, unfolds its wings and rises up and away over you.
 *  5. The smoke settles, and after a while it walks in again.
 *
 * The beetle is a 3D model painted with its own watercolour (hero-beetle-v7-core / -wing); the camera has a shallow
 * depth of field and a soft glow, like a lens. Nothing starts until the opening loader has gone; with reduced motion one
 * still frame of the beetle close up is drawn.
 */

export const WING = "/images/site/hero-beetle-v7-wing.webp";
const WING_BASE = [0.0603, 0.4627];
const WING_ASPECT = 766 / 1282;

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const lin = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);

/** A soft, torn puff of smoke, drawn once into a canvas. */
function smokeTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const img = g.createImageData(256, 256);
  const h = (x: number, y: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const vn = (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    return h(ix, iy) * (1 - u) * (1 - v) + h(ix + 1, iy) * u * (1 - v) + h(ix, iy + 1) * (1 - u) * v + h(ix + 1, iy + 1) * u * v;
  };
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const dx = (x - 128) / 128;
      const dy = (y - 128) / 128;
      const d = Math.sqrt(dx * dx + dy * dy);
      let n = 0;
      let a = 0.5;
      let f = 3;
      for (let o = 0; o < 4; o++) {
        n += a * vn(x / 256 * f + o * 7, y / 256 * f + o * 3);
        f *= 2;
        a *= 0.5;
      }
      const v = Math.max(0, 1 - d) ** 1.6 * (0.35 + 0.9 * n);
      const i = (y * 256 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.min(255, v * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * The wing, drawn: no fill at all, only its outline and its veins, in fine white ink strokes taken from the beetle's own
 * painted wing.
 */
/** `even`: the simple drawing (loader, icon, assistant): one fine, steady outline and nothing inside it. */
export function drawnWing(img: HTMLImageElement, rgb: [number, number, number] = [246, 246, 246], width = 0, even = false) {
  // `width`: draw it at this width (a small beetle's wing is drawn small, so its outline keeps a steady, fine weight)
  const w = width || img.width;
  const h = width ? Math.round((img.height * width) / img.width) : img.height;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h);
  const p = d.data;
  const a0 = new Float32Array(w * h);
  const l0 = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    a0[i] = p[i * 4 + 3] / 255;
    l0[i] = (p[i * 4] * 0.3 + p[i * 4 + 1] * 0.59 + p[i * 4 + 2] * 0.11) / 255;
  }
  // the same wing, blurred: a vein is a thin line darker than what is round it; a dark patch is not a vein
  const bc = document.createElement("canvas");
  bc.width = w;
  bc.height = h;
  const bg = bc.getContext("2d")!;
  bg.filter = `blur(${Math.max(3, Math.round(w / 220))}px)`;
  bg.drawImage(img, 0, 0, w, h);
  const bd = bg.getImageData(0, 0, w, h).data;
  const out = g.createImageData(w, h);
  const q = out.data;
  const root = (x: number) => {
    const u = (x / w - WING_BASE[0]) / 0.16;
    return u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u); // the wing fades in from where it meets the body
  };
  const ink = (o: number, a: number) => {
    a *= root(o % w);
    q[o * 4] = rgb[0];
    q[o * 4 + 1] = rgb[1];
    q[o * 4 + 2] = rgb[2];
    q[o * 4 + 3] = Math.max(q[o * 4 + 3], Math.round(255 * a));
  };
  if (even) {
    // the simple drawing: the wing's silhouette, softened so its small holes close up, and one fine line round its edge
    const sc = document.createElement("canvas");
    sc.width = w;
    sc.height = h;
    const sg = sc.getContext("2d")!;
    sg.filter = `blur(${Math.max(2, Math.round(w / 70))}px)`;
    sg.drawImage(img, 0, 0, w, h);
    const sd = sg.getImageData(0, 0, w, h).data;
    const A = (o: number) => sd[o * 4 + 3] / 255;
    for (let y = 2; y < h - 2; y++) {
      for (let x = 2; x < w - 2; x++) {
        const o = y * w + x;
        if (A(o) < 0.06) continue;
        if (A(o - 2) < 0.06 || A(o + 2) < 0.06 || A(o - 2 * w) < 0.06 || A(o + 2 * w) < 0.06) ink(o, 0.9);
      }
    }
    g.putImageData(out, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  }
  const st = Math.max(3, Math.round(w / 260));
  // a pressure that rises and falls along the edge, so the outline reads as a hand-drawn stroke
  const pressure = (x: number, y: number) => (even ? 0.75 : 0.55 + 0.45 * Math.sin(x * 0.011 + Math.sin(y * 0.017) * 2.2) * Math.sin(y * 0.009 + 1.3)); // `even`: one steady line
  for (let y = st; y < h - st; y++) {
    for (let x = st; x < w - st; x++) {
      const o = y * w + x;
      if (a0[o] < 0.08) continue;
      const pr = pressure(x, y);
      const k = even ? 2 : Math.round(st * (0.5 + 0.7 * pr)); // even: a fine, steady outline
      if (a0[o - k] < 0.08 || a0[o + k] < 0.08 || a0[o - k * w] < 0.08 || a0[o + k * w] < 0.08) ink(o, 0.75 + 0.25 * pr);
      else if (a0[o] > 0.3 && !even) {
        // the veins: only thin dark lines, never a filled patch
        const bl = (bd[o * 4] * 0.3 + bd[o * 4 + 1] * 0.59 + bd[o * 4 + 2] * 0.11) / 255;
        const v = (bl - l0[o] - 0.05) * 7;
        if (v > 0) ink(o, Math.min(1, v) * (0.55 + 0.45 * pr));
      }
    }
  }
  g.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; // drawn as is, by its own shader
  t.anisotropy = 8;
  return t;
}

/**
 * The wing as a cloud of fine dots, like sand blown into the shape of a petal: dense along the veins and the edge, thin in
 * the membrane. Each dot is placed on the wing's own arched surface; the dots along its edge are marked, so they can drift
 * off and dissolve into the air.
 */
export function stippledWing(img: HTMLImageElement, WL: number, N: number) {
  const W = 420;
  const H = Math.round((W * img.height) / img.width);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  g.clearRect(0, 0, W, H);
  g.filter = "blur(4px)";
  g.drawImage(img, 0, 0, W, H);
  const bd = g.getImageData(0, 0, W, H).data;
  const A = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : d[(y * W + x) * 4 + 3] / 255);
  const L = (o: number, src: Uint8ClampedArray) => (src[o * 4] * 0.3 + src[o * 4 + 1] * 0.59 + src[o * 4 + 2] * 0.11) / 255;
  const HW = WL * WING_ASPECT;
  const pos: number[] = [];
  const seed: number[] = [];
  const edge: number[] = [];
  let tries = 0;
  while (pos.length / 3 < N && tries < N * 60) {
    tries++;
    const x = Math.floor(Math.random() * W);
    const y = Math.floor(Math.random() * H);
    const a = A(x, y);
    if (a < 0.06) continue;
    const o = y * W + x;
    const u = x / W;
    if (u < WING_BASE[0] + 0.02) continue;
    const vein = Math.max(0, Math.min(1, (L(o, bd) - L(o, d) - 0.03) * 8));
    let e = 0;
    for (let k = 0; k < 8; k++) {
      const an = (k / 8) * Math.PI * 2;
      if (A(Math.round(x + Math.cos(an) * 7), Math.round(y + Math.sin(an) * 7)) < 0.06) e = 1;
    }
    // where it meets the body it is barely there; it thickens outwards
    const root = Math.min(1, (u - WING_BASE[0]) / 0.18);
    // thick along the rim, a light sprinkle across the wing itself
    const dens = (e ? 0.95 : 0.12) * root;
    if (Math.random() > dens) continue;
    const px = (u - WING_BASE[0]) * WL;
    const pz = (WING_BASE[1] - y / H) * HW;
    const cc = 1 - y / H;
    const xn = px / WL;
    const py = 0.07 * WL * Math.sin(Math.PI * cc) * Math.min(1, xn * 2.5) + 0.08 * WL * xn * xn + (Math.random() - 0.5) * 0.012 * WL;
    pos.push(px, py, pz);
    // outward from the middle of the wing, a little up: the way its loose dust drifts
    const ox = px - 0.45 * WL;
    const oz = pz;
    const ol = Math.hypot(ox, oz) || 1;
    seed.push(0.6 + Math.random() * (e ? 1.3 : 0.9), Math.random(), ox / ol + (Math.random() - 0.5) * 0.6, oz / ol + (Math.random() - 0.5) * 0.6);
    edge.push(!e ? 0.08 : Math.random() < 0.35 ? 0.15 : 0.55 + 0.45 * Math.random()); // the sprinkle stays; at the rim some hold, most drift off
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 4));
  geo.setAttribute("aEdge", new THREE.Float32BufferAttribute(edge, 1));
  return geo;
}

/* ---------------- the sketch: the beetle drawn in ink over white, like the drawings in the case studies ---------------- */
const SKETCH_VS = `
varying vec3 vN; varying vec3 vV; varying vec3 vObj; varying float vDepth;
void main(){
  vObj = position;
  vN = normalize(normalMatrix * normal);
  vec3 pos = position;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vV = normalize(-mv.xyz);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const SKETCH_FS = `
varying vec3 vN; varying vec3 vV; varying vec3 vObj; varying float vDepth;
uniform vec3 ink;
uniform float fogNear; uniform float fogFar; uniform float time; uniform float px;
uniform float merid; uniform float rings; uniform float hatchAmt; uniform float weight; uniform float even; uniform float stripes; uniform float objPress; uniform float meridAng; uniform float backLines; uniform float waver; uniform float sketch; uniform float solid; uniform float seam;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// a line along whole numbers of x, about wpx pixels wide whatever the size on screen
float lineAt(float x, float wpx){
  float d = abs(fract(x + 0.5) - 0.5);
  float fw = max(fwidth(x), 1e-5);
  return 1.0 - smoothstep(wpx * 0.5, wpx * 0.5 + 0.9, d / fw);
}
void main(){
  vec3 N = normalize(vN); vec3 V = normalize(vV);
  if (!gl_FrontFacing) N = -N;
  // the drawing boils a little, as if redrawn a few times a second
  float boil = floor(time * 5.0) * (1.0 - objPress); // objPress: a steady drawing, never redrawn
  vec2 fc = gl_FragCoord.xy / px;
  // the pressure of the pen rises and falls along each line, so it swells and tapers like the loader's strokes
  float pressure = mix(0.45 + 1.0 * noise(fc * 0.04 + boil * 3.1), 1.0, even); // even: one steady width, as the loader lines
  // objPress: the swell of each line belongs to the beetle, not to the screen, so it holds its shape as it moves
  // a hand's pressure: each line swells and thins as it goes, as a pen does in a sketch
  pressure = mix(pressure, 0.5 + 0.95 * noise(vObj.xz * 6.0 + vObj.y * 4.0), objPress);
  // sketch: a pen in a hand, the line a little heavier here and lighter there along its length (fixed on the beetle)
  // (the large drawn parts, the shell and body, vary most; the fine legs and feelers stay whole)
  // the outline: where the surface turns away from you
  float ndv = abs(dot(N, V));
  float fw = max(fwidth(ndv), 1e-4);
  // sketch: every line the same fine width, the outline included (one pen for the whole drawing)
  // sketch: the earlier drawing's brush: each stroke swells and thins along its length (fixed on the beetle, so it holds as it moves)
  float brush = mix(1.0, 0.78 + 0.44 * noise(vObj.xz * 5.0 + vObj.y * 4.0 + 7.3), sketch); // a hand's pressure: the same pen, a little heavier and lighter as it goes
  float wpx = mix(1.7 * weight * pressure * px, 1.1 * px * brush, sketch); // sketch: the outline exactly as wide as every line inside it // (an edge line reads a little lighter than a line across: drawn a touch wider so they look the same)
  float a = 1.0 - smoothstep(wpx, wpx + 1.0, ndv / fw);
  a *= mix(mix(0.7 + 0.3 * smoothstep(0.15, 0.35, noise(fc * 0.025 + boil * 1.3 + 9.0)), 1.0, even), 1.0, objPress);
  // objPress: the ink is lighter in places, where the pen barely touched (on the beetle itself, so it holds as it moves)
  float inkFlow = mix(1.0, 0.62 + 0.38 * smoothstep(0.2, 0.55, noise(vObj.xz * 10.0 + vObj.y * 7.0 + 3.0)), objPress);
  a *= inkFlow;
  vec3 L = normalize(vec3(-0.45, 0.75, 0.55));
  float n = dot(N, L) * 0.5 + 0.5;
  // a hand's line wavers a little (objPress: the waver belongs to the beetle, so it never shimmers as it moves)
  float jit = (noise(vObj.xz * 7.0 + boil) - 0.5) * mix(0.1 * (1.0 - even), 0.16, objPress);
  // waver: a hand's line, one steady width but never ruler-straight (the waver is on the beetle, so it holds as it moves)
  jit += (noise(vObj.xz * 4.0 + vObj.y * 3.0 + 5.0) - 0.5) * waver;
  // lines drawn across the form, so it reads round: along the wing cases (and the seam), around the body
  // backLines: how much of the stripes the inside of a shell shows (an open shell's inside, striped too, reads as a dark patch)
  float face = gl_FrontFacing ? 1.0 : backLines;
  if (merid > 0.0) {
    // meridAng: the stripes run round the curve of the shell (as a real wing case's grooves), so they show from above and
    // from the side alike; otherwise they are straight lines along it, as seen from above
    float m = mix(abs(vObj.x) * merid, atan(vObj.y + 0.09, abs(vObj.x)) * merid * 0.42, meridAng);
    // round the curve, the grooves run together at the tail: they stop short of it, as a wing case's grooves do
    // and as the pen lifts near the tail, each groove thins to a point
    float tail = mix(1.0, smoothstep(-0.86, -0.5, vObj.z), meridAng);
    // objPress: a clean line, not shaded by the light (shading turns a bunch of lines into a grey patch)
    float lit = mix(0.5 + 0.5 * n, 1.0, max(objPress, even)); // even: one ink, never shaded
    a = max(a, lineAt(m + jit, mix(1.2 * pressure * px * tail, 1.1 * px * brush, sketch)) * smoothstep(0.03, 0.07, abs(vObj.x)) * lit * stripes * face * inkFlow * mix(smoothstep(0.0, 0.25, tail), smoothstep(0.02, 0.06, tail), sketch)); // sketch: a stripe ends crisply, as an ink stroke does, not in a grey fade
    a = max(a, lineAt(vObj.x + jit * 0.06, mix(1.6, 1.1 * brush, sketch) * px) * stripes * face * seam);
  }
  if (rings > 0.0) a = max(a, lineAt(vObj.z * rings + jit, mix(1.1 * pressure, 1.1 * brush, sketch) * px) * mix(0.45 + 0.55 * n, 1.0, max(objPress, even)) * stripes * face * inkFlow);
  // stippled light: fine dots of ink where the light falls, thicker where it is brightest, as in a stipple drawing
  if (hatchAmt > 0.0) {
    vec2 q = fc / 3.2;
    vec2 cell = floor(q);
    vec2 jit = vec2(hash(cell + 1.7), hash(cell + 8.3)) - 0.5;
    float dd = length(fract(q) - 0.5 - jit * 0.5);
    float dotv = 1.0 - smoothstep(0.16, 0.3, dd);
    float dens = smoothstep(0.5, 0.95, n) * 0.6 * hatchAmt;
    a = max(a, dotv * step(hash(cell + 3.1), dens) * 0.85);
  }
  // sketch: the pen lifts now and then, so lines stop short and start again; nothing is closed off neatly
  // sketch: solid ink, the line full and dark along its whole length (no breaks, no grey)
  a = mix(a, smoothstep(0.05, 0.6, a), sketch); // fine ink, dark where it is drawn
  // a live pen: the ink runs a little lighter and darker along each line (never thicker or thinner)
  // (solid black ink: no lighter patches)
  // solid: the part is drawn in solid ink (the legs and feelers of the ink beetle)
  a = max(a, solid);
  // far back in the haze the drawing fades
  a *= 1.0 - smoothstep(fogNear, fogFar, vDepth);
  // nothing is filled: only the ink shows; the paper is left as it is
  // full ink, as a wing's outline and veins
  gl_FragColor = vec4(ink * a, a);
}`;

export type SketchU = { time: { value: number }; fogNear: { value: number }; fogFar: { value: number }; px: { value: number }; ink?: { value: THREE.Vector3 }; even?: { value: number }; objPress?: { value: number }; edge?: { value: THREE.Vector2 }; meridAng?: { value: number }; backLines?: { value: number }; waver?: { value: number }; sketch?: { value: number } };
type Lines = { merid?: number; rings?: number; hatch?: number; weight?: number };
const INK = new THREE.Vector3(0.96, 0.96, 0.96); // pure white ink, no warmth: white and grey only
function sketchMaterial(shared: SketchU, lines: Lines = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: SKETCH_VS,
    fragmentShader: SKETCH_FS,
    side: THREE.DoubleSide, // the inside of the shell is drawn too, so an open or turned shell never shows an empty hole
    uniforms: {
      time: shared.time,
      fogNear: shared.fogNear,
      fogFar: shared.fogFar,
      px: shared.px,
      ink: shared.ink ?? { value: INK },
      even: shared.even ?? { value: 0 },
      stripes: { value: 1 }, // how much of its drawn stripes or rings show (1: all)
      objPress: shared.objPress ?? { value: 0 },
      meridAng: shared.meridAng ?? { value: 0 },
      backLines: shared.backLines ?? { value: 1 },
      waver: shared.waver ?? { value: 0 },
      sketch: shared.sketch ?? { value: 0 },
      solid: { value: 0 },
      seam: { value: 1 }, // the line along the inner edge of a wing case
      merid: { value: lines.merid ?? 0 },
      rings: { value: lines.rings ?? 0 },
      hatchAmt: { value: lines.hatch ?? 0 },
      weight: { value: lines.weight ?? 1 },
    },
  });
}

/**
 * Fine dust on a body part's surface, like the wings: it gathers along the part's outline as you see it, thin across its
 * face, and the dust on the outline drifts off and fades, always renewed.
 */
const BODY_DUST_VS = `attribute vec3 aN; attribute vec4 aSeed;
  uniform float time; uniform float proj; uniform float fogNear; uniform float fogFar; uniform float amt;
  varying float vA;
  void main(){
    float life = fract(time * 0.2 + aSeed.y);
    vec3 n = normalize(aN);
    // most of the dust streams out from the body into the air round it, a wide soft cloud; the rest holds its outline
    vec3 dir = normalize(n + vec3(sin(aSeed.y * 51.0), cos(aSeed.y * 23.0), sin(aSeed.y * 13.0)) * 0.6);
    vec3 p = position + dir * life * (0.15 + 0.9 * aSeed.w) * aSeed.z;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float depth = -mv.z;
    gl_PointSize = max(1.0, aSeed.x * 0.014 * proj / depth);
    float rim = 1.0 - abs(dot(normalize(normalMatrix * n), normalize(-mv.xyz)));
    float a = smoothstep(0.35, 0.95, rim) * 0.95 + 0.1;
    vA = mix(a, 0.55, aSeed.z * smoothstep(0.0, 0.25, life)) * mix(1.0, (1.0 - life) * (1.0 - life), aSeed.z) * (0.75 + 0.25 * sin(time * 2.1 + aSeed.y * 37.0)) * (1.0 - smoothstep(fogNear, fogFar, depth)) * amt;
  }`;
const BODY_DUST_FS = `varying float vA; uniform vec3 dcol;
  void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(dcol, vA * (1.0 - smoothstep(0.3, 0.5, r))); }`;
function surfaceDust(geo: THREE.BufferGeometry, n: number) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pa = g.attributes.position;
  const tris = pa.count / 3;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const areas: number[] = [];
  let total = 0;
  for (let t = 0; t < tris; t++) {
    a.fromBufferAttribute(pa, t * 3);
    b.fromBufferAttribute(pa, t * 3 + 1);
    c.fromBufferAttribute(pa, t * 3 + 2);
    total += e1.subVectors(b, a).cross(e2.subVectors(c, a)).length() / 2;
    areas.push(total);
  }
  const pos: number[] = [];
  const nor: number[] = [];
  const seed: number[] = [];
  for (let i = 0; i < n; i++) {
    const r = Math.random() * total;
    let lo = 0;
    let hi = tris - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (areas[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    a.fromBufferAttribute(pa, lo * 3);
    b.fromBufferAttribute(pa, lo * 3 + 1);
    c.fromBufferAttribute(pa, lo * 3 + 2);
    let u = Math.random();
    let v = Math.random();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const p = a.clone().addScaledVector(e1.subVectors(b, a), u).addScaledVector(e2.subVectors(c, a), v);
    const nn = new THREE.Vector3().crossVectors(e1, e2).normalize();
    pos.push(p.x, p.y, p.z);
    nor.push(nn.x, nn.y, nn.z);
    seed.push(Math.random() < 0.14 ? rnd(1.6, 2.8) : 0.45 + Math.random() * 0.9, Math.random(), Math.random() < 0.8 ? 1 : 0, Math.random() * (0.35 + 0.65 * Math.random())); // some larger motes among the fine ones // most stream out, many far, into a wide cloud round it
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("aN", new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 4));
  return out;
}

/* ---------------- the beetle ---------------- */
// how big the body is against its wings, and so how high it stands: its legs reach 0.28 of its own units below its middle,
// so at this size its feet rest exactly on the floor, each on its own shadow
export const BODY = 0.47;
const STAND = 0.28 * BODY;
/** Its own units: about 1 long, head towards +z, back up +y. Painted from above with the top-view watercolour. */
/** `look`: its ink (sRGB 0–1; white in the films), how much of its dust to scatter (1 in the films) and how large its wings
 * are against its body (1 in the films, where the wings lead). */
export type BeetleLook = { ink?: [number, number, number]; dust?: [number, number, number]; dots?: number; wingK?: number };
export function buildBeetle(wingTex: THREE.Texture, wingDots: THREE.BufferGeometry, sk: SketchU, proj: number, size = 5, look: BeetleLook = {}) {
  const inkC = look.ink ?? [0.95, 0.95, 0.95];
  const dustA = look.dust ?? [0.97, 0.97, 0.97];
  const dustB: [number, number, number] = look.dust ? [look.dust[0] * 0.8 + 0.2 * 0.74, look.dust[1] * 0.8 + 0.2 * 0.74, look.dust[2] * 0.8 + 0.2 * 0.74] : [0.74, 0.74, 0.74];
  const wingK = look.wingK ?? 0.5;
  const dotsK = look.dots ?? 1;
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = STAND; // standing tall on its feet: they just touch the floor
  root.add(body);

  // drawn, not painted: only lines of white ink, nothing filled
  // drawn as the wings are: a clear outline, the lines of its shell like a wing's veins, and the dust over it
  const shell = sketchMaterial(sk, { merid: 6, weight: 1.25 });
  const front = sketchMaterial(sk, { rings: 7, weight: 1.15 });
  const black = sketchMaterial(sk, { weight: 1.1 }); // the eyes, drawn with the same line as the body
  const cream = sketchMaterial(sk, { weight: 0.8 });
  const legMat = sketchMaterial(sk, { weight: 0.9 });
  const amber = legMat;
  const bellyMat = sketchMaterial(sk, { rings: 3, weight: 1.1 });

  const mapTop = (g: THREE.BufferGeometry, front: number, back: number, halfW: number, rowFront: number, rowBack: number) => {
    const p = g.attributes.position;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const u = (512 + (p.getX(i) / halfW) * 184) / 1024;
      const k = (front - p.getZ(i)) / (front - back);
      const row = rowFront + k * (rowBack - rowFront);
      uv[i * 2] = u;
      uv[i * 2 + 1] = 1 - row / 1024;
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return g;
  };

  // abdomen
  const bellyG = new THREE.SphereGeometry(1, 32, 20);
  mapTop(bellyG, 1, -1, 1, 420, 760);
  const belly = new THREE.Mesh(bellyG, bellyMat);
  belly.scale.set(0.32, 0.17, 0.44); // a full, rounded underside
  belly.position.set(0, 0.0, -0.08);
  belly.castShadow = true;
  body.add(belly);

  // wing cases: two half domes hinged at the front of the seam
  const cases: THREE.Group[] = [];
  for (const side of [1, -1]) {
    // a high, full oval: each case is one closed half of the round body, so from no side is there an open rim or a
    // glimpse of the parts inside; the underside is a flatter curve
    const g = new THREE.SphereGeometry(1, 48, 32, side > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI, 0, Math.PI);
    {
      const pa = g.attributes.position;
      for (let i = 0; i < pa.count; i++) if (pa.getY(i) < 0) pa.setY(i, pa.getY(i) * 0.45);
      g.computeVertexNormals();
    }
    g.scale(0.42, 0.4, 0.5);
    g.translate(0, 0.0, -0.06);
    mapTop(g, 0.41, -0.53, 0.4, 381, 794);
    const hinge = new THREE.Group();
    hinge.position.set(0, 0.09, 0.37);
    g.translate(0, -0.09, -0.37);
    const m = new THREE.Mesh(g, shell);
    m.castShadow = true;
    hinge.add(m);
    body.add(hinge);
    cases.push(hinge);
  }

  // the shield, black and glossy with two cream patches
  const shieldG = new THREE.SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2);
  shieldG.scale(0.33, 0.22, 0.17);
  mapTop(shieldG, 0.17, -0.17, 0.34 * 0.72, 250, 381);
  const shield = new THREE.Mesh(shieldG, front);
  shield.position.set(0, 0.0, 0.44);
  shield.castShadow = true;
  body.add(shield);
  for (const s of [1, -1]) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), cream);
    p.scale.set(0.11, 0.07, 0.08);
    p.position.set(s * 0.2, 0.08, 0.5);
    body.add(p);
  }

  // the head, its big glossy eyes, pale spots and the mouth
  const pupils: THREE.Object3D[] = [];
  const head = new THREE.Group();
  head.position.set(0, 0.0, 0.58);
  body.add(head);
  const skullG = new THREE.SphereGeometry(1, 28, 18);
  skullG.scale(0.17, 0.11, 0.11);
  mapTop(skullG, 0.11, -0.11, 0.17 * 0.5, 176, 250);
  const skull = new THREE.Mesh(skullG, front);
  skull.castShadow = true;
  head.add(skull);
  for (const s of [1, -1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), black);
    eye.position.set(s * 0.12, 0.02, 0.05);
    // its eyes, drawn in 3D with the same pen as the body: the round eye, and on it, turned to you, the rounded lens of
    // its iris standing a little proud of the eye (its outline a circle on the eye, in the same fine line), with the
    // pupil a dot of solid ink at its crown
    const pupil = new THREE.Group();
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.035, 24, 16), black);
    iris.position.set(0, 0, 0.07);
    pupil.add(iris);
    const dotMat = sketchMaterial(sk, { weight: 1.1 });
    dotMat.uniforms.solid.value = 1;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 12), dotMat);
    dot.position.set(0, 0, 0.097);
    pupil.add(dot);
    eye.add(pupil);
    pupils.push(pupil);
    head.add(eye);
    const spot = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), cream);
    spot.scale.set(0.035, 0.025, 0.02);
    spot.position.set(s * 0.05, 0.06, 0.1);
    head.add(spot);
  }
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), legMat);
  mouth.scale.set(0.07, 0.04, 0.05);
  mouth.position.set(0, -0.06, 0.1);
  head.add(mouth);

  // antennae: each a slender line in five jointed pieces, ending in a small club; every joint bends, so they curl and feel the air
  const antennae: THREE.Group[] = [];
  const antSeg = (len: number, r0: number, r1: number) => {
    const g = new THREE.CylinderGeometry(r1, r0, len, 8);
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, len / 2);
    return g;
  };
  for (const s of [1, -1]) {
    const a = new THREE.Group();
    a.position.set(s * 0.06, 0.05, 0.1);
    const joints: THREE.Group[] = [];
    let parent: THREE.Group = a;
    const lens = [0.07, 0.065, 0.06, 0.055, 0.05];
    lens.forEach((len, i) => {
      const j = new THREE.Group();
      if (i > 0) j.position.z = lens[i - 1];
      j.add(new THREE.Mesh(antSeg(len, 0.012 - i * 0.0012, 0.011 - i * 0.0012), legMat));
      parent.add(j);
      joints.push(j);
      parent = j;
    });
    const club = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), amber);
    club.scale.set(0.02, 0.016, 0.042);
    club.position.z = lens[lens.length - 1] + 0.03;
    parent.add(club);
    a.userData.joints = joints;
    head.add(a);
    antennae.push(a);
  }

  // six legs: thigh, shin and foot, jointed
  type Leg = { yawBase: number; hip: THREE.Group; knee: THREE.Group; root: THREE.Group; side: number; phase: number; row: number };
  const legs: Leg[] = [];
  const seg = (len: number, r: number, mat = legMat) => {
    const g = new THREE.CylinderGeometry(r * 0.8, r, len, 8);
    g.rotateZ(-Math.PI / 2);
    g.translate(len / 2, 0, 0);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true;
    return m;
  };
  [0.32, 0.1, -0.14].forEach((z, i) => {
    for (const side of [1, -1]) {
      const yaw = i === 0 ? 0.6 : i === 1 ? 0.05 : -0.5; // front legs reach forward, back legs back
      const root = new THREE.Group();
      root.position.set(side * 0.2, 0.0, z);
      const yawBase = side > 0 ? -yaw : Math.PI + yaw;
      root.rotation.y = yawBase;
      const hip = new THREE.Group();
      hip.rotation.z = 0.35;
      root.add(hip);
      hip.add(seg(0.24, 0.022));
      const knee = new THREE.Group();
      knee.position.x = 0.24;
      knee.rotation.z = -1.85;
      hip.add(knee);
      knee.add(seg(0.31, 0.015));
      const ankle = new THREE.Group();
      ankle.position.x = 0.31;
      ankle.rotation.z = 0.95;
      knee.add(ankle);
      ankle.add(seg(0.1, 0.012, amber));
      body.add(root);
      legs.push({ yawBase, hip, knee, root, side, phase: (i % 2 === 0) === side > 0 ? 0 : Math.PI, row: i });
    }
  });

  // wings: the beetle's own painted wings, folded under the cases until it flies
  const WL = 3.7; // the wings lead, a little smaller
  const wg = new THREE.PlaneGeometry(WL, WL * WING_ASPECT, 28, 14);
  wg.translate(-(WING_BASE[0] - 0.5) * WL, -(0.5 - WING_BASE[1]) * WL * WING_ASPECT, 0);
  wg.rotateX(Math.PI / 2); // flat, the front edge forwards (+z)
  // a real wing is not flat: it arches along its chord and its tip curls up a little, so it keeps its shape seen from the side
  {
    const pa = wg.attributes.position;
    const zs: number[] = [];
    for (let i = 0; i < pa.count; i++) zs.push(pa.getZ(i));
    const z0 = Math.min(...zs);
    const z1 = Math.max(...zs);
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i) / WL;
      const c = (pa.getZ(i) - z0) / (z1 - z0);
      pa.setY(i, 0.07 * WL * Math.sin(Math.PI * c) * Math.min(1, x * 2.5) + 0.08 * WL * x * x);
    }
    wg.computeVertexNormals();
  }
  // the wings: nothing but their drawn outline and veins
  // seen edge-on, or right up against the lens, a drawn wing becomes a fan of sharp streaks: there it softly fades away
  const wingMat = new THREE.ShaderMaterial({
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vD;
      void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; uniform float fogNear; uniform float fogFar; uniform vec2 edge; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vD;
      void main(){
        vec4 c = texture2D(map, vUv);
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float a = c.a * smoothstep(edge.x, edge.y, facing) * smoothstep(2.4, 3.6, vD) * (1.0 - smoothstep(fogNear, fogFar, vD)); // the wing is drawn; the dust lives only round its edge
        gl_FragColor = vec4(c.rgb, a);
      }`,
    uniforms: { map: { value: wingTex }, fogNear: sk.fogNear, fogFar: sk.fogFar, edge: sk.edge ?? { value: new THREE.Vector2(0.05, 0.28) } },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  // the wing itself: fine dust, held in its shape, its edges drifting off into the air
  const dustMat = new THREE.ShaderMaterial({
    vertexShader: `attribute vec4 aSeed; attribute float aEdge;
      uniform float time; uniform float proj; uniform float px; uniform float WL;
      varying float vA; varying float vT;
      void main(){
        vec3 p = position;
        float life = fract(time * 0.16 + aSeed.y);
        // the loose dust at the edge streams off and fades; it is always being replaced
        p += vec3(aSeed.z, 0.25, aSeed.w) * life * life * 0.16 * WL * aEdge;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float depth = -mv.z;
        gl_PointSize = max(1.0, aSeed.x * 0.0085 * WL * proj / depth);
        vec3 n = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));
        float facing = abs(dot(n, normalize(-mv.xyz)));
        float tw = 0.75 + 0.25 * sin(time * 2.3 + aSeed.y * 40.0);
        vA = mix(1.0, 1.0 - life, aEdge) * tw * mix(0.4, 1.0, smoothstep(0.05, 0.3, facing)) * smoothstep(1.6, 3.0, depth);
        vT = aSeed.y;
      }`,
    fragmentShader: `uniform float open; uniform float fogNear; uniform float fogFar; uniform vec3 dA; uniform vec3 dB; varying float vA; varying float vT;
      void main(){
        float r = length(gl_PointCoord - 0.5);
        float a = (1.0 - smoothstep(0.3, 0.5, r)) * vA * open * 0.85;
        vec3 col = mix(dA, dB, step(0.7, vT)); // white, with some soft grey among it (or the ink's own shades)
        gl_FragColor = vec4(col, a);
      }`,
    uniforms: { time: sk.time, proj: { value: proj }, px: sk.px, WL: { value: WL }, open: { value: 0 }, fogNear: sk.fogNear, fogFar: sk.fogFar, dA: { value: new THREE.Vector3(...dustA) }, dB: { value: new THREE.Vector3(...dustB) } },
    transparent: true,
    depthWrite: false,
  });
  const wings: THREE.Group[] = [];
  for (const side of [1, -1]) {
    const w = new THREE.Group();
    w.position.set(side * 0.1, 0.12, 0.28);
    w.rotation.order = "YXZ";
    const m = new THREE.Mesh(wg, wingMat);
    m.scale.x = side;
    m.renderOrder = 22;
    w.add(m);
    const dots = new THREE.Points(wingDots, dustMat);
    dots.scale.x = side;
    dots.renderOrder = 23;
    dots.frustumCulled = false;
    w.add(dots);
    body.add(w);
    wings.push(w);
  }

  // a larger beetle overall, its body a touch smaller against its wings
  // the body smaller, the wings as large as before
  root.scale.setScalar(size);
  body.scale.setScalar(BODY);
  for (const w of wings) w.scale.setScalar((0.88 / BODY) * wingK);
  // The drawing hides its own back lines, but must never blot out the smoke or haze behind it: each part is drawn twice,
  // first only into depth (after the smoke), then its ink, which lets everything behind show through its empty paper.
  const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide });
  const dustBody = new THREE.ShaderMaterial({
    vertexShader: BODY_DUST_VS,
    fragmentShader: BODY_DUST_FS,
    uniforms: { time: sk.time, proj: { value: proj }, fogNear: sk.fogNear, fogFar: sk.fogFar, amt: { value: 1 }, dcol: { value: new THREE.Vector3(...dustA) } },
    transparent: true,
    depthWrite: false,
  });
  const parts: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.ShaderMaterial && o.material.fragmentShader === SKETCH_FS) parts.push(o);
  });
  for (const m of parts) {
    const mat = m.material as THREE.ShaderMaterial;
    mat.transparent = true;
    mat.depthWrite = false;
    mat.depthFunc = THREE.LessEqualDepth;
    mat.blending = THREE.CustomBlending;
    mat.blendSrc = THREE.OneFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.renderOrder = 21;
    const d = new THREE.Mesh(m.geometry, depthOnly);
    d.renderOrder = 20;
    m.add(d);
  }
  // the dust: on the shell, the shield, the head and the underside
  for (const m of parts) {
    const g = m.geometry as THREE.BufferGeometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const size = g.boundingSphere!.radius * Math.max(m.scale.x, m.scale.y, m.scale.z);
    if (!(g instanceof THREE.SphereGeometry) || size < 0.15 || dotsK <= 0) continue;
    const dots = new THREE.Points(surfaceDust(g, Math.round((13000 + 40000 * Math.min(1, size * 2)) * dotsK)), dustBody);
    dots.renderOrder = 23;
    dots.frustumCulled = false;
    m.add(dots);
  }
  return { root, body, cases, wings, legs, antennae, head, mouth, WL, dustMat, dustBody, pupils, wingK };
}

/**
 * `place`: "top" for the short film at the top of the home page, "foot" for the taller ones at the foot of the pages. Each
 * flies its own way: at the top it keeps low in the box and glides; at the foot it uses the whole height, rising and
 * falling.
 */
export type FilmFrame = { x0: number; x1: number; y0: number; y1: number; hh0?: number }; // hh0: half the box's height, closed
/**
 * `frameRef`: the film covers the whole screen but is seen only through a window in it (the hero's box), given here on the
 * canvas (-1..1) and read live, so the window can open out to the whole screen while the beetle flies on. `box`: that
 * window's size in pixels when the film begins, so the beetle is drawn just as large as in a film of that size.
 */
export default function HeroFilm({ palette, place = "foot", from, full = false, wide = false, frameRef, box: boxPx }: { palette?: InkPalette; place?: "top" | "foot"; from?: "right" | "top-right"; full?: boolean; wide?: boolean; frameRef?: { current: FilmFrame }; box?: { w: number; h: number } } = {}) {
  const hostRef = useRef<HTMLDivElement>(null);
  // `wide`: the frame has opened out to fill the screen (read live, so the film never restarts for it)
  const wideRef = useRef(wide);
  wideRef.current = wide;
  const [key, setKey] = useState(0);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const TOP = false && place === "top";
    // only the film at the top of the home page opens with the beetle flying in from a side (each time the page is opened);
    // in every other film it is already there, in flight, when you scroll down to it
    // a film given `from` opens with the beetle flying in: from the right (top of the home page) or from the top right corner
    // (the foot of the home page, so it reads as the same beetle carrying on); the others have it already in flight
    const ENTERS = !!from;
    // the beetle is the same size on screen in every film: as in the tall film at the foot of the page, so in a shorter box
    // it is drawn larger; the room it keeps from the box's edges grows with it, so it is always seen whole
    // Every film is drawn as the tall one at the foot of the page: a shorter box (the top of the home page) shows a band
    // across the middle of that same frame. So the beetle, its lines, its dust, its size and its speed on screen are
    // exactly the same everywhere.
    // each film now fills half the width (the hero and the footer): the beetle is drawn to the box's own height, so it is in
    // proportion to its box and has room to roam all of it
    const VH = Math.max(200, host.getBoundingClientRect().height);
    const SIZE_K = VH / Math.max(200, host.getBoundingClientRect().height);
    // where its body (its feet, really) keeps to, as a share of the box: in the short film at the top it flies in the lower
    // part, so its body and its raised wings above it are in view; the tall film uses the whole height
    // it keeps low in the box (its raised wings are above its body), and may dip partly below the foot
    const FLOOR_N = (full ? -0.82 : -0.86) - (SIZE_K - 1) * 0.45;
    // it keeps to the lower part of the frame (its body and raised wings above it stay in view)
    // it roams the whole box, high and low, with its body and raised wings always in view
    // it keeps to the lower part of the box; filling the whole screen (`full`) it flies through all of it
    const CEIL_N = full ? 0.1 : FLOOR_N + 0.44;
    // further off than in the old full-width strip, so in a half-width box it is seen whole with room round it; and further
    // still in a box that is nearly as tall as it is wide, so it is the same size against the box's width everywhere
    const hb0 = host.getBoundingClientRect();
    const D_K = boxPx
      ? 0.56 * clamp(Math.max(200, boxPx.h) / Math.max(300, boxPx.w) / 0.62, 1, 1.4) * (Math.max(200, hb0.height) / Math.max(200, boxPx.h)) // seen through the box: as large as in a film the box's size
      : (full ? 3.2 * (1 + 0.85 * clamp((Math.max(200, hb0.height) / Math.max(300, hb0.width) - 0.65) / 0.25, 0, 1)) : 1) * 0.56 * clamp(Math.max(200, hb0.height) / Math.max(300, hb0.width) / 0.62, 1, 1.4); // a large beetle, close to you // one beetle everywhere: the same beetle, framed and flying as at the foot
    const CLAY = palette ?? GREY; // the painting's own colours: its smoke and the paint the beetle leaves take them
    const box = host.getBoundingClientRect();
    const PW = Math.max(300, Math.round(box.width));
    const PH = Math.max(200, Math.round(box.height));
    const aspect = PW / PH;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let alive = true;
    let raf = 0;
    const cleanup: (() => void)[] = [];

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 0); // see-through: the painting underneath is the very one from the case study
    const pr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(pr);
    renderer.setSize(PW, PH);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = false; // its shadow is a soft pool of shade, drawn below, not a hard cast shadow
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    host.appendChild(renderer.domElement);
    cleanup.push(() => {
      renderer.dispose();
      renderer.domElement.remove();
    });
    // A new size (the assistant opening beside the page, a window resized) is taken in place: the film keeps playing and
    // the beetle flies on, only the frame widens or narrows around it. It is built afresh only if the box grows much taller
    // than the frame it was made for.
    let fitW = PW;
    let fitH = PH;
    const ro = new ResizeObserver(() => {
      const r = host.getBoundingClientRect();
      const w = Math.max(300, Math.round(r.width));
      const h = Math.max(200, Math.round(r.height));
      if (w === fitW && h === fitH) return;
      fitW = w;
      fitH = h;
      const full = Math.max(VH, h);
      renderer.setSize(w, h);
      // taller than the frame it was made for (the film opening out to fill the screen): the view widens with it, and the
      // beetle grows a little with the frame (not as much), flying on, never restarting
      const k = h > VH ? Math.sqrt(h / VH) : 1;
      camera.fov = (2 * Math.atan(Math.tan((12 * Math.PI) / 180) * k) * 180) / Math.PI;
      camera.aspect = w / full;
      if (full > h + 1) camera.setViewOffset(w, full, 0, (full - h) / 2, w, h);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      glaze.scale.set((k * (w / h)) / aspect, k, 1); // the faint paint far behind keeps filling the frame
      if (!raf || !visible) renderer.render(scene, camera); // never a stretched frame while it is paused
    });
    ro.observe(host);
    cleanup.push(() => ro.disconnect());

    /* ---------------- stage, camera, light ---------------- */
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(24, PW / VH, 0.05, 80);
    if (VH > PH + 1) camera.setViewOffset(PW, VH, 0, (VH - PH) / 2, PW, PH); // the band of the tall frame this box shows
    const FLOOR = -3.4; // the ground far below the box, so it can dive out through the bottom as freely as anywhere
    const CAM = new THREE.Vector3(0, 1.4, 6); // a little above its flight, looking nearly level: it is seen from above and the side, low and high alike
    camera.position.copy(CAM);
    camera.lookAt(0, 0.3, 0);
    scene.add(camera);

    // the paint the beetle leaves on the painting: a small canvas it dabs into as it goes, shown as a faint dark grey
    // glaze far behind it, its edges ragged like wet paint; it slowly soaks away
    const PCW = 420;
    const PCH = Math.max(60, Math.round(PCW / aspect));
    const pc = document.createElement("canvas");
    pc.width = PCW;
    pc.height = PCH;
    const pg = pc.getContext("2d")!;
    const paintTex = new THREE.CanvasTexture(pc);
    paintTex.minFilter = paintTex.magFilter = THREE.LinearFilter;
    const glazeMat = new THREE.ShaderMaterial({
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
varying vec2 vUv;
uniform sampler2D paint; uniform vec3 col; uniform float time;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
void main(){
  vec2 w = (vec2(noise(vUv * 14.0 + time * 0.05), noise(vUv * 14.0 + 7.0 - time * 0.05)) - 0.5) * 0.03;
  float pv = texture2D(paint, vUv + w).a + (noise(vUv * 40.0) - 0.5) * 0.06;
  float body = smoothstep(0.05, 0.5, pv);
  float rim = smoothstep(0.05, 0.12, pv) * (1.0 - smoothstep(0.14, 0.32, pv));
  gl_FragColor = vec4(col, body * 0.11 + rim * 0.05); // faint: a breath of dark grey left where it went, never a stain
}`,
      uniforms: { paint: { value: paintTex }, col: { value: new THREE.Vector3(CLAY.deep[0] * 0.7, CLAY.deep[1] * 0.7, CLAY.deep[2] * 0.7) }, time: { value: 0 } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });
    const GD = 40;
    const gh = 2 * GD * Math.tan(((24 / 2) * Math.PI) / 180);
    const glaze = new THREE.Mesh(new THREE.PlaneGeometry(gh * aspect, gh), glazeMat);
    glaze.position.set(0, 0, -GD);
    glaze.renderOrder = -10;
    camera.add(glaze);
    let paintFade = 0;
    const ndc = new THREE.Vector3();
    const dab = (x: number, y: number, r: number, a: number) => {
      const gr = pg.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(255,255,255,${a})`);
      gr.addColorStop(0.6, `rgba(255,255,255,${a * 0.6})`);
      gr.addColorStop(1, "rgba(255,255,255,0)");
      pg.fillStyle = gr;
      pg.beginPath();
      pg.arc(x, y, r, 0, Math.PI * 2);
      pg.fill();
    };

    // the drawing's shared settings: the clock it boils to, and how it fades into the haze far back
    const sketchU = { time: { value: 0 }, fogNear: { value: 6.5 * D_K }, fogFar: { value: 20 * D_K }, px: { value: pr } };

    // one light, only for the beetle's soft shadow on the floor
    const key1 = new THREE.DirectionalLight(0xffffff, 1);
    key1.position.set(-3, 6, 5);
    key1.castShadow = true;
    key1.shadow.mapSize.set(2048, 2048);
    key1.shadow.radius = 3;
    key1.shadow.bias = -0.0005;
    const sc = key1.shadow.camera as THREE.OrthographicCamera;
    sc.left = -2.2;
    sc.right = 2.2;
    sc.top = 2.2;
    sc.bottom = -2.2;
    sc.near = 0.5;
    sc.far = 20;
    scene.add(key1);
    scene.add(key1.target);
    // its shadow: a soft, blurred pool of shade on the floor under it, wider and fainter the higher it flies, melting into
    // the painting rather than standing out against it
    const shadowTex = (() => {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const g = c.getContext("2d")!;
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (let k = 0; k <= 10; k++) {
        const x = k / 10;
        gr.addColorStop(x, `rgba(0,0,0,${Math.exp(-x * x * 4.5) * (1 - x)})`);
      }
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    })();
    const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, color: lin(0.13, 0.13, 0.13), transparent: true, opacity: 0, depthWrite: false });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.renderOrder = -5;
    scene.add(shadow);
    let shadowAmt = 0;

    /* ---------------- smoke and motes ---------------- */
    const smokeTex = smokeTexture();
    type Puff = { s: THREE.Sprite; base: THREE.Vector3; drift: number; spin: number; size: number; phase: number };
    const puffs: Puff[] = [];
    for (let i = 0; i < 70; i++) {
      const mat = new THREE.SpriteMaterial({ map: smokeTex, color: lin(...CLAY.pale).multiplyScalar(1.25), transparent: true, opacity: 0, depthWrite: false, fog: false });
      const s = new THREE.Sprite(mat);
      const base = new THREE.Vector3(rnd(-7, 7), rnd(0.05, i < 50 ? 0.7 : 2.2), rnd(-14, 3.5));
      const size = rnd(1.6, 4.2) * (i < 50 ? 1 : 1.5);
      s.scale.set(size * 1.6, size, 1);
      s.position.copy(base);
      s.renderOrder = 5;
      scene.add(s);
      puffs.push({ s, base, drift: rnd(0.08, 0.25) * (Math.random() < 0.5 ? -1 : 1), spin: rnd(-0.05, 0.05), size, phase: rnd(0, 6.28) });
    }
    /* ---------------- strokes in the air: short pen marks instead of bubbles ---------------- */
    const strokeMat = new THREE.ShaderMaterial({
      vertexShader: "attribute float alpha; uniform float proj; varying float vA; void main(){ vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.0, 0.022 * proj / -mv.z); }",
      fragmentShader: "varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.9), vA * (1.0 - smoothstep(0.3, 0.5, r))); }",
      uniforms: { proj: { value: (VH * pr) / (2 * Math.tan((12 * Math.PI) / 180)) } },
      transparent: true,
      depthWrite: false,
    });
    const makeStrokes = (n: number) => {
      const pos = new Float32Array(n * 6);
      const alpha = new Float32Array(n * 2);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("alpha", new THREE.BufferAttribute(alpha, 1));
      const lines = new THREE.Points(geo, strokeMat); // fine dust, each mote a pair of dots
      lines.frustumCulled = false;
      lines.renderOrder = 24;
      scene.add(lines);
      return { pos, alpha, geo };
    };
    // drifting in the air all the time: a few short marks, like the quick strokes round a sketch
    const N = 0; // no dust hanging over the whole picture: only what the beetle itself gives off
    const air = makeStrokes(N);
    const airSeed = Array.from({ length: N }, () => ({ x: rnd(-6, 6), y: rnd(0, 2.4), z: rnd(-9, 3.5), len: rnd(0.04, 0.12), ang: rnd(-0.6, 0.6), ph: rnd(0, 6.28), a: rnd(0.25, 0.6) }));

    /* ---------------- the film ---------------- */
    let beetle: ReturnType<typeof buildBeetle> | null = null;

    const WALK_FROM = -6; // far back in the smoke
    const WALK_TO = 1.5; // in front of you, but not too close
    const T_WALK0 = 1.2;
    const WALK_SPEED = 1.25;
    const T_STOP = T_WALK0 + (WALK_TO - WALK_FROM) / WALK_SPEED;
    const T_OPEN = T_STOP + 0.8;
    const T_LIFT = T_OPEN + 1.3;

    // after the intro it flies freely about the box, slowly, for as long as you look
    const T_FREE = T_LIFT + 2.8;
    // not always the walk-in: half the time the film opens with the beetle already there, peeping in at you
    const skipIntro = true; // the walk-in is set aside for now: it opens already looking at you
    const fly = { on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), target: new THREE.Vector3(), next: 0, yaw: 0, roll: 0, pts: [] as THREE.Vector3[], idx: 0, gone: 0, hidden: false, perch: false, face: false, climb: 0, exit: false, leaving: false, entered: false };
    const ndcNow = new THREE.Vector3();
    /* Its flight is a series of passes. It comes in from beyond one edge of the frame (a side, the top or the bottom), crosses
       the box on a diagonal through some point inside it, nearer or further, and goes out past another edge. Then it is gone
       for a moment, and comes back in from somewhere else. Now and then a pass ends not out of the frame but at the side it
       is heading for, where it settles and looks at you. */
    type Edge = "L" | "R" | "T" | "B";
    const edgePoint = (e: Edge, d0: number, out = new THREE.Vector3()) => {
      const d = d0;
      const [nx, ny] = e === "L" ? [-1.45, rnd(-0.9, -0.1)] : e === "R" ? [1.45, rnd(-0.9, -0.1)] : e === "T" ? [rnd(-0.8, 0.8), 1.6] : [rnd(-0.9, 0.9), -1.6];
      return onFrame(nx, ny, d, out);
    };
    let lastEdge: Edge = Math.random() < 0.5 ? "L" : "R";
    let lastPerchSide = 0;
    let introPending = false;
    let firstPass = true; // the first pass of a film given `from` comes in from that side
    let passesToLook = 4; // legs of its path before it next comes to look at you
    /* Straight across, one side to the other: it flies across the box from where it is to beyond the far side (or down
       and out through the bottom), on a gentle downward slant, without turning. Out of sight it turns round and comes back
       across the other way, at another height and distance. Now and then, on its way across, it stops to look at you:
       it hangs in front of you, or it settles at the side it is flying towards; then it carries on the way it was going. */
    /* A beetle's wandering flight, one leg at a time. Each leg sets off on a heading turned a little from the one before,
       in any direction on screen (across, up, down, on a slant), for a stretch, nearer or further: so the path bends and
       curves like a living thing, never the same twice. When it drifts out of the frame it carries on a little, then turns
       back in. It only stops to look at you where it already is: at the side or corner it has come to, or right where it
       is hanging in the middle. */
    let dirX: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    const wand = { h: -Math.PI / 2, d: 8.2, lastLook: 0, gap: 16 }; // gap: seconds until it next looks at you (different each time)
    const lift = (v: THREE.Vector3) => (v.y = Math.max(v.y, FLOOR + 0.35));
    /* Its flight: one unbroken path, made of passes. Each pass is a long, gently bowed line through the frame, from one
       edge to another, chosen at random: across (side to side), up or down (top to foot, foot to top), or corner to corner
       on a diagonal. It holds its line through the frame, so you only ever see it going on its way; past the far edge it is
       gone. Out there, out of sight, it swings round (sometimes at once, sometimes after a while) onto the line of its next
       pass and comes back in. It never turns round where you can see it, and its path never breaks.
       Looking at you: now and then, instead of a pass, it comes to a side and peeps in at you, only its head in the frame,
       its body outside; then it flies off on a pass. The film opens that way too.
       Its passes are planned against the frame you see it through (the hero's box, or the whole screen), and each pass,
       once begun, is a line on the screen itself, so the frame can open out around it while it flies. */
    const PATH_BOX = { yLo: FLOOR_N + 0.05, yHi: 0.75, look: [40, 65] };
    const PATH_FULL = { yLo: -0.8, yHi: 0.3, look: [40, 65] };
    let PATH = full ? PATH_FULL : PATH_BOX;
    const TAU = Math.PI * 2;
    // in flight its head is held up (as a flying beetle's is, body slanting up, wings above), higher still as it climbs and
    // nearly level as it comes down; and it lifts and dips its head a little now and then, never the same twice
    const FLY_PITCH = -0.3;
    const nodPh = [rnd(0, TAU), rnd(0, TAU)];
    const nodAt = (t: number) => 0.04 * Math.sin(t * 0.31 + nodPh[0]) + 0.015 * Math.sin(t * 0.83 + nodPh[1]);
    // the frame it is seen through, on the canvas (-1..1): the hero's box within the whole screen, or all of it
    const FULL_FRAME = { x0: -1, x1: 1, y0: -1, y1: 1 };
    const view = () => {
      const f = frameRef?.current ?? FULL_FRAME;
      return { cx: (f.x0 + f.x1) / 2, cy: (f.y0 + f.y1) / 2, hw: (f.x1 - f.x0) / 2, hh: (f.y1 - f.y0) / 2 };
    };
    const path = {
      sx: 0,
      sy: 0,
      d: 8.8,
      d0: 8.8,
      th: Math.PI, // its heading on screen (0: to the right, a quarter turn: up)
      w: 0,
      // the line of its pass, on the screen (across measured as up, so a line keeps its slant whatever the screen's shape)
      x0: 0,
      y0: 0,
      lx: -1,
      ly: 0,
      len: 1, // how far along the line the frame ends
      stage: 0, // how far back along the line (out of sight) it joins it, so it is on its line before any of it shows
      bend: 0, // how much the line bows, to one side or the other
      mode: "back" as "pass" | "out" | "turn" | "back", // on its pass; gone, flying on out there; out of sight, swinging round (and round the frame) onto its next heading; on its way back in
      goalTh: 0, // the heading of its next pass
      aim: null as number[] | null,
      bow0: 0,
      outUntil: 0,
      ph: [rnd(0, TAU), rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)],
      fq: [rnd(0.05, 0.075), rnd(0.11, 0.16), rnd(0.2, 0.28), rnd(0.035, 0.06)],
      nextLook: 0,
      peek: false,
      via: [] as number[][], // out of sight, on its way round the frame to where its next line begins
      boost: 1, // out of sight it flies faster, so it is never gone for long
      since: 0,
      hoverPlan: false,
      pullS: 0,
      hoverUntil: 0,
      turnIn: 0.26, // how far it is turned your way, side on (each pass a little different), and how it leans
      lean: 0,
      turnInGoal: 0.26,
      leanGoal: 0,
      wav: 0, // its sway either side of its line, and the sway's length and phase
      wl: 2,
      wph: 0,
      top: false, // this pass seen from above
      topK: 0, // how far it is turned to be seen from above (it turns only out of sight)
      lift: 0, // how far above the point it flies through its body is drawn, flying level (in frame heights)
    };
    const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    const REACH = 0.56; // how far its outline (wings spread) reaches from its centre, in its own units
    const camR = new THREE.Vector3();
    const camU = new THREE.Vector3();
    const pA = new THREE.Vector3();
    const pB = new THREE.Vector3();
    // where it is in the frame (-1..1 across and up) and how far its outline reaches from there
    const reach = (p: THREE.Vector3) => {
      const R = (beetle ? beetle.root.scale.x : 1) * REACH;
      const F = view();
      camR.setFromMatrixColumn(camera.matrixWorld, 0);
      camU.setFromMatrixColumn(camera.matrixWorld, 1);
      pA.copy(p).project(camera);
      pB.copy(p).addScaledVector(camR, R).project(camera);
      const rx = Math.abs(pB.x - pA.x) / F.hw;
      pB.copy(p).addScaledVector(camU, R).project(camera);
      const rv = Math.abs(pB.y - pA.y) / F.hh;
      // its raised wings reach well above its body, its legs only a little below it
      return { x: (pA.x - F.cx) / F.hw, y: (pA.y - F.cy) / F.hh, rx, ry: rv * 0.7, up: rv * 1.05, down: rv * 0.6 };
    };
    // wholly out of the frame: past a side, above the top by more than its legs reach down, or below the foot by more than
    // its wings reach up
    const outOfSight = (p: THREE.Vector3) => {
      const r = reach(p);
      return Math.abs(r.x) > 1 + r.rx || r.y > 1 + r.down || r.y < -1 - r.up;
    };
    // a point in the frame (-1..1), on the canvas
    const inFrame = (u: number, v: number, d: number, out: THREE.Vector3) => {
      const F = view();
      return onFrame(F.cx + u * F.hw, F.cy + v * F.hh, d, out);
    };
    // how far it moves on the canvas (-1..1) for one step across, and one step up, where it is
    const screenScale = (p: THREE.Vector3) => {
      camR.setFromMatrixColumn(camera.matrixWorld, 0);
      camU.setFromMatrixColumn(camera.matrixWorld, 1);
      pA.copy(p).project(camera);
      pB.copy(p).addScaledVector(camR, 1).project(camera);
      const kx = Math.abs(pB.x - pA.x);
      pB.copy(p).addScaledVector(camU, 1).project(camera);
      const ky = Math.abs(pB.y - pA.y);
      return { kx, ky };
    };
    // the way it faces: side on to you (turned a little your way) as it goes across, towards you as it goes up or down;
    // through a pass its heading hardly changes, so neither does the way it faces
    const yawFor = (th: number, p: THREE.Vector3) => Math.atan2(camera.position.x - p.x, camera.position.z - p.z) + (Math.PI / 2 - 0.25) * clamp(Math.cos(th) * 1.6, -1, 1);
    const climbFor = (th: number) => clamp(-Math.sin(th) * SPEED * 1.8, -0.4, 0.6);
    /* how it is turned in flight, whichever way it goes on screen (across, up, down or on a slant): always side on to you,
       in profile, its head the way it is going and turned a little your way (as it always was flying across), its back
       up (or, going up or down, to whichever side it was on). Never face on, never tail on. Then its usual tilt and its
       bank into its curves, about its own axes */
    const fq = { flip: 1, t: new THREE.Quaternion(), z: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), c: new THREE.Vector3(), m: new THREE.Matrix4(), l: new THREE.Quaternion(), e: new THREE.Euler() };
    const flyQ = (th: number, p: THREE.Vector3, roll: number, nod: number, out: THREE.Quaternion) => {
      camR.setFromMatrixColumn(camera.matrixWorld, 0);
      camU.setFromMatrixColumn(camera.matrixWorld, 1);
      fq.c.copy(camera.position).sub(p).normalize(); // towards you
      fq.z.copy(camR).multiplyScalar(Math.cos(th)).addScaledVector(camU, Math.sin(th)).addScaledVector(fq.c, path.turnIn).normalize();
      fq.x.copy(fq.c).addScaledVector(fq.z, -fq.z.dot(fq.c)).normalize().multiplyScalar(fq.flip);
      fq.y.crossVectors(fq.z, fq.x);
      if (fq.y.dot(camU) < -0.2) {
        // (its back kept up: it shows you its other side instead)
        fq.flip = -fq.flip;
        fq.x.negate();
        fq.y.negate();
      }
      fq.m.makeBasis(fq.x, fq.y, fq.z);
      out.setFromRotationMatrix(fq.m);
      out.multiply(fq.l.setFromEuler(fq.e.set(FLY_PITCH - 0.22 * Math.sin(th) + nod, 0, roll + path.lean)));
      if (path.topK > 0.001) {
        // some passes it flies seen from above instead: its back to you, wings spread, its head the way it is going
        fq.z.copy(camR).multiplyScalar(Math.cos(th)).addScaledVector(camU, Math.sin(th)).normalize();
        fq.y.copy(fq.c).addScaledVector(fq.z, -fq.z.dot(fq.c)).normalize();
        fq.x.crossVectors(fq.y, fq.z);
        fq.m.makeBasis(fq.x, fq.y, fq.z);
        fq.t.setFromRotationMatrix(fq.m).multiply(fq.l.setFromEuler(fq.e.set(0.08 + nod, 0, roll)));
        out.slerp(fq.t, path.topK * path.topK * (3 - 2 * path.topK));
      }
      return out;
    };
    // its velocity in the world, for a heading on screen
    const velFor = (th: number, out: THREE.Vector3) => {
      camR.setFromMatrixColumn(camera.matrixWorld, 0);
      camU.setFromMatrixColumn(camera.matrixWorld, 1);
      return out.copy(camR).multiplyScalar(Math.cos(th) * SPEED).addScaledVector(camU, Math.sin(th) * SPEED);
    };
    // as the hero's window opens out to the whole screen the beetle grows, just where it is, step by step with it, until it
    // is the large beetle of the full-screen film (and smaller again as it closes): the size it is drawn at, divided by this
    const D_FULL = 1.45 * 0.56 * clamp(Math.max(200, hb0.height) / Math.max(300, hb0.width) / 0.62, 1, 1.4);
    const zoomNow = () => {
      const f = frameRef?.current;
      if (!f || f.hh0 === undefined) return 1;
      const p = clamp(((f.y1 - f.y0) / 2 - f.hh0) / Math.max(1e-3, 1 - f.hh0), 0, 1); // how far the window has opened
      return 1 + (D_FULL / D_K - 1) * p * p * (3 - 2 * p);
    };
    const depthK = (t: number) => 1 + 0.025 * Math.sin(path.fq[3] * TAU * t + path.ph[3]);
    // now and then it flies off, the way anyone would who is going a long way and coming back: it heads away from you, keeps on a
    // while, turns right round (in a wide, slow arc, as a man would turn), and comes back towards you on a line of its own,
    // and then eases into its ordinary flight on its way across. All of it in the world itself: one pace, level, its back up
    // and its head the way it is going (so it grows small as it goes and large as it comes, as anything really would).
    const s5 = (x: number) => x * x * x * (x * (x * 6 - 15) + 10); // eased at both ends
    const s5c = (x: number) => s5(clamp(x, 0, 1));
    const away = { t0: 0, next: 32 + Math.random() * 14, on: false }; // (not for the first half minute or so) // (not for the first half minute or so)
    const aw2 = { k: 1, wq: 0, om: 0 };
    const trip = { T: 30, s: 1, phi0: 0, a1: 1, a2: 3.1, a3: -1, tA: 4, tB: 6, tC: 9, tD: 6, tE: 4, V: 0.55, vh0: 0.4, vy0: 0, y0: 0, y: 0, a: 0, b: 0, d0: 8, r: new THREE.Vector3(), f: new THREE.Vector3(), p0: new THREE.Vector3(), vel: new THREE.Vector3(), hd: new THREE.Vector3(), xv: new THREE.Vector3(), yv: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), m: new THREE.Matrix4(), q: new THREE.Quaternion(), th: 0, s1: new THREE.Vector3(), s2: new THREE.Vector3() };
    const tripPhi = (tau: number) => trip.phi0 + trip.a1 * s5c(tau / trip.tA) + trip.a2 * s5c((tau - trip.tA - trip.tB) / trip.tC) + trip.a3 * s5c((tau - trip.tA - trip.tB - trip.tC - trip.tD) / trip.tE);
    const tripSpeed = (tau: number) => trip.vh0 + (trip.V - trip.vh0) * s5c(tau / 2.5);
    // how it looks from the screen's side: its heading on the screen, from the way it is moving
    const screenHeading = (p: THREE.Vector3, v: THREE.Vector3, fallback: number) => {
      trip.s1.copy(p).project(camera);
      trip.s2.copy(p).addScaledVector(v, 0.1).project(camera);
      const dx = (trip.s2.x - trip.s1.x) * camera.aspect;
      const dy = trip.s2.y - trip.s1.y;
      return Math.hypot(dx, dy) > 1e-5 ? Math.atan2(dy, dx) : fallback;
    };
    // the course, in the world: written into `out`; the one pace; (a, b) across and away from where it set out
    const tripAt = (tau: number, out: THREE.Vector3) => out.copy(trip.p0).addScaledVector(trip.r, trip.a).addScaledVector(trip.f, trip.b);
    const awayK = (t: number, dt: number, F: { cx: number; cy: number; hw: number; hh: number }, out: THREE.Vector3) => {
      if (!away.on) {
        if (t > away.next && path.mode === "pass" && !path.peek && Math.abs(Math.sin(path.th)) < 0.4 && dt > 0) {
          camera.getWorldDirection(trip.f);
          trip.f.y = 0;
          trip.f.normalize();
          camR.setFromMatrixColumn(camera.matrixWorld, 0);
          trip.r.copy(camR);
          trip.r.y = 0;
          trip.r.normalize();
          const vr = fly.v.dot(trip.r);
          const vf = fly.v.dot(trip.f);
          trip.s = vr >= 0 ? 1 : -1;
          trip.phi0 = Math.atan2(vf, Math.abs(vr));
          trip.vh0 = Math.hypot(vr, vf);
          trip.V = SPEED * 1.05;
          trip.vy0 = fly.v.y;
          trip.y0 = fly.p.y;
          trip.p0.copy(fly.p);
          camera.getWorldDirection(fwd);
          trip.d0 = vA.copy(fly.p).sub(camera.position).dot(fwd);
          // try different courses until one stays inside the view all the way, goes well out and comes back to about where it
          // began, in its own time (never the same twice)
          let best = 1e9;
          let bp: number[] | null = null;
          const xT = rnd(-0.65, 0.65); // where across the screen it comes back to: different each time
          let xEnd = 0;
          // which way it swings round up there is chosen each time: to the left or to the right (so it does not always turn the same way)
          const hand = Math.random() < 0.5 ? 1 : -1;
          for (let n = 0; n < 90 && best > 0.02; n++) {
            const a1 = rnd(0.9, 1.45);
            const a2 = hand * (Math.PI + rnd(-0.3, 0.3));
            const phiEnd = hand * (Math.PI + rnd(-0.85, 0.45)); // and it leaves the turn on a different heading each time
            const a3 = phiEnd - (trip.phi0 + a1 + a2);
            const wm = rnd(0.34, 0.46); // slow and gentle turns
            const tA = Math.max(2.5, (1.875 * a1) / wm);
            const tC = (1.875 * Math.abs(a2)) / wm;
            const tE = Math.max(2.5, (1.875 * Math.abs(a3)) / wm);
            const tB = rnd(2, 4);
            for (let tD = 2; tD <= 8; tD += 1) {
              trip.a1 = a1;
              trip.a2 = a2;
              trip.a3 = a3;
              trip.tA = tA;
              trip.tB = tB;
              trip.tC = tC;
              trip.tD = tD;
              trip.tE = tE;
              const TT = tA + tB + tC + tD + tE;
              let a = 0;
              let b = 0;
              let y = 0;
              let over = 0;
              let dmin = 1e9;
              let dmax = 0;
              let dEnd = trip.d0;
              for (let tau = 0; tau < TT; tau += 0.2) {
                const ph = tripPhi(tau);
                const vh = tripSpeed(tau);
                a += trip.s * Math.cos(ph) * vh * 0.2;
                b += Math.sin(ph) * vh * 0.2;
                y += trip.vy0 * (1 - s5c(tau / 2.5)) * 0.2;
                vB.copy(trip.p0).addScaledVector(trip.r, a).addScaledVector(trip.f, b);
                vB.y = trip.y0 + y;
                const dd = vA.copy(vB).sub(camera.position).dot(fwd);
                pA.copy(vB).project(camera);
                over = Math.max(over, Math.abs(pA.x - F.cx) / F.hw - 0.8, Math.abs(pA.y - F.cy) / F.hh - 0.8);
                dmin = Math.min(dmin, dd);
                dmax = Math.max(dmax, dd);
                dEnd = dd;
              }
              xEnd = (pA.x - F.cx) / F.hw;
              const score = Math.abs(xEnd - xT) * 0.5 + Math.max(over, 0) * 4 + Math.max(0.92 * trip.d0 - dmin, 0) + Math.abs(dEnd - trip.d0) * 0.15 + Math.max(2.5 - (dmax - trip.d0), 0) * 0.3;
              if (score < best) {
                best = score;
                bp = [a1, a2, a3, tA, tB, tC, tD, tE];
              }
            }
          }
          if (bp) {
            [trip.a1, trip.a2, trip.a3, trip.tA, trip.tB, trip.tC, trip.tD, trip.tE] = bp;
          }
          trip.T = trip.tA + trip.tB + trip.tC + trip.tD + trip.tE;
          trip.a = 0;
          trip.b = 0;
          trip.y = 0;
          trip.th = path.th;
          away.on = true;
          away.t0 = t;
        } else {
          aw2.k = 1;
          aw2.wq = 0;
          return false;
        }
      }
      const tau = t - away.t0;
      if (tau >= trip.T) {
        away.on = false;
        away.next = t + 70 + Math.random() * 40; // it is away only now and then, not half the time
        aw2.k = 1;
        aw2.wq = 0;
        joinPath(t, fly.p, trip.th); // it carries straight on across the view from where it is, at the pace it has
        return false;
      }
      const ph = tripPhi(tau);
      const vh = tripSpeed(tau);
      trip.a += trip.s * Math.cos(ph) * vh * dt;
      trip.b += Math.sin(ph) * vh * dt;
      trip.y += trip.vy0 * (1 - s5c(tau / 2.5)) * dt;
      tripAt(tau, out);
      out.y = trip.y0 + trip.y;
      trip.vel.copy(trip.r).multiplyScalar(trip.s * Math.cos(ph) * vh).addScaledVector(trip.f, Math.sin(ph) * vh);
      trip.vel.y = trip.vy0 * (1 - s5c(tau / 2.5));
      aw2.om = (tripPhi(tau + 0.05) - tripPhi(tau - 0.05)) / 0.1;
      camera.getWorldDirection(fwd);
      aw2.k = Math.max(0.5, vA.copy(out).sub(camera.position).dot(fwd) / trip.d0);
      aw2.wq = s5c(tau / 3) * s5c((trip.T - tau) / 3);
      trip.th = screenHeading(out, trip.vel, trip.th);
      path.th = trip.th;
      path.w = 0;
      return true;
    };
    // the screen with across measured as up: a frame point (-1..1) there, and where it is now
    const toScreen = (u: number, v: number) => {
      const F = view();
      return [(F.cx + u * F.hw) * camera.aspect, F.cy + v * F.hh] as const;
    };
    // its pass: the line through a point, heading a way, on the screen
    const setLine = (x0: number, y0: number, x1: number, y1: number, bend: number) => {
      const dx = x1 - x0;
      const dy = y1 - y0;
      const l = Math.hypot(dx, dy) || 1;
      path.x0 = x0;
      path.y0 = y0;
      path.lx = dx / l;
      path.ly = dy / l;
      path.len = l;
      path.bend = bend;
      // joined well outside the frame: its whole outline clear of the frame, and room to spare
      const r = reach(fly.p);
      const F = view();
      const along = Math.abs(path.lx) * (r.rx * F.hw * camera.aspect) + Math.abs(path.ly) * (Math.max(r.up, r.down) * F.hh);
      path.stage = -(along + 0.35 * F.hh);
    };
    // a point on the frame's edge (-1..1): `e` the edge (L, R, T, B), `k` where along it
    const edgePt = (e: "L" | "R" | "T" | "B", k: number) => (e === "L" ? [-1, k] : e === "R" ? [1, k] : e === "T" ? [k, 1] : [k, -1]) as [number, number];
    // its next pass, begun from out here (beyond the edge it left by): across, up or down, or corner to corner; mostly
    // coming back in near where it is, so it is never gone for long
    const planPassOnce = (t: number) => {
      const r = reach(fly.p);
      const u = r.x;
      const v = r.y;
      const F = view();
      const side = Math.abs(u) > 1 ? Math.sign(u) : 0;
      const vert = Math.abs(v) > 1 ? Math.sign(v) : 0;
      const yLo = Math.max(-0.85, PATH.yLo);
      const yHi = Math.min(0.85, PATH.yHi);
      if (t > path.nextLook && Math.abs(u) > 1 + r.rx && v < 1 + r.down && v > -1 - r.up) {
        // to the side it is beyond, to peep in at you: a line in towards it, across, at about its height
        path.peek = true;
        path.via = [];
        // out of sight it swings round to face the side, then comes in to the edge
        path.goalTh = side > 0 ? Math.PI : 0;
        path.aim = null;
        path.top = false;
        path.bow0 = 0;
        path.mode = "turn";
        return;
      }
      /* its next pass, drawn from a shuffled deck, so every few passes it has flown each kind and never in the same order:
         straight across (twice low, once through the middle, once high), corner to corner on the diagonal (three times),
         and straight up or down (twice). Each pass is a line through the frame from where it comes in to where it goes
         out; out of sight it goes round the frame to where that line begins (well clear of the frame), swings round onto
         it, and comes straight in along it, so it never turns where you can see it */
      {
        const A = camera.aspect;
        const W = F.hw * A;
        const H = F.hh;
        const CX = F.cx * A;
        const CY = F.cy;
        // in the hero's small box it keeps low, where all of it shows (the box is short and it is large): across low and
        // through the middle, gentle slants and low arcs, only now and then a little higher; opened out to the whole
        // screen it ranges everywhere: up and down, corner to corner, high and low
        const small = !full && !wideRef.current;
        const bag = small ? boxBag : kindBag;
        if (!bag.length) bag.push(...(small ? ["lo", "lo", "mid", "mid", "slant", "slant", "slant", "lowarc", "hi"] : ["lo", "lo", "mid", "hi", "diag", "diag", "diag", "vert", "vert", "arc", "arc", "arc"]).sort(() => Math.random() - 0.5));
        let kind = bag.pop()!;
        if (t > path.nextLook && (kind === "vert" || kind === "diag" || kind === "arc")) kind = "lo"; // time to come and look: out by a side
        // its body is drawn well above the point it flies through (in the hero's short box, over half the way to the top):
        // each line is planned for its body, then lowered by that much
        beetle!.body.getWorldPosition(pB);
        pB.project(camera);
        pA.copy(fly.p).project(camera);
        const lift0 = path.lift > 0 ? path.lift : clamp((pB.y - pA.y) / F.hh, 0, 1.2);
        // where it comes in and goes out, for its body, in the frame (-1..1)
        const qSide = Math.abs(u) > 1 + r.rx ? Math.sign(u) : 0;
        const qV = v > 1 + r.down ? 1 : v < -1 - r.up ? -1 : 0;
        const coin = () => (Math.random() < 0.5 ? -1 : 1);
        let E: [number, number];
        let X: [number, number];
        if (kind === "slant" || kind === "lowarc") {
          // (small box) in low at one side and out a little higher at the other, or the other way round; or a low arc
          const sd = qSide || Math.sign(u) || coin();
          // (corner to corner across the box: in low at one side, out high at the other, or down the other way)
          const a = kind === "slant" ? rnd(-0.48, -0.34) : rnd(-0.4, -0.28);
          const b = kind === "slant" ? rnd(-0.1, 0.02) : rnd(-0.26, -0.14);
          const up = Math.random() < 0.5;
          E = [sd, up ? a : b];
          X = [-sd, up ? b : a];
        } else if (kind === "lo" || kind === "mid" || kind === "hi") {
          const sd = qSide || Math.sign(u) || coin();
          const h = small ? (kind === "lo" ? rnd(-0.45, -0.3) : kind === "mid" ? rnd(-0.28, -0.12) : rnd(-0.1, 0.02)) : kind === "lo" ? rnd(-0.82, -0.5) : kind === "mid" ? rnd(-0.2, 0.2) : rnd(0.5, 0.8);
          E = [sd, h];
          X = [-sd, clamp(h + rnd(-0.18, 0.18), -0.88, 0.85)];
        } else if (kind === "arc") {
          // a long, gentle curve: in by one side and out by the top or the foot (or the other way round), bowing out
          // through the frame, as a beetle banks round on the air
          const sd = qSide || Math.sign(u) || coin();
          const vy = qV || coin();
          const sideIn = qV ? false : qSide ? true : Math.random() < 0.5;
          const a: [number, number] = [sd, rnd(-0.6, 0.5)];
          const c: [number, number] = [-sd * rnd(0.1, 0.65), vy];
          E = sideIn ? a : c;
          X = sideIn ? c : a;
        } else if (kind === "diag") {
          const cx = qSide || Math.sign(u) || coin();
          const cy = qV || coin();
          // in near one corner (by its top or bottom, or its side), out near the opposite one
          E = Math.random() < 0.5 ? [cx * rnd(0.55, 0.9), cy] : [cx, cy * rnd(0.55, 0.85)];
          X = Math.random() < 0.5 ? [-cx * rnd(0.55, 0.9), -cy] : [-cx, -cy * rnd(0.55, 0.85)];
        } else {
          const vs = qV || coin();
          const x0 = clamp(Math.abs(u) < 1.2 ? u : Math.sign(u) * rnd(0.3, 0.7), -0.7, 0.7);
          E = [x0, vs];
          X = [clamp(x0 + rnd(-0.35, 0.35), -0.8, 0.8), -vs];
        }
        // on the screen, for the point it flies through (lowered by its lift)
        const toS = (p: [number, number]) => [CX + p[0] * W, CY + (p[1] - lift0) * H] as [number, number];
        const [ex, ey] = toS(E);
        const [xx, xy] = toS(X);
        const dl = Math.hypot(xx - ex, xy - ey) || 1;
        const dx = (xx - ex) / dl;
        const dy = (xy - ey) / dl;
        // back along the line from where it comes in, until it is well out of sight: where it sets off from
        const hiddenAt = (sx: number, sy: number) => {
          const fx = (sx - CX) / W;
          const fy = (sy - CY) / H;
          return Math.abs(fx) > 1 + r.rx + 0.3 || fy > 1 + r.down + 0.35 || fy < -1 - r.up - 0.35; // (room to swing round unseen)
        };
        let L = 0;
        while (L < 12 * H && !hiddenAt(ex - dx * L, ey - dy * L)) L += 0.05 * H;
        const SX = ex - dx * L;
        const SY = ey - dy * L;
        // out of sight, round the frame to there: past a corner (or two) if it is on another side of the frame
        const fxS = (SX - CX) / W;
        const fyS = (SY - CY) / H;
        const dSide = Math.abs(fxS) > 1 + r.rx ? Math.sign(fxS) : 0;
        const dV = fyS > 1 + r.down ? 1 : fyS < -1 - r.up ? -1 : 0;
        const mx = 1 + r.rx + 0.45;
        const yU = 1 + r.down + 0.45;
        const yD = 1 + r.up + 0.45;
        const at = (fx: number, fy: number) => [CX + fx * W, CY + fy * H];
        const via: number[][] = [];
        if (qSide && dSide && qSide !== dSide) {
          const c = Math.random() < 0.5 ? yU : -yD;
          via.push(at(qSide * mx, c), at(dSide * mx, c));
        } else if (qV && dV && qV !== dV) {
          const c = (Math.sign(u) || coin()) * mx;
          via.push(at(c, qV > 0 ? yU : -yD), at(c, dV > 0 ? yU : -yD));
        } else if (qSide && !dSide && dV) via.push(at(qSide * mx, dV > 0 ? yU : -yD));
        else if (qV && !dV && dSide) via.push(at(dSide * mx, qV > 0 ? yU : -yD));
        via.push([SX, SY]);
        path.via = via;
        path.aim = [xx, xy]; // it makes for where it goes out
        path.goalTh = Math.atan2(dy, dx);
        path.bow0 = kind === "vert" ? 0 : rnd(-0.03, 0.03);
        if (kind === "lowarc") {
          // (small box) bowing up a little into the box, then down again
          path.bow0 = (dx > 0 ? 1 : -1) * rnd(0.08, 0.14);
        }
        if (kind === "arc") {
          // bowed out towards the middle of the frame
          const nx = -dy;
          const ny = dx;
          const mxp = (ex + xx) / 2;
          const myp = (ey + xy) / 2;
          path.bow0 = Math.sign(nx * (CX - mxp) + ny * (CY - lift0 * H - myp) || 1) * rnd(0.11, 0.19);
        }
        // now and then it stops a moment in the air on its way through, hanging there, wings beating, then goes on
        path.hoverPlan = Math.random() < 0.08;
        path.top = false; // (always side on: never seen from above)
        // side on, but never quite the same: turned more or less your way, leaning a little to show more of its back or
        // of its underside
        // (in the small box only a little, so it keeps to its height there)
        path.turnInGoal = small ? rnd(0.18, 0.36) : rnd(0.08, 0.6);
        path.leanGoal = small ? rnd(-0.08, 0.08) : rnd(-0.3, 0.3);
        path.mode = "turn";
        path.peek = false;
        return;
      }
      const roll = Math.random();
      let from: [number, number];
      let to: [number, number];
      let bow = rnd(-0.08, 0.08); // a gentle bow to the line (none on the way up or down, where it would swing its body)
      if (side && !vert && roll < 0.42) {
        // across, from this side to the other, at heights picked at random
        from = edgePt(side > 0 ? "R" : "L", clamp(v, yLo, yHi) * 0.5 + rnd(yLo, yHi) * 0.5);
        to = edgePt(side > 0 ? "L" : "R", rnd(yLo, yHi));
      } else if (roll < 0.75 || (!side && !vert) || (side && !vert)) {
        // corner to corner: in near the corner it is by, out by the far one
        const cx = side || (u >= 0 ? 1 : -1);
        const cy = vert || (v >= 0 ? 1 : -1);
        const onSide = side ? Math.random() < 0.6 : false;
        from = onSide ? [cx, cy * rnd(0.45, 0.85)] : [cx * rnd(0.55, 0.9), cy];
        to = Math.random() < 0.5 ? [-cx, -cy * rnd(0.45, 0.85)] : [-cx * rnd(0.55, 0.9), -cy];
      } else {
        // up or down: in at the top (or the foot) near the side it is by, out at the other, a little across
        const ty = vert || (v >= 0 ? 1 : -1);
        const tx = clamp(side ? side * rnd(0.45, 0.8) : u, -0.8, 0.8);
        from = [tx, ty];
        to = [clamp(tx + rnd(-0.6, 0.6), -0.85, 0.85), -ty];
        bow = 0;
      }
      void F;
      const [a0, a1] = toScreen(from[0], from[1]);
      const [b0, b1] = toScreen(to[0], to[1]);
      setLine(a0, a1, b0, b1, bow);
      path.peek = false;
    };
    // where it has been lately across the screen (4 across, 3 up; fading over about 45 s), so its next pass can go where it has not
    const seen = new Array(12).fill(0);
    const cellOf = (x: number, y: number) => Math.max(0, Math.min(3, Math.floor((x + 1) * 2))) + 4 * Math.max(0, Math.min(2, Math.floor((y + 1) * 1.5)));
    // its next pass: several are drawn, and the one that crosses the least-visited part of the screen is flown, so it
    // ranges evenly over the whole screen (left, right, high, low) and does not keep to one side
    const planPass = (t: number) => {
      planPassOnce(t);
      if (path.peek) return;
      const A = camera.aspect;
      const F = view();
      const rate = (): number => {
        let sum = 0;
        let n = 0;
        for (let k = 0; k <= 14; k++) {
          const sL = (path.len * k) / 14;
          const x = (path.x0 + path.lx * sL) / A;
          const y = path.y0 + path.ly * sL;
          const fu = (x - F.cx) / F.hw;
          const fv = (y - F.cy) / F.hh;
          if (Math.abs(fu) > 1 || Math.abs(fv) > 1) continue;
          sum += seen[cellOf(fu, fv)];
          n++;
        }
        return n ? sum / n : 1e9;
      };
      let best = { ...path };
      let bestScore = rate() + Math.random() * 0.3;
      for (let i = 0; i < 7; i++) {
        planPassOnce(t);
        const sc = rate() + Math.random() * 0.3;
        if (sc < bestScore) {
          bestScore = sc;
          best = { ...path };
        }
      }
      Object.assign(path, best);
    };
    // the path picks up from wherever it is (the start, or the end of a take-off), on a line the way it is heading
    const joinPath = (t: number, p: THREE.Vector3, th: number) => {
      pA.copy(p).project(camera);
      path.sx = pA.x;
      path.sy = pA.y;
      camera.getWorldDirection(fwd);
      path.d = pA.copy(p).sub(camera.position).dot(fwd);
      path.d0 = path.d / depthK(t);
      path.th = th;
      path.w = 0;
      const X = path.sx * camera.aspect;
      setLine(X, path.sy, X + Math.cos(th) * 2, path.sy + Math.sin(th) * 2, 0);
      path.len = 4;
      path.mode = outOfSight(p) ? "back" : "pass";
      path.peek = false;
      path.via = [];
      path.since = t;
      path.boost = 1; // (at its own pace, as it took off)
    };
    // to the edge it is beyond, to peep in at you
    const peepIn = (t: number, b: NonNullable<typeof beetle>, side: number) => {
      path.peek = false;
      path.nextLook = t + rnd(PATH.look[0], PATH.look[1]);
      fs.after = "perch";
      fs.perchSide = side;
      planLanding(t, b);
    };
    let lastWide = wideRef.current;
    // its line from here on: the way it is heading now, straight on through the frame and out of the far side
    const straightOn = (bend: number) => {
      const F = view();
      const A = camera.aspect;
      const W = F.hw * A;
      const X2 = path.sx * A;
      const dx = Math.cos(path.th);
      const dy = Math.sin(path.th);
      const fx = dx > 1e-4 ? (F.cx * A + W - X2) / dx : dx < -1e-4 ? (F.cx * A - W - X2) / dx : Infinity;
      const fy = dy > 1e-4 ? (F.cy + F.hh - path.sy) / dy : dy < -1e-4 ? (F.cy - F.hh - path.sy) / dy : Infinity;
      const len = Math.max(0.5 * F.hh, Math.min(fx, fy));
      setLine(X2, path.sy, X2 + dx * len, path.sy + dy * len, Math.abs(dy) > 0.75 ? 0 : bend);
      path.stage = 0;
      path.wav = path.peek ? 0 : rnd(0.05, 0.1);
      path.wl = rnd(1.9, 2.8);
      path.wph = rnd(0, TAU);
    };
    let humTick = 0;
    const kindBag: string[] = [];
    const boxBag: string[] = [];
    let liftTick = 0;
    // its little voice: when each syllable it sings starts and how long it lasts
    const talk = { syl: [] as [number, number][], t0: -1, len: 0, last: -99, queued: -1, seen: false, perched: false };
    // how open its mouth is now (0 shut .. 1), and how much it is speaking at all (eases in and out around a phrase)
    const talkNow = (t: number) => {
      if (talk.t0 < 0) return { mouth: 0, on: 0 };
      const u = t - talk.t0;
      let m = 0;
      for (const [a, d] of talk.syl) if (u >= a && u <= a + d) m = Math.max(m, Math.sin((Math.PI * (u - a)) / d));
      const on = smooth(-0.35, 0, u) * (1 - smooth(talk.len, talk.len + 0.6, u));
      return { mouth: m, on };
    };
    const stepPath = (t: number, dt: number, b: NonNullable<typeof beetle>) => {
      const P = path;
      PATH = full || wideRef.current ? PATH_FULL : PATH_BOX; // the frame has opened out to fill the screen, or closed again
      const F = view();
      const { kx, ky } = screenScale(fly.p);
      const r = reach(fly.p);
      const hid = Math.abs(r.x) > 1 + r.rx || r.y > 1 + r.down || r.y < -1 - r.up;
      // following its line: it steers for a point a little way ahead on it (bowed out to one side mid-way), which brings
      // it smoothly onto the line and keeps it there
      const X = P.sx * camera.aspect;
      const Y = P.sy;
      const s = (X - P.x0) * P.lx + (Y - P.y0) * P.ly;
      const look = hid ? Math.max(0.08, 0.3 * F.hh) : Math.max(0.12, 0.7 * F.hh); // out of sight it keeps close to its line
      // out of sight on its way in, it makes first for its line well back from the frame, then on along it
      const sa = P.mode === "back" ? Math.max(s, P.stage) + look : s + look;
      const bow = P.bend * F.hh * Math.sin(Math.PI * clamp(sa / Math.max(0.01, P.len), 0, 1)) * 2;
      // and a soft, slow sway either side of its line, as a real flight has: never ruler-straight, never the same twice
      // (it grows in from where the line begins, out of sight, so it never jerks)
      const wv = P.wav * 0.2 * (!full && !wideRef.current ? 0.45 : 1) * F.hh * Math.sin((sa / Math.max(0.05, P.wl * F.hh)) * TAU + P.wph) * clamp(sa / (0.6 * F.hh), 0, 1);
      let ax = P.x0 + P.lx * sa - P.ly * (bow + wv);
      let ay = P.y0 + P.ly * sa + P.lx * (bow + wv);
      // in the hero's small box, if its body drifts too low or too high to be seen well, it eases back towards the middle
      // (a soft pull on where it is making for, so it curves gently back, never jerks)
      if (!full && !wideRef.current && P.mode === "pass") {
        b.body.getWorldPosition(vA);
        vA.project(camera);
        const by = (vA.y - F.cy) / F.hh;
        const off = by < -0.42 ? -0.42 - by : by > 0.08 ? 0.08 - by : 0; // (its shell and wings above its body, its legs below)
        // (and the pull itself comes and goes slowly, never all at once, and is let be while it is away: no sudden
        // swerve up or down)
        const pullT = away.on ? 0 : clamp(off, -0.8, 0.8) * F.hh * 1.2;
        P.pullS += (pullT - P.pullS) * Math.min(1, dt * 0.9);
        ay += P.pullS;
        void ax;
      }
      let goal = Math.atan2(ay - Y, ax - X);
      // swinging round, it keeps its eye on the point it is making for, so its line goes right through it
      if (P.mode === "turn" && !P.via.length && P.aim) P.goalTh = Math.atan2(P.aim[1] - Y, P.aim[0] - X);
      if (P.mode === "turn") goal = P.via.length ? goal : P.goalTh;
      if ((P.mode === "back" || P.mode === "turn") && P.via.length) {
        // round the frame, out of sight, to where its line begins
        const [vx, vy] = P.via[0];
        goal = Math.atan2(vy - Y, vx - X);
        // (reached: near enough, for how fast it is going and how tightly it can turn, so it never circles a point)
        const vNow = SPEED * P.boost * Math.max(kx * camera.aspect, ky);
        if (Math.hypot(vx - X, vy - Y) < Math.max(0.45 * F.hh, (2.4 * vNow) / 6)) P.via.shift();
      }
      if (P.mode === "out") goal = P.th; // flying straight on out there for a while
      // in sight it turns only gently; out of sight it may swing round quicker, so it is never gone for long
      if (hid) {
        P.topK += ((P.top ? 1 : 0) - P.topK) * Math.min(1, dt * 6);
        P.turnIn += (P.turnInGoal - P.turnIn) * Math.min(1, dt * 4);
        P.lean += (P.leanGoal - P.lean) * Math.min(1, dt * 4);
      }
      // out of sight it may swing round quickly, but less and less so as it nears the frame: it is only ever turning
      // gently by the time any of it shows
      const clear0 = Math.max(Math.abs(r.x) - 1 - r.rx, r.y - 1 - r.down, -1 - r.up - r.y);
      const maxW = hid ? 0.4 + 7.6 * clamp(clear0 / 0.5, 0, 1) : 0.5;
      const acc = hid ? 26 : 0.8;
      const wGoal = clamp(wrapA(goal - P.th) * (hid ? 6 : 1.2), -maxW, maxW);
      P.w += clamp(wGoal - P.w, -acc * dt, acc * dt);
      P.th += P.w * dt;
      // how far clear of the frame it is (its whole outline): out there it speeds up, and slows to its own pace as it
      // nears the frame again; through the middle it slows a little more, so you can see the whole of it
      const clear = Math.max(Math.abs(r.x) - 1 - r.rx, r.y - 1 - r.down, -1 - r.up - r.y);
      // (swinging round out there it all but hovers, turning on the spot, so it never swings back into view as it turns)
      const turning = P.mode === "turn" && !P.via.length;
      if (P.mode === "pass" && P.hoverPlan && Math.abs(r.x) < 0.6 && Math.abs(r.y) < 0.75) {
        P.hoverPlan = false;
        P.hoverUntil = t + rnd(1.4, 2.6);
      }
      P.boost += ((turning ? 0.45 : clear > 0 ? 1 + 8 * clamp(clear / 0.4, 0, 1) : 1) - P.boost) * Math.min(1, dt * (turning ? 9 : clear > 0 ? 8 : 1.6)); // (in sight it keeps one pace everywhere: no slowing through the middle, no darting off)
      if (dt > 0) {
        const decay = Math.exp(-dt / 45);
        for (let k = 0; k < 12; k++) seen[k] *= decay;
        if (Math.abs(r.x) < 1 && Math.abs(r.y) < 1) seen[cellOf(r.x, r.y)] += dt;
      }
      // coming back in, it has slowed to its own pace by the time any of it shows: never rushing in from the edge
      if (P.mode === "back" || P.mode === "turn") P.boost = Math.min(P.boost, 1 + 8 * clamp(clear / 0.9, 0, 1));
      const live = awayK(t, dt, F, pB);
      if (live) {
        // away: its own course carries it (above); the ordinary one waits
        P.d = vA.copy(pB).sub(camera.position).dot(camera.getWorldDirection(fwd));
        const fk = 1 + (aw2.k - 1) * 0.9; // (hazier the further it is: a faint distant flier, but never lost)
        sketchU.fogNear.value = 6.5 * D_K * fk;
        sketchU.fogFar.value = 20 * D_K * fk;
      } else {
        P.sx += Math.cos(P.th) * SPEED * P.boost * kx * dt;
        P.sy += Math.sin(P.th) * SPEED * P.boost * ky * dt;
        P.d = P.d0 * depthK(t);
        sketchU.fogNear.value = 6.5 * D_K;
        sketchU.fogFar.value = 20 * D_K;
        onFrame(P.sx, P.sy, P.d, pB);
      }
      if (dt > 0) fly.v.copy(pB).sub(fly.p).divideScalar(dt);
      fly.p.copy(pB);
      // where it is in its journey
      const r2 = reach(fly.p);
      const hid2 = Math.abs(r2.x) > 1 + r2.rx || r2.y > 1 + r2.down || r2.y < -1 - r2.up;
      const outward = (P.sx - F.cx) * camera.aspect * Math.cos(P.th) + (P.sy - F.cy) * Math.sin(P.th) > 0;
      if (P.mode === "turn" && (!hid2 || (!P.via.length && Math.abs(wrapA(P.goalTh - P.th)) < 0.04 && Math.abs(P.w) < 0.25))) {
        // round onto its heading: from here, straight in through the frame along it
        straightOn(P.bow0);
        P.mode = hid2 ? "back" : "pass";
        if (!hid2 && P.peek) {
          P.peek = false;
          P.nextLook = t + rnd(8, 16);
        }
      } else if ((P.mode === "back" || P.mode === "turn") && hid2 && t - P.since > 7) {
        // out of sight too long (it lost its way out there): a new pass from where it is
        P.since = t;
        planPass(t);
      } else if (P.mode === "pass" && hid2 && outward && s > 0.2) {
        // through the frame and out past the far edge: gone; it flies on a while out there, or swings round at once
        P.mode = "out";
        P.outUntil = t;
      } else if (P.mode === "out" && t > P.outUntil && (Math.abs(r2.x) > 1 + r2.rx + 0.08 || r2.y > 1 + r2.down + 0.1 || r2.y < -1 - r2.up - 0.1)) {
        // well clear of the frame (so not even a wing tip shows as it swings round): its next pass
        P.mode = "back";
        P.since = t;
        planPass(t);
      } else if (P.mode === "back" && !hid2) {
        P.mode = "pass"; // back in sight, on its pass
        if (!P.peek) straightOn(P.bend); // so it never corrects its course where you can see it
        if (P.peek) {
          // it came into sight before it could come to the side and look: it carries on across, and looks another time
          P.peek = false;
          P.nextLook = t + rnd(8, 16);
        }
      }
      if (Math.abs(Math.sin(P.th)) < 0.3 && (++liftTick & 7) === 0) {
        b.body.getWorldPosition(vA);
        vA.project(camera);
        pA.copy(fly.p).project(camera);
        P.lift += (clamp((vA.y - pA.y) / F.hh, 0, 1.2) - P.lift) * 0.3;
      }
      // its body: the way it is going; banking a little into its curves, tipping as it climbs or dives
      fly.yaw = yawFor(P.th, fly.p);
      const rollGoal = clamp(-P.w * 0.4 * (Math.cos(P.th) >= 0 ? 1 : -1), -0.25, 0.25);
      fly.roll += (rollGoal - fly.roll) * Math.min(1, dt * 1.2);
      fly.climb += (climbFor(P.th) - fly.climb) * Math.min(1, dt * 1.2);
      b.root.position.copy(fly.p);
      flyQ(P.th, fly.p, fly.roll, nodAt(t), b.root.quaternion);
      if (away.on) {
        // away: its head is the way it is really going, its back up to the sky and never rolling over, leaning a little into its
        // turn; it blends in from and out to its ordinary flying pose softly
        trip.hd.copy(trip.vel).normalize();
        trip.yv.copy(trip.up).addScaledVector(trip.hd, -trip.up.dot(trip.hd)).normalize();
        trip.xv.crossVectors(trip.yv, trip.hd);
        trip.m.makeBasis(trip.xv, trip.yv, trip.hd);
        trip.q.setFromRotationMatrix(trip.m).multiply(fq.l.setFromEuler(fq.e.set(FLY_PITCH * 0.5 + nodAt(t), 0, clamp(-0.4 * aw2.om, -0.3, 0.3))));
        b.root.quaternion.slerp(trip.q, aw2.wq);
      }
      // on its way in to a side, lined up and still out of sight: it comes to the edge and peeps in at you
      if (P.peek && P.mode === "back" && hid2 && Math.abs(r2.x) > 1 && Math.abs(wrapA(goal - P.th)) < 0.5 && Math.cos(P.th) * Math.sign(r2.x) < -0.4) peepIn(t, b, Math.sign(r2.x));
    };
    const wp = new THREE.Vector3();
    const eyeTmp = new THREE.Vector3();
    const hdTmp = new THREE.Vector3();
    const hdZ = new THREE.Vector3(0, 0, 1);
    const hdQ = new THREE.Quaternion();
    const hdQ2 = new THREE.Quaternion();
    const hdQ3 = new THREE.Quaternion();
    const hdE = new THREE.Euler();
    const emitAt = new THREE.Vector3();
    let emitCarry = 0;
    let bodyCarry = 0;
    let backCarry = 0;
    const trail = new THREE.Vector3();

    /* after the intro: it flies, and now and then comes down to walk a little on the floor, or lands on the frame itself, on
       the glass between you, at an edge or a corner, and peeps in at you; then it takes off again */
    type Mode = "fly" | "land" | "face" | "perch" | "takeoff" | "show";
    const fs = {
      mode: "fly" as Mode,
      t0: 0,
      dur: 1,
      until: 0,
      after: "face" as "face" | "perch",
      fromFace: false,
      v0: new THREE.Vector3(),
      v1: new THREE.Vector3(),
      settle: 0,
      fromP: new THREE.Vector3(),
      toP: new THREE.Vector3(),
      fromQ: new THREE.Quaternion(),
      toQ: new THREE.Quaternion(),
      arc: 0,
      air: 1,
      walk: 0,
      gait: 0,
      yaw: 0,
      peek: 0,
      lastPerch: -1,
      perchSide: 1,
      look: 0, // how far its face is turned to you
      heading: false,
    };
    const qTmp = new THREE.Quaternion();
    const eTmp = new THREE.Euler();
    const mTmp = new THREE.Matrix4();
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const vC = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    const qFromEuler = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(eTmp.set(x, y, z));
    // a point on the frame, at depth d from you: n = where on the screen (-1..1)
    const onFrame = (nx: number, ny: number, d: number, out: THREE.Vector3) => {
      camera.getWorldDirection(fwd);
      vA.set(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
      return out.copy(camera.position).addScaledVector(vA, d / vA.dot(fwd));
    };
    const SPEED = 0.54; // unhurried, with a little more life
    const planLanding = (t: number, b: NonNullable<typeof beetle>) => {
      fs.v0.copy(fly.v); // it arrives still moving as it was, and slows smoothly to a stop
      fs.v1.set(0, 0, 0);
      fs.fromP.copy(b.root.position);
      fs.fromQ.copy(b.root.quaternion);
      fs.t0 = t;
      fs.mode = "land";
      if (fs.after === "face") {
        // it comes round to face you, somewhere in the frame, and hangs there on its beating wings, looking at you
        // where it has flown to, turned square to you
        fs.toP.copy(fly.pts[fly.pts.length - 1]);
        fs.yaw = Math.atan2(camera.position.x - fs.toP.x, camera.position.z - fs.toP.z);
        fs.toQ.copy(qFromEuler(0.12, fs.yaw, 0)); // nearly level, so its wings spread out behind it rather than up out of the frame
        fs.arc = 0;
        fs.dur = 2.8;
      } else {
        // onto the frame: an edge or a corner, on the glass between you, its head turned in towards you
        // from the left or right side, where the body stays outside and only the face comes in (the frame is too short for that
        // at the top or bottom)
        // the side it has flown to, at about the height it is flying at
        const Fr = view();
        const nx = fs.perchSide;
        // (its body is drawn well above its feet, so for its face to come in low to middling, its feet are lower still)
        const ny = clamp(reach(b.root.position).y - path.lift, PATH.yLo + 0.16, Math.min(PATH.yHi, 0.2) - path.lift); // low on the side, near the lower corner (never up in a top corner, where only its legs would show)
        const d = clamp(camera.position.distanceTo(b.root.position), 6.8 * D_K, 8.5 * D_K); // where it is: it does not swell towards you as it turns
        const P = inFrame(nx, ny, d, vB);
        const C = inFrame(0, 0, d, vC);
        camera.getWorldDirection(fwd);
        const inward = C.clone().sub(P);
        inward.addScaledVector(fwd, -inward.dot(fwd)).normalize();
        // its back away from you, its feet on the glass, its head pointing in from the edge
        // its back away from you and leaning out past the edge, so the shell stays outside the frame and only its face leans in
        const up = fwd.clone().multiplyScalar(Math.cos(1.0)).addScaledVector(inward, -Math.sin(1.0)).normalize();
        const zA0 = inward.clone().addScaledVector(up, -inward.dot(up)).normalize();
        const zA = zA0.applyAxisAngle(up, rnd(-0.3, 0.3));
        const xA = new THREE.Vector3().crossVectors(up, zA).normalize();
        mTmp.makeBasis(xA, up, zA);
        fs.toQ.setFromRotationMatrix(mTmp);
        // its body beyond the edge: only its face, whole, and its antennae come into the frame
        fs.toP.copy(P).addScaledVector(inward, -0.25);
        // then placed by where its face lands on screen: moved in or out until the whole face sits just inside the edge
        const S = b.root.scale.x;
        const headAt = new THREE.Vector3();
        const inset = (h: THREE.Vector3) => Fr.hw - Math.abs(h.x - Fr.cx);
        const want = 0.1 * Math.min(1, Fr.hw * 1.6); // its whole head comes in past the edge (never half of it); its body stays outside // the frame is wide and short: a little more room top and bottom
        for (let it = 0; it < 24; it++) {
          headAt.set(0, STAND * S, 0.62 * BODY * S).applyQuaternion(fs.toQ).add(fs.toP).project(camera);
          const err = want - inset(headAt);
          if (Math.abs(err) < 0.015) break;
          fs.toP.addScaledVector(inward, err * 1.2);
        }
        fs.arc = 0;
        fs.dur = 3.2;
      }
      // never faster than it flies, nor turning faster than it turns in flight: a long way or a big turn takes longer
      fs.dur = Math.max(fs.dur, fs.fromP.distanceTo(fs.toP) / 0.45, fs.fromQ.angleTo(fs.toQ) / 0.5);
    };
    const planTakeoff = (t: number, b: NonNullable<typeof beetle>) => {
      fs.fromP.copy(b.root.position);
      fs.fromQ.copy(b.root.quaternion);
      fs.t0 = t;
      fs.fromFace = fs.mode === "face";
      fs.mode = "takeoff";
      // off across the box, towards its wider side (either way from the middle), a little up or down; it sets off from
      // rest and leaves at just the speed and heading its path carries on with, so the hand-over is seamless
      const rp = reach(fs.fromP);
      const ux = rp.x;
      const dir = Math.abs(ux) > 0.15 ? (ux > 0 ? -1 : 1) : Math.random() < 0.5 ? -1 : 1;
      // (towards the middle of the frame, so you see all of it as it goes)
      const Fv = view();
      b.body.getWorldPosition(vC);
      vC.project(camera);
      vB.copy(fs.fromP).project(camera);
      // (its body is drawn above its feet, by as much as flying level: aim its body low to middling)
      const liftT = path.lift > 0 ? path.lift : clamp((vC.y - vB.y) / Fv.hh, 0, 1.2);
      const slope = Math.atan2(((!full && !wideRef.current ? rnd(-0.3, -0.1) : rnd(-0.85, -0.35)) - rp.y - liftT) * Fv.hh, Math.max(0.05, Math.abs(ux) * Fv.hw * camera.aspect));
      const th0 = dir > 0 ? clamp(slope, -0.6, 0.6) + rnd(-0.08, 0.08) : Math.PI - clamp(slope, -0.6, 0.6) + rnd(-0.08, 0.08);
      fs.dur = 4.4; // unhurried: it opens its wings, lifts away and turns into its flight all in one easy movement
      fs.v0.set(0, 0, 0);
      velFor(th0, fs.v1);
      fs.toP.copy(fs.fromP).addScaledVector(fs.v1, fs.dur * 0.5); // an even gathering of speed
      fs.yaw = th0; // (the heading it leaves on)
      fly.climb = climbFor(th0);
      fly.roll = 0;
      flyQ(th0, fs.toP, 0, nodAt(t + fs.dur), fs.toQ);
    };

    let baseScale = 0;
    let baseProj = [0, 0, 0];
    const pose = (t: number, dt: number) => {
      if (!beetle) return;
      const b = beetle;
      const k = t;
      // its size: larger as the hero's window opens out (see zoomNow)
      if (!baseScale) {
        baseScale = b.root.scale.x;
        baseProj = [b.dustMat.uniforms.proj.value, b.dustBody.uniforms.proj.value, strokeMat.uniforms.proj.value];
      }
      const grow = 1 / zoomNow();
      b.root.scale.setScalar(baseScale * grow);
      // and its dust with it, mote for mote, as if it had come nearer
      b.dustMat.uniforms.proj.value = baseProj[0] * grow;
      b.dustBody.uniforms.proj.value = baseProj[1] * grow;
      strokeMat.uniforms.proj.value = baseProj[2] * grow;
      // walking towards you
      const walkT = clamp(k - T_WALK0, 0, T_STOP - T_WALK0);
      const walking0 = k > T_WALK0 && k < T_STOP;
      const slow = smooth(T_STOP - 1.4, T_STOP, k); // it slows as it arrives
      const zWalk = WALK_FROM + walkT * WALK_SPEED - slow * 0.25;
      const meander = Math.sin(walkT * 0.55) * 0.35 * (1 - slow);
      // opening and lifting off
      let open = smooth(T_OPEN, T_OPEN + 1.0, k);
      let unfold = smooth(T_OPEN + 0.5, T_OPEN + 1.6, k);
      let lift = smooth(T_LIFT, T_LIFT + 2.2, k);
      let walking = walking0;
      let walkAmt = walking0 ? 1 - slow * 0.8 : 0;
      let gait = walkT * 6.283 * 1.35;
      let lookIn = smooth(T_STOP, T_STOP + 0.6, k) * (1 - open);

      if (k < T_FREE && !skipIntro) {
        // it rises to your eye level and hovers there facing you, wings spread
        b.root.position.set(meander + 0.05 * Math.sin(k * 0.9) * lift, 0.18 * lift + 0.03 * Math.sin(k * 1.4) * lift, zWalk - 2.6 * lift); // it drifts back as it rises, so its whole wings are in the frame
        b.root.rotation.set(0.55 * lift, Math.cos(walkT * 0.55) * 0.25 * (1 - slow) + 0.38 * Math.sin((k - T_LIFT) * 0.45) * lift, 0.06 * Math.sin(k * 1.1) * lift); // tipped up as beetles fly, turning slowly so the wings face you
      } else {
        if (!fly.on) {
          fly.on = true;
          fs.mode = "fly";
          fs.air = 1;
          fly.hidden = false;
          camera.updateMatrixWorld(); // this can run before the first frame is drawn
          // it opens out of sight beyond a side (either), flying in towards it, and comes straight to the edge to peep in at you
          const side = 1; // it always comes in from the right
          const d = 8.8 * D_K;
          let sx = side;
          const sy = rnd(PATH.yLo + 0.1, Math.min(PATH.yHi, PATH.yLo + 0.5)); // low, by the right-hand corner
          for (let i = 0; i < 100; i++, sx += side * 0.03) if (outOfSight(inFrame(sx, sy, d, fly.p))) break;
          inFrame(sx + side * 0.3, sy, d, fly.p); // and a little further, so it is wholly unseen as it sets off
          joinPath(t, fly.p, side > 0 ? Math.PI : 0);
          path.mode = "back";
          path.peek = true;
          fly.v.copy(velFor(path.th, new THREE.Vector3()));
          fly.yaw = yawFor(path.th, fly.p);
          fly.climb = climbFor(path.th);
          fly.roll = 0;
          b.root.position.copy(fly.p);
          flyQ(path.th, fly.p, 0, nodAt(t), b.root.quaternion);
        }
        // the frame opened out or closed while it was peeping in at an edge: that edge has moved, so it flies off
        // with the film open (and its sound on) it speaks: as it comes into view, when it peeps in at you, and now and then
        // as it flies across; its mouth and antennae move with each little sung syllable
        if ((full || wideRef.current) && (++humTick & 3) === 0) {
          const r = reach(b.root.position);
          const seen = b.root.visible && !(Math.abs(r.x) > 1 + r.rx || r.y > 1 + r.down || r.y < -1 - r.up);
          const perched = fs.mode === "perch";
          const due = t - talk.last > 4 && (talk.t0 < 0 || t > talk.t0 + talk.len + 0.4);
          const say = (delay: number) => {
            talk.queued = t + delay;
          };
          if (due && talk.queued < 0) {
            if (seen && !talk.seen) say(rnd(0.5, 1.2));
            else if (perched && !talk.perched) say(rnd(0.6, 1));
            else if (seen && t - talk.last > rnd(12, 20)) say(0);
          }
          if (talk.queued >= 0 && t >= talk.queued) {
            talk.queued = -1;
            const syl = seen || perched ? ambience().speak(clamp(r.x, -1.5, 1.5)) : [];
            if (syl.length) {
              talk.syl = syl;
              talk.t0 = t;
              talk.len = syl[syl.length - 1][0] + syl[syl.length - 1][1];
              talk.last = t;
            }
          }
          talk.seen = seen;
          talk.perched = perched;
        }
        if (wideRef.current !== lastWide) {
          lastWide = wideRef.current;
          if (fs.mode === "perch" || (fs.mode === "land" && fs.after === "perch")) planTakeoff(t, b);
        }
        if (fs.mode === "fly") {
          fs.air = 1;
          stepPath(t, dt, b);
        } else if (fs.mode === "land" || fs.mode === "takeoff") {
          const u = clamp((t - fs.t0) / fs.dur, 0, 1);
          const e = u * u * (3 - 2 * u);
          // a smooth curve that leaves at the speed it came in with and arrives at the speed it goes on with (Hermite)
          void e;
          const u2 = u * u;
          const u3 = u2 * u;
          b.root.position
            .copy(fs.fromP).multiplyScalar(2 * u3 - 3 * u2 + 1)
            .addScaledVector(fs.v0, (u3 - 2 * u2 + u) * fs.dur)
            .addScaledVector(fs.toP, -2 * u3 + 3 * u2)
            .addScaledVector(fs.v1, (u3 - u2) * fs.dur);
          b.root.position.y += Math.sin(Math.PI * u) * fs.arc;
          qTmp.slerpQuaternions(fs.fromQ, fs.toQ, smooth(fs.mode === "land" ? 0.15 : 0.06, fs.mode === "land" ? 0.85 : 0.94, u));
          b.root.quaternion.copy(qTmp);
          // landing: the wings fold as it touches down; taking off: they open before it rises
          // (coming to hang in front of you, or leaving from there, it stays on the wing)
          fs.air = fs.mode === "land" ? (fs.after === "face" ? 1 : 1 - smooth(0.7, 1, u)) : fs.fromFace ? 1 : smooth(0, 0.3, u);
          if (u >= 1) {
            if (fs.mode === "land") {
              fs.mode = fs.after;
              fs.settle = 0;
              fs.until = t + rnd(3, 4.5); // a look, then on its way again
            } else {
              fs.mode = "fly";
              fly.p.copy(b.root.position);
              fly.v.copy(fs.v1); // carrying on at just the speed and heading it took off with
              joinPath(t, fly.p, fs.yaw);
              fly.yaw = yawFor(fs.yaw, fly.p);
            }
          }
        } else if (fs.mode === "show") {
          // seen from above: back to you, wings beating, turning slowly round; at the end it tips level and goes
          const u = clamp((t - fs.t0) / fs.dur, 0, 1);
          b.root.position.copy(fs.toP);
          b.root.position.y += 0.05 * Math.sin(t * 1.2);
          const level = smooth(0.7, 1, u);
          fs.air = 1;
          b.root.quaternion.copy(qFromEuler(1.25 * (1 - level) + 0.4 * level, fs.yaw + u * Math.PI * 0.85, 0));
          if (u >= 1) {
            planTakeoff(t, b);
            fs.fromFace = true; // it is already on the wing
          }
        } else if (fs.mode === "face") {
          // hanging in the air in front of you, wings beating slowly, looking at you; it sways and breathes
          // its sway grows in from stillness as it settles, and starts from nothing, so there is no jump as it arrives
          fs.settle = Math.min(1, fs.settle + dt / 2);
          const sw = fs.settle * fs.settle * (3 - 2 * fs.settle);
          const ft = t - fs.t0 - fs.dur;
          b.root.position.copy(fs.toP);
          b.root.position.x += Math.sin(ft * 0.7) * 0.06 * sw;
          b.root.position.y += Math.sin(ft * 1.1) * 0.05 * sw;
          b.root.quaternion.copy(fs.toQ).multiply(qTmp.setFromEuler(eTmp.set(0.05 * Math.sin(ft * 0.8) * sw, 0.22 * Math.sin(ft * 0.45) * sw, 0.05 * Math.sin(ft * 0.9) * sw)));
          fs.air = 1;
          if (t > fs.until) planTakeoff(t, b);
        } else {
          // on the frame, peeping in at you; it breathes, its antennae feel the air
          fs.air = 0;
          if (t > fs.until) planTakeoff(t, b);
        }
        // a shadow only while it is flying about; looking at you, from the air or the frame, it casts none
        const shadowGoal = fs.mode === "fly" || fs.mode === "takeoff" || (fs.mode === "land" && fs.after !== "face") ? 0.38 : 0;
        shadowAmt += (shadowGoal - shadowAmt) * Math.min(1, dt * 1.5);
        // its wings and cases follow how much it is in the air; legs too
        open = smooth(0, 0.6, fs.air);
        unfold = smooth(0.25, 1, fs.air);
        lift = fs.air;
        walking = false;
        walkAmt = walking ? 1 - smooth(fs.until - 0.6, fs.until, t) : 0;
        gait = fs.gait;
        fs.peek += ((fs.mode === "perch" ? 1 : 0) - fs.peek) * Math.min(1, dt * 1.5);
        // its face turns to you slowly once it has settled, and slowly away again as it readies to go
        fs.look += ((fs.mode === "perch" ? 1 : 0) - fs.look) * Math.min(1, dt * 0.9);
        lookIn = fs.peek;
      }
      b.root.visible = k > T_WALK0 - 0.1 && !(fly.on && fs.mode === "fly" && fly.hidden);

      // body sway with each step
      b.body.position.y = STAND + (walking ? 0.004 * Math.sin(gait * 2) * walkAmt : 0);
      b.body.rotation.z = walking ? 0.03 * Math.sin(gait) * walkAmt : 0;
      b.head.rotation.y = (0.12 + 0.1 * fs.peek) * Math.sin(k * 0.7) * (1 - open);
      // it looks up at you; on the frame it turns its head right round to you
      b.head.rotation.x = (-0.1 * (1 - fs.peek) + 0.55 * fs.peek) * (k < T_FREE ? lookIn : 1) * (1 - open);
      // speaking: its mouth opens and closes with each syllable, its head lifts a little to you and nods with the words
      const tk = talkNow(k);
      b.mouth.scale.set(0.07 * (1 + 0.25 * tk.mouth), 0.04 * (1 + 1.6 * tk.mouth), 0.05);
      b.mouth.position.y = -0.06 - 0.018 * tk.mouth;
      b.head.rotation.x += -0.12 * tk.on + 0.06 * tk.mouth;
      b.head.rotation.y += 0.05 * tk.on * Math.sin(k * 9);
      // peeping in at you, it turns its face right round to you, so its eyes meet yours (as far as its neck lets it)
      if (fs.look > 0.01) {
        b.body.updateWorldMatrix(true, false);
        hdTmp.copy(camera.position);
        b.body.worldToLocal(hdTmp).sub(b.head.position).normalize();
        hdQ.setFromUnitVectors(hdZ, hdTmp);
        const ang = 2 * Math.acos(clamp(hdQ.w, -1, 1));
        const reachK = ang > 1.35 ? 1.35 / ang : 1;
        hdQ2.identity().slerp(hdQ, reachK);
        // (its little nod as it speaks, on top)
        hdQ3.setFromEuler(hdE.set(-0.1 * tk.on + 0.06 * tk.mouth, 0.04 * Math.sin(k * 0.7), 0));
        hdQ2.multiply(hdQ3);
        b.head.quaternion.slerp(hdQ2, smooth(0, 1, fs.look) * 0.95);
      }
      // the antennae feel the air all the time: a slow searching sway, quicker while it walks, swept back in flight
      const airborne = lift;
      b.antennae.forEach((a, i) => {
        const sd = i === 0 ? 1 : -1;
        const w = walking ? 2.6 : 1.4;
        a.rotation.y = sd * (0.35 + 0.15 * Math.sin(k * w + i * 1.3) + 0.25 * airborne);
        // (speaking, they lift and quiver with each syllable)
        a.rotation.x = -0.35 + 0.12 * Math.sin(k * w * 0.8 + i * 2) + 0.35 * airborne - (0.35 * tk.on + 0.12 * tk.mouth) * (1 - 0.5 * airborne);
        a.rotation.y += sd * 0.1 * tk.mouth;
        // a wave runs along each antenna, joint by joint, so it curls and uncurls as it feels the air
        (a.userData.joints as THREE.Group[]).forEach((j, n) => {
          const ph = k * w * 1.1 - n * 0.7 + i * 2.1;
          j.rotation.y = n === 0 ? 0 : sd * (0.12 + 0.12 * Math.sin(ph));
          j.rotation.x = n === 0 ? 0 : 0.1 + 0.1 * Math.sin(ph * 0.8 + 1.3) - 0.08 * airborne;
        });
      });
      const st = walking ? walkAmt : 0;
      for (const L of b.legs) {
        const g = gait + L.phase;
        const sd = L.side > 0 ? -1 : 1;
        // walking: each leg swings forward lifted, then pushes back planted (a tripod gait)
        const swing = Math.sin(g) * st;
        const up = Math.max(0, Math.cos(g)) * st;
        // flying: the legs hang and paddle softly in the air, each a little out of time with the next
        const paddle = Math.sin(k * 1.6 + L.row * 1.1 + (L.side > 0 ? 0 : 0.6)) * airborne;
        // peeping in at you, its legs are drawn back and folded in against it, out of the frame, so only its head comes in
        const tuck = smooth(0, 1, fs.peek);
        L.root.rotation.y = L.yawBase + sd * (0.45 * swing + 0.18 * paddle) - sd * 0.55 * tuck;
        L.hip.rotation.z = 0.35 + 0.42 * up - 0.4 * airborne + 0.12 * paddle + 0.7 * tuck;
        L.knee.rotation.z = -1.85 - 0.3 * up + 0.35 * airborne + 0.15 * paddle - 0.5 * tuck;
      }
      // wing cases lift and part; wings unfold from under them and beat, slowly
      b.cases.forEach((c, i) => {
        const s = i === 0 ? 1 : -1;
        c.rotation.set(0.4 * open, s * 0.22 * open, -s * 0.85 * open); // lifted and swung well apart, so the wings come out clear of them
      });
      wingPhase += dt * 6.283 * 0.38 * unfold; // one slow, wide beat every few seconds
      const beat = Math.sin(wingPhase) * unfold;
      b.dustMat.uniforms.open.value = unfold;
      b.wings.forEach((w, i) => {
        const s = i === 0 ? 1 : -1;
        const fold = 1 - unfold;
        w.rotation.y = s * (1.62 * fold + (0.8 - 0.16 * Math.cos(wingPhase)) * unfold); // swept back, so their faces catch the eye
        w.rotation.z = s * (0.14 + 0.32 * beat) * unfold; // a slow, wide beat that stays above level: the wings never dip towards the floor
        w.position.y = 0.12 + 0.22 * unfold; // the wings rise out between the parted cases, above the back, never through it
        w.scale.setScalar((0.5 + 0.5 * unfold) * (0.88 / BODY) * b.wingK); // as large as before, against the smaller body
        w.visible = unfold > 0.02;
      });

      // short pen strokes flick off the wings as they beat and drift away into the air
      emitCarry += dt * 420 * unfold / Math.pow(aw2.k, 4); // (far away it leaves only a faint dust, as it is only a speck there)
      while (emitCarry >= 1) {
        emitCarry -= 1;
        const wi = Math.random() < 0.5 ? 0 : 1;
        const s = wi === 0 ? 1 : -1;
        const along = Math.random();
        emitAt.set(s * along * b.WL * 0.92, 0, rnd(-0.35, 0.15) * b.WL * 0.6 * (1 - along * 0.5));
        b.wings[wi].localToWorld(emitAt);
        spawn(emitAt, t);
      }
      // the same dust rises off its body wherever it goes, like smoke: thick as it comes walking out of the haze, a soft
      // trail after that, walking or flying
      if (b.root.visible) {
        bodyCarry += (dt * (walking0 ? 260 : fs.mode === "fly" ? 720 : 260)) / Math.pow(aw2.k, 4); // flying, it trails a fuller cloud round its body
        b.root.getWorldPosition(wp);
        while (bodyCarry >= 1) {
          bodyCarry -= 1;
          const th = rnd(0, 6.283);
          const ph = rnd(-0.3, 1.3);
          emitAt.set(Math.cos(th) * 0.44 * Math.cos(ph * 0.6), 0.05 + Math.sin(ph) * 0.38, Math.sin(th) * 0.55);
          b.body.localToWorld(emitAt);
          spawn(emitAt, t, wp);
        }
        // in flight, dust pours off the humps of its back and streams out behind it, a long glittering wake
        if ((fs.mode === "fly" && !fly.hidden) || fs.mode === "takeoff" || fs.mode === "land") {
          backCarry += dt * 700 * fs.air;
          trail.copy(fly.v).multiplyScalar(-0.35 / aw2.k);
          while (backCarry >= 1) {
            backCarry -= 1;
            emitAt.set(rnd(-0.38, 0.38), rnd(0.18, 0.46), rnd(-0.55, 0.15));
            b.body.localToWorld(emitAt);
            spawn(emitAt, t, wp, trail);
          }
        }
      }

      b.root.getWorldPosition(wp);
      // its pupils turn to you: each sits on the side of its eye that faces the camera
      for (const pu of b.pupils) {
        const eye = pu.parent!;
        eye.updateWorldMatrix(true, false);
        eyeTmp.copy(camera.position);
        eye.worldToLocal(eyeTmp);
        void eyeTmp;
        pu.position.set(0, 0, 0);
        pu.lookAt(camera.position); // its iris and pupil turned to you
      }
      // the soft shade below it: it follows it across the floor, spreads and fades as it rises
      const hgt = Math.max(0, wp.y - FLOOR);
      const sz = b.root.scale.x * BODY * (1.9 + hgt * 0.9);
      shadow.position.set(wp.x, FLOOR + 0.004, wp.z);
      shadow.scale.set(sz * 1.25, sz, 1);
      shadow.rotation.z = -Math.atan2(Math.sin(b.root.rotation.y), Math.cos(b.root.rotation.y));
      shadowMat.opacity = (shadowAmt / 0.38) * 0.42 / (1 + hgt * 0.8);
    };

    /* ---------------- strokes off the wings ---------------- */
    const DN = 12000;
    const dust = makeStrokes(DN);
    const dustVel = new Float32Array(DN * 3);
    const dustDir = new Float32Array(DN * 3);
    const dustBorn = new Float32Array(DN).fill(-99);
    const dustLife = new Float32Array(DN).fill(1);
    const dustLen = new Float32Array(DN);
    let dustNext = 0;
    const spawn = (at: THREE.Vector3, t: number, smokeFrom?: THREE.Vector3, drift?: THREE.Vector3) => {
      const i = dustNext;
      dustNext = (dustNext + 1) % DN;
      dust.pos[i * 6] = at.x;
      dust.pos[i * 6 + 1] = at.y;
      dust.pos[i * 6 + 2] = at.z;
      dustVel[i * 3] = rnd(-0.1, 0.1);
      dustVel[i * 3 + 1] = rnd(-0.14, 0.03);
      dustVel[i * 3 + 2] = rnd(-0.1, 0.1);
      const a = rnd(0, 6.283);
      const e = rnd(-0.5, 0.5);
      dustDir[i * 3] = Math.cos(a) * Math.cos(e);
      dustDir[i * 3 + 1] = Math.sin(e);
      dustDir[i * 3 + 2] = Math.sin(a) * Math.cos(e);
      dustLen[i] = rnd(0.05, 0.16);
      dustBorn[i] = t;
      dustLife[i] = rnd(1.4, 3);
      if (smokeFrom) {
        // smoke: it drifts out from the body and rises slowly, spreading, and lingers
        const ox = at.x - smokeFrom.x;
        const oz = at.z - smokeFrom.z;
        const ol = Math.hypot(ox, oz) || 1;
        dustVel[i * 3] = (ox / ol) * rnd(0.04, 0.16) + rnd(-0.05, 0.05);
        dustVel[i * 3 + 1] = rnd(-0.1, 0.04);
        dustVel[i * 3 + 2] = (oz / ol) * rnd(0.04, 0.16) + rnd(-0.05, 0.05);
        dustLen[i] = rnd(0.03, 0.09);
        dustLife[i] = rnd(2.2, 4.5);
        if (drift) {
          // left behind as it flies on, spreading as it falls back
          dustVel[i * 3] = drift.x + rnd(-0.08, 0.08);
          dustVel[i * 3 + 1] = drift.y + rnd(-0.02, 0.1);
          dustVel[i * 3 + 2] = drift.z + rnd(-0.08, 0.08);
          dustLife[i] = rnd(1.6, 3.4);
        }
      }
    };
    const stepDust = (t: number, dt: number) => {
      for (let i = 0; i < DN; i++) {
        const age = t - dustBorn[i];
        const life = dustLife[i];
        const a = age < 0 || age > life ? 0 : Math.sin((age / life) * Math.PI) * 0.75;
        const o = i * 6;
        dust.pos[o] += dustVel[i * 3] * dt;
        dust.pos[o + 1] += dustVel[i * 3 + 1] * dt;
        dust.pos[o + 2] += dustVel[i * 3 + 2] * dt;
        // the stroke draws itself out, then shortens as it fades
        const len = dustLen[i] * Math.min(1, age * 3) * (0.4 + 0.6 * a);
        dust.pos[o + 3] = dust.pos[o] + dustDir[i * 3] * len;
        dust.pos[o + 4] = dust.pos[o + 1] + dustDir[i * 3 + 1] * len;
        dust.pos[o + 5] = dust.pos[o + 2] + dustDir[i * 3 + 2] * len;
        dust.alpha[i * 2] = a;
        dust.alpha[i * 2 + 1] = a * 0.35; // a stroke thins out towards its end
      }
      dust.geo.attributes.position.needsUpdate = true;
      dust.geo.attributes.alpha.needsUpdate = true;
    };
    let wingPhase = 0;

    let tLast = 0;
    const step = (t: number) => {
      const dt = clamp(t - tLast, 0, 0.1);
      tLast = t;
      // smoke rolls in for the entrance, then clears away completely, leaving the painting as it is
      const smokeIn = (skipIntro ? 0.35 : 1) * smooth(0.3, 2.8, t) * (1 - smooth(skipIntro ? 2 : T_STOP - 1, skipIntro ? 6 : T_STOP + 4, t));
      for (const p of puffs) {
        p.s.visible = smokeIn > 0.002;
        p.s.position.set(p.base.x + Math.sin(t * 0.05 + p.phase) * 1.2 + t * p.drift * 0.3, p.base.y + Math.sin(t * 0.13 + p.phase) * 0.08, p.base.z);
        if (p.s.position.x > 8) p.base.x -= 16;
        if (p.s.position.x < -8) p.base.x += 16;
        p.s.material.rotation = p.phase + t * p.spin;
        const near = clamp((p.base.z + 14) / 17, 0, 1);
        p.s.material.opacity = smokeIn * (0.18 + 0.2 * (1 - near)) * (0.75 + 0.25 * Math.sin(t * 0.3 + p.phase));
      }
      // the marks in the air drift slowly and come and go
      const airIn = smooth(0.8, 3, t);
      for (let i = 0; i < N; i++) {
        const m = airSeed[i];
        const x = m.x + Math.sin(t * 0.13 + m.ph) * 0.4 + t * 0.04;
        const wx = ((x + 6) % 12 + 12) % 12 - 6;
        const y = m.y + Math.sin(t * 0.21 + m.ph * 1.7) * 0.12;
        const z = m.z + Math.cos(t * 0.1 + m.ph) * 0.3;
        const an = m.ang + Math.sin(t * 0.3 + m.ph) * 0.3;
        const o = i * 6;
        air.pos[o] = wx;
        air.pos[o + 1] = y;
        air.pos[o + 2] = z;
        air.pos[o + 3] = wx + Math.cos(an) * m.len;
        air.pos[o + 4] = y + Math.sin(an) * m.len;
        air.pos[o + 5] = z;
        const fade = clamp((z + 9) / 4, 0, 1); // faint far back
        const tw = 0.5 + 0.5 * Math.sin(t * 0.5 + m.ph * 3);
        air.alpha[i * 2] = airIn * m.a * tw * fade;
        air.alpha[i * 2 + 1] = airIn * m.a * tw * fade * 0.3;
      }
      air.geo.attributes.position.needsUpdate = true;
      air.geo.attributes.alpha.needsUpdate = true;
      // a slow, breathing camera, as if held
      // for the walk-in it looks along the floor; once the beetle is up it tilts slowly up, so the beetle keeps to the lower
      // part of the frame and its wings have the whole sky above it
      const up = skipIntro ? 1 : smooth(T_LIFT, T_LIFT + 3.5, t);
      camera.position.set(CAM.x + Math.sin(t * 0.21) * 0.06, 0.42 + (CAM.y - 0.42) * up + Math.sin(t * 0.17) * 0.03, CAM.z);
      camera.lookAt(0, 0.3 + 0.25 * up, 0);
      pose(t, dt);
      stepDust(t, dt);
      sketchU.time.value = t;
      glazeMat.uniforms.time.value = t;
      // the beetle leaves a breath of dark grey on the painting as it goes; old paint slowly soaks away
      paintFade += dt;
      if (paintFade > 0.25) {
        paintFade = 0;
        pg.globalCompositeOperation = "destination-out";
        pg.fillStyle = "rgba(0,0,0,0.02)";
        pg.fillRect(0, 0, PCW, PCH);
        pg.globalCompositeOperation = "source-over";
      }
      if (beetle && beetle.root.visible && dt > 0) {
        ndc.copy(wp).project(camera);
        const x = (ndc.x * 0.5 + 0.5) * PCW;
        const y = (0.5 - ndc.y * 0.5) * PCH;
        const near = clamp(5.5 / Math.max(1, camera.position.distanceTo(wp)), 0.3, 1.6);
        const flying = t > T_LIFT ? 1 : 0;
        const n = Math.ceil(dt * 20);
        for (let i = 0; i < n; i++) {
          const spread = PCH * 0.22 * near * (0.4 + flying);
          dab(x + rnd(-1, 1) * spread * 1.4, y + rnd(-0.4, 0.8) * spread, PCH * rnd(0.05, 0.13) * near, 0.04);
        }
      }
      paintTex.needsUpdate = true;
    };

    let clock = 0;
    let tPrev = 0;
    let visible = true;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible) {
        tPrev = now;
        return;
      }
      if (!tPrev) tPrev = now;
      clock += Math.min(0.05, (now - tPrev) / 1000);
      tPrev = now;
      step(clock);
      renderer.render(scene, camera);
    };


    const img = (src: string) =>
      new Promise<HTMLImageElement>((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = src;
      });
    img(WING).then((wingImg) => {
      if (!alive) return;
      // the same size on screen in every box: as large as it is in the tall painting at the foot of the page, so in the
      // shorter box at the top of the home page it is drawn larger to match
      beetle = buildBeetle(drawnWing(wingImg), stippledWing(wingImg, 3.7, 8000), sketchU, (VH * pr) / (2 * Math.tan((12 * Math.PI) / 180)), 5);
      beetle.root.visible = false;
      scene.add(beetle.root);
      // first frame: the paper, before anything
      step(0);
      renderer.render(scene, camera);
      const begin = () => {
        if (!alive) return;
        if (still) {
          step(T_STOP + 0.8);
          renderer.render(scene, camera);
          return;
        }
        if (!ENTERS) {
          // a few seconds already played, out of sight: it is in full flight, its dust trailing behind it, from the first frame
          for (let i = 0; i < 120; i++) {
            clock += 1 / 30;
            step(clock);
          }
          renderer.render(scene, camera);
        }
        raf = requestAnimationFrame(frame);
        const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
        io.observe(host);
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
    });

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cleanup.forEach((fn) => fn());
    };
  }, [key]);

  return <div key={key} ref={hostRef} aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }} />;
}
