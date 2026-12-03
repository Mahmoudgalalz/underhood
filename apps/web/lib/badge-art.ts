/**
 * Badge and license art, shared by the React frames (components/game/BadgeFrame.tsx), the
 * build-time OG images (scripts/og-images.mts) and the in-browser "Download card" canvas.
 * Colors are token names ("brand-amber" = --uh-color-brand-amber), never raw values.
 */
import type { BadgeGlyph, BadgeTier } from "@underhood/content/schema";

/** The license hexagon (components/game/LicenseBadge.tsx), viewBox -50 -50 100 100. */
export const HEX = "0,-44 38,-22 38,22 0,44 -38,22 -38,-22";
export const HEX_OUTER = "0,-50 43,-25 43,25 0,50 -43,25 -43,-25";

const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;

/** Stroke-only glyphs, drawn inside the hexagon (about ±20 units). */
export const GLYPHS: Record<BadgeGlyph | "unknown", string> = {
  play: "M-8 -15 L14 0 L-8 15 Z",
  trace: `${circle(-4, -4, 13)} M5 5 L17 17`,
  key: `${circle(-9, 0, 8)} M-1 0 H18 M12 0 V8 M17 0 V6`,
  pen: "M-15 15 L-12 4 L7 -15 L15 -7 L-4 12 Z M3 -11 L11 -3",
  check: "M-14 0 L-4 10 L16 -10",
  flame: "M0 -20 C9 -9 14 -2 14 6 C14 14 8 19 0 19 C-8 19 -14 14 -14 6 C-14 -1 -8 -5 -5 -12 C-2 -6 1 -5 0 -20 Z",
  star: "M0 -19 L5.6 -6.5 L19 -5.9 L8.7 2.6 L12 16 L0 8.5 L-12 16 L-8.7 2.6 L-19 -5.9 L-5.6 -6.5 Z",
  doc: "M-12 -18 H5 L13 -10 V18 H-12 Z M-5 -3 H6 M-5 6 H6",
  keys: `${circle(-9, -7, 6)} M-3 -7 H16 M11 -7 V-1 ${circle(-9, 9, 6)} M-3 9 H16 M11 9 V15`,
  target: `${circle(0, 0, 17)} ${circle(0, 0, 8)} M0 -2 V2`,
  list: "M-15 -12 H15 M-15 0 H15 M-15 12 H5",
  ribbon: `${circle(0, -6, 11)} M-7 3 L-11 20 L0 14 L11 20 L7 3`,
  shield: "M0 -20 L16 -13 V0 C16 10 8 16 0 20 C-8 16 -16 10 -16 0 V-13 Z M-7 0 L-2 5 L8 -5",
  bolt: "M4 -20 L-10 3 H1 L-4 20 L10 -3 H-1 Z",
  eye: `M-20 0 C-10 -14 10 -14 20 0 C10 14 -10 14 -20 0 Z ${circle(0, 0, 5)}`,
  crown: "M-17 12 V-9 L-8 1 L0 -14 L8 1 L17 -9 V12 Z",
  map: "M-18 -13 L-6 -18 L6 -13 L18 -18 V13 L6 18 L-6 13 L-18 18 Z M-6 -18 V13 M6 -13 V18",
  stopwatch: `${circle(0, 4, 14)} M0 4 V-4 M-5 -17 H5 M0 -17 V-10`,
  infinity: "M0 0 C-6 -10 -19 -10 -19 0 C-19 10 -6 10 0 0 C6 -10 19 -10 19 0 C19 10 6 10 0 0 Z",
  braces: "M-7 -18 C-13 -18 -13 -12 -13 -6 C-13 -2 -15 0 -19 0 C-15 0 -13 2 -13 6 C-13 12 -13 18 -7 18 M7 -18 C13 -18 13 -12 13 -6 C13 -2 15 0 19 0 C15 0 13 2 13 6 C13 12 13 18 7 18",
  moon: "M6 -18 A18 18 0 1 0 18 8 A14 14 0 1 1 6 -18 Z",
  unknown: "M-8 -8 C-8 -18 9 -18 9 -8 C9 -1 0 -1 0 7 M0 15 V16",
};

