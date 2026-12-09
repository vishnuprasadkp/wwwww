import type { MothColors } from "@/components/copilot/Moth";
import type { InkPalette } from "@/components/home/HeroInk";

/**
 * The painting section at the foot of every page: its ground, its moth and the paint the moth sprays, each taken from the
 * six designs. In the designs the moth is two colours: a pale one for its head, body, antennae and fore wings, and a dark
 * one for its under-wings and the fine lines in its fore wings. The paint is the pale tint of its spray.
 */
type Rgb = [number, number, number];
export type Scheme = { name: string; bg: string; moth: MothColors; paint: Rgb; gain: number };

const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** A colour part of the way from `a` to `b`: the beetle's third colour, a grey between its pale and its dark one. */
function mix(a: string, b: string, t: number): string {
  const x = hex(a);
  const y = hex(b);
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

/** `wing` is the moth's pale colour, `dark` its dark colour, `spray` the paint, all read off the design. */
export function scheme(name: string, bg: string, wing: string, dark: string, spray: string, gain = 0.65): Scheme {
  return {
    name,
    bg,
    // the drawing's four colours: the wing cases (a grey, inside), the under-wings, the outside (head, shield, antennae, legs and the case outline: white), and the lines cut into the cases
    moth: { grey: mix(wing, dark, 0.45), hind: dark, deep: wing, vein: dark },
    paint: hex(spray),
    gain,
  };
}

export const SCHEMES = {
  charcoal: scheme("charcoal", "#545454", "#f8f8f8", "#292a2a", "#a6a6a6"),
  film: scheme("film", "#474747", "#f8f8f8", "#2f2f2f", "#727272"),
  filmHero: scheme("filmHero", "#525252", "#f8f8f8", "#383838", "#808080"), // the film at the top of the home page: a little lighter // the beetle films: a soft, light grey
  mist: scheme("mist", "#8ea1a9", "#f7f9fa", "#57676c", "#e0edf3"),
  moss: scheme("moss", "#698369", "#f7faf7", "#3d573d", "#bfd3c1"),
  clay: scheme("clay", "#8c5a40", "#fbf8f6", "#653a20", "#cda38c"),
  slate: scheme("slate", "#596b73", "#f3f5f7", "#33464d", "#a2b3ba"),
  sage: scheme("sage", "#93a992", "#f4f6f4", "#517252", "#dcefde", 1),
} as const;

/**
 * Which design each painting already in the portfolio is: Home and About end on the charcoal one (`footer-bg.png`), and each
 * case study ends on its own closing image. The ground of each is the image already there; the moth is added on top of it.
 */
export const SCHEME_FOR_CLOSING: Record<string, keyof typeof SCHEMES> = {
  "es-closing": "mist", // enterprise search: the light blue-grey
  "adeo-closing": "moss", // Adeo: the green
  "agent-closing": "clay", // AI agent: the terracotta
  "hdfc-closing": "slate", // HDFC: the slate
  "sony-closing": "sage", // Sony: the sage
};

/**
 * The moving wash behind a painting, made only from that painting's own colours: its ground in the middle, deepened
 * towards its dark colour and lightened towards its paint colour. A grey ground stays grey, a green one green.
 */
/** `k`: how strong the light and dark in the wash are (1 as designed; more, and its moving shapes show more clearly). */
export function inkPalette(s: Scheme, k = 1): InkPalette {
  const g = hex(s.bg).map((v) => v / 255) as Rgb;
  const d = hex(s.moth.hind).map((v) => v / 255) as Rgb;
  const l = s.paint.map((v) => v / 255) as Rgb;
  const lerp = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  return { pale: lerp(g, l, Math.min(0.9, 0.28 * k)), light: lerp(g, l, Math.min(0.6, 0.12 * k)), mid: g, deep: lerp(g, d, Math.min(0.9, 0.4 * k)), grey: lerp(g, d, Math.min(0.6, 0.18 * k)) };
}

export const schemeForClosing = (closing: string): Scheme => SCHEMES[SCHEME_FOR_CLOSING[closing] ?? "charcoal"];

// a deep charcoal wash with real movement in it: warm light grey and cool blue-grey shapes drifting through it, and deep
// shadow between them, so you feel the colour moving
export const HERO_INK: InkPalette = {
  pale: [0.43, 0.415, 0.395], // warm light grey
  light: [0.325, 0.335, 0.35], // cool blue-grey
  mid: [0.243, 0.243, 0.247], // the ground
  deep: [0.135, 0.135, 0.142], // shadow
  grey: [0.31, 0.295, 0.28], // a warm grey that drifts through
};

/**
 * The hero's wash goes through the colours of the case study cards on the home page, in their darker shades: the AI agent's
 * terracotta, Enterprise Search's blue-grey and Adeo's green, each with its own light and shade.
 */
const card = (pale: string, light: string, mid: string, deep: string, grey: string): InkPalette => ({ pale: hex(pale).map((v) => v / 255) as Rgb, light: hex(light).map((v) => v / 255) as Rgb, mid: hex(mid).map((v) => v / 255) as Rgb, deep: hex(deep).map((v) => v / 255) as Rgb, grey: hex(grey).map((v) => v / 255) as Rgb });
export const HERO_INKS: InkPalette[] = [
  HERO_INK,
  card("#a2613f", "#975839", "#8b4e33", "#703e29", "#8a5f4a"), // the AI agent card's terracotta
  card("#8fa5af", "#839aa4", "#76909b", "#5f7883", "#7e929a"), // the Enterprise Search card's blue-grey
  card("#718d6f", "#668368", "#5a7759", "#476146", "#667b63"), // the Adeo card's green
];
