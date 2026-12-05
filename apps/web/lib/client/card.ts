"use client";
/**
 * "Download card": a personal 1200x630 PNG drawn in the browser with canvas, so the server never
 * renders per-user images (Workers Free: 10 ms CPU). Same layout as the static OG images
 * (scripts/og-images.mts), plus the holder's handle and date.
 */
import { tokens } from "@underhood/ui/tokens";
import { badgeSvg, licenseSvg, tokenColor, type FrameKind } from "../badge-art";
import { avatarSpec } from "../avatar";
import type { BadgeGlyph } from "@underhood/content/schema";

export interface CardSpec {
  art: { type: "badge"; kind: FrameKind; glyph: BadgeGlyph } | { type: "license"; state: "earned" | "delegated" } | { type: "certificate" };
  /** Mono label above the title, e.g. "DISTINCTION" or "LICENSE". */
  label: string;
  /** Token color name for the label, e.g. "data-cyan". */
  labelColor: string;
  title: string;
  body: string;
  handle: string;
  /** The holder's generated avatar, drawn beside the handle. */
  avatarSeed?: string;
  /** GitHub photo; drawn in place of the generated avatar when it loads (CORS-enabled host). */
  avatarImage?: string | null;
  date: string;
  url: string;
  filename: string;
}

const colors = tokens.color as unknown as Record<string, Record<string, string>>;
const c = (n: string) => tokenColor(colors, n);

/** A cross-origin photo for the canvas; GitHub's avatar host sends CORS headers, so it doesn't taint it. */
function photo(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = `${url}${url.includes("?") ? "&" : "?"}s=120`;
  });
}

function svgImage(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

/** The generated avatar (components/ui/Avatar.tsx) as a standalone SVG with token colors resolved. */
function avatarSvg(seed: string, size: number): string {
  const a = avatarSpec(seed);
  const cells = a.cells
    .map((v, i) => {
      if (!v) return "";
      const x = (i % 5) * 8.4;
      const y = Math.floor(i / 5) * 8.4;
      const fill = c(v === 1 ? a.main : a.accent);
      if (a.shape === "round") return `<circle cx="${x + 4}" cy="${y + 4}" r="3.8" fill="${fill}"/>`;
      if (a.shape === "diamond") return `<rect x="${x + 1.2}" y="${y + 1.2}" width="5.6" height="5.6" rx="1" fill="${fill}" transform="rotate(45 ${x + 4} ${y + 4})"/>`;
      return `<rect x="${x + 0.4}" y="${y + 0.4}" width="7.6" height="7.6" rx="1.6" fill="${fill}"/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 60 60"><circle cx="30" cy="30" r="29.5" fill="${c("bg-raised")}" stroke="${c("border-strong")}"/><g transform="translate(9 9)">${cells}</g></svg>`;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1]!.replace(/\s+\S*$/, "")}…`;
    return kept;
  }
  return lines;
}

const fontStack = (key: "display" | "body" | "mono") => (tokens.font[key] as readonly string[]).map((f) => (/\s/.test(f) ? `"${f}"` : f)).join(", ");

export async function drawCard(spec: CardSpec): Promise<Blob> {
  const W = 1200;
  const H = 630;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  await document.fonts?.ready;

  ctx.fillStyle = c("bg-base");
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = c("border-default");
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, W - 48, H - 48);

  const art =
    spec.art.type === "badge"
      ? badgeSvg(spec.art.kind, spec.art.glyph, colors, 320)
      : spec.art.type === "license"
        ? licenseSvg(spec.art.state, colors, 320)
        : badgeSvg("commendation", "ribbon", colors, 320);
  ctx.drawImage(await svgImage(art), 90, 155, 320, 320);

  const x = 470;
  const maxW = W - x - 90;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = c(spec.labelColor);
  ctx.font = `500 22px ${fontStack("mono")}`;
  ctx.fillText(spec.label.toUpperCase(), x, 190);

  ctx.fillStyle = c("text-primary");
  ctx.font = `600 60px ${fontStack("display")}`;
  const titleLines = wrap(ctx, spec.title, maxW, 2);
  titleLines.forEach((l, i) => ctx.fillText(l, x, 262 + i * 66));

  ctx.fillStyle = c("text-secondary");
  ctx.font = `400 26px ${fontStack("body")}`;
  const top = 262 + titleLines.length * 66 + 8;
  wrap(ctx, spec.body, maxW, 3).forEach((l, i) => ctx.fillText(l, x, top + i * 36));

  // Holder: avatar (when given), handle and date.
  const tx = spec.avatarSeed ? x + 76 : x;
  if (spec.avatarSeed) {
    const pic = spec.avatarImage ? await photo(spec.avatarImage).catch(() => null) : null;
    if (pic) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x + 30, H - 116, 30, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(pic, x, H - 146, 60, 60);
      ctx.restore();
    } else ctx.drawImage(await svgImage(avatarSvg(spec.avatarSeed, 60)), x, H - 146, 60, 60);
  }
  ctx.fillStyle = c("text-primary");
  ctx.font = `500 24px ${fontStack("mono")}`;
  ctx.fillText(`@${spec.handle}`, tx, H - 118);
  ctx.fillStyle = c("text-subtle");
  ctx.font = `400 20px ${fontStack("mono")}`;
  ctx.fillText(spec.date, tx, H - 86);

  ctx.fillStyle = c("brand-amber");
  ctx.font = `600 30px ${fontStack("display")}`;
  ctx.fillText("underhood", 90, H - 86);
  ctx.fillStyle = c("text-subtle");
  ctx.font = `400 16px ${fontStack("mono")}`;
  const url = spec.url.replace(/^https?:\/\//, "").replace(/\?.*$/, "");
  ctx.fillText(url, 90, H - 56);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/png"));
}

export async function downloadCard(spec: CardSpec) {
  const blob = await drawCard(spec);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = spec.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