/** Frame kinds: a badge tier, an unearned badge ("locked"), or an unearned hidden one ("unknown"). */
export type FrameKind = BadgeTier | "locked" | "unknown";
export interface FrameStyle {
  stroke: string;
  glyph: string;
  fill: string;
  strokeWidth: number;
  dashed?: boolean;
  /** Outer ring (legend: violet, slowly turning). */
  ring?: string;
  /** Soft glow (distinction: cyan). */
  glow?: string;
}
export const FRAMES: Record<FrameKind, FrameStyle> = {
  field: { stroke: "border-strong", glyph: "text-primary", fill: "bg-raised", strokeWidth: 3 },
  commendation: { stroke: "brand-amber", glyph: "brand-amber", fill: "bg-raised", strokeWidth: 4 },
  distinction: { stroke: "data-cyan", glyph: "data-cyan-light", fill: "bg-raised", strokeWidth: 4, glow: "data-cyan" },
  legend: { stroke: "echo-violet", glyph: "echo-violet", fill: "bg-raised", strokeWidth: 4, ring: "echo-violet" },
  hidden: { stroke: "echo-violet", glyph: "text-primary", fill: "bg-raised", strokeWidth: 3, dashed: true },
  locked: { stroke: "text-muted", glyph: "text-muted", fill: "bg-surface", strokeWidth: 2 },
  unknown: { stroke: "text-muted", glyph: "text-muted", fill: "bg-surface", strokeWidth: 2, dashed: true },
};

/** Token color for a tier's label text. */
export const TIER_COLOR: Record<BadgeTier, string> = {
  field: "text-secondary",
  commendation: "brand-amber",
  distinction: "data-cyan",
  legend: "echo-violet",
  hidden: "echo-violet",
};

/** "brand-amber" -> tokens.color.brand.amber, for contexts without CSS variables (OG, canvas). */
export function tokenColor(colors: Record<string, Record<string, string>>, name: string): string {
  const i = name.indexOf("-");
  return colors[name.slice(0, i)]?.[name.slice(i + 1)] ?? colors.text?.primary ?? "currentColor";
}

/** Standalone SVG for a badge frame, with colors resolved from the token object. */
export function badgeSvg(kind: FrameKind, glyph: BadgeGlyph | "unknown", colors: Record<string, Record<string, string>>, size = 240): string {
  const f = FRAMES[kind];
  const c = (n: string) => tokenColor(colors, n);
  const dash = f.dashed ? ` stroke-dasharray="8 6"` : "";
  const glow = f.glow
    ? `<defs><filter id="g" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="${c(f.glow)}" flood-opacity="0.8"/></filter></defs>`
    : "";
  const ring = f.ring ? `<polygon points="${HEX_OUTER}" fill="none" stroke="${c(f.ring)}" stroke-width="2.5" stroke-dasharray="3 5" opacity="0.9"/>` : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-52 -52 104 104">${glow}${ring}` +
    `<polygon points="${HEX}" fill="${c(f.fill)}" stroke="${c(f.stroke)}" stroke-width="${f.strokeWidth}"${dash}${f.glow ? ` filter="url(#g)"` : ""}/>` +
    `<path d="${GLYPHS[glyph]}" fill="none" stroke="${c(f.glyph)}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  );
}

/** License hexagon as a standalone SVG (earned: amber fill and check; delegated adds the violet ring). */
export function licenseSvg(state: "earned" | "delegated", colors: Record<string, Record<string, string>>, size = 240): string {
  const c = (n: string) => tokenColor(colors, n);
  const ring = state === "delegated" ? `<polygon points="${HEX_OUTER}" fill="none" stroke="${c("echo-violet")}" stroke-width="4"/>` : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-52 -52 104 104">${ring}` +
    `<polygon points="${HEX}" fill="${c("brand-amber")}" stroke="${c("brand-amber")}" stroke-width="3"/>` +
    `<path d="M-14 0 L-4 10 L16 -10" fill="none" stroke="${c("text-on-amber")}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  );
}
