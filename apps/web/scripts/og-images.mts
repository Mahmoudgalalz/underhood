// Pre-renders one static OG image per badge, per license and per district certificate into
// public/og/ (gitignored), before the Next build. Never per user: the player's name goes in the
// post text and on the page, and "Download card" draws a personal PNG in the browser.
// Offline and deterministic: satori lays out text with the self-hosted @fontsource fonts (no
// system fonts), resvg-js rasterizes. Colors come from the design tokens.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import { tokens } from "@underhood/ui/tokens";
import { districts, licenses } from "@underhood/content";
import { badges, TIER_LABEL } from "@underhood/content/badges";
import { badgeSvg, licenseSvg, TIER_COLOR, tokenColor } from "../lib/badge-art.ts";

const here = import.meta.dirname;
const out = resolve(here, "../public/og");
const require = createRequire(import.meta.url);
const colors = tokens.color as unknown as Record<string, Record<string, string>>;
const c = (n: string) => tokenColor(colors, n);

const font = (pkg: string, file: string) => readFileSync(resolve(dirname(require.resolve(`${pkg}/package.json`)), "files", file));
const fonts = [
  { name: "Space Grotesk", data: font("@fontsource/space-grotesk", "space-grotesk-latin-600-normal.woff"), weight: 600 as const, style: "normal" as const },
  { name: "Inter", data: font("@fontsource/inter", "inter-latin-400-normal.woff"), weight: 400 as const, style: "normal" as const },
  { name: "JetBrains Mono", data: font("@fontsource/jetbrains-mono", "jetbrains-mono-latin-500-normal.woff"), weight: 500 as const, style: "normal" as const },
];

type El = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, children?: unknown, extra: Record<string, unknown> = {}): El => ({ type, props: { style, children, ...extra } });

function card(o: { art: string; label: string; labelColor: string; title: string; body: string }): El {
  const art = `data:image/svg+xml;base64,${Buffer.from(o.art).toString("base64")}`;
  return h(
    "div",
    { width: 1200, height: 630, display: "flex", backgroundColor: c("bg-base"), padding: 24 },
    // Content-box sizes: 1152x582 inside the 24 px margin, minus padding and the 2 px border.
    h("div", { display: "flex", width: 1016, height: 472, border: `2px solid ${c("border-default")}`, padding: "60px 66px 46px", flexDirection: "column" }, [
      h("div", { display: "flex", flex: 1, alignItems: "center", gap: 60 }, [
        h("img", { width: 320, height: 320 }, undefined, { src: art, width: 320, height: 320 }),
        h("div", { display: "flex", flexDirection: "column", flex: 1, gap: 14 }, [
          h("div", { fontFamily: "JetBrains Mono", fontSize: 22, letterSpacing: 2, color: c(o.labelColor), textTransform: "uppercase" }, o.label),
          h("div", { fontFamily: "Space Grotesk", fontSize: 64, lineHeight: 1.05, color: c("text-primary") }, o.title),
          h("div", { fontFamily: "Inter", fontSize: 28, lineHeight: 1.35, color: c("text-secondary") }, o.body),
        ]),
      ]),
      h("div", { display: "flex", justifyContent: "space-between", alignItems: "flex-end" }, [
        h("div", { fontFamily: "Space Grotesk", fontSize: 32, color: c("brand-amber") }, "underhood"),
        h("div", { fontFamily: "JetBrains Mono", fontSize: 20, color: c("text-subtle") }, "Know what's under the hood."),
      ]),
    ]),
  );
}

async function render(name: string, el: El) {
  const svg = await satori(el as never, { width: 1200, height: 630, fonts });
  const png = new Resvg(svg, { fitTo: { mode: "width", value: 1200 }, font: { loadSystemFonts: false } }).render().asPng();
  writeFileSync(resolve(out, `${name}.png`), png);
}

// Skip when every image is newer than its inputs (content, tokens, this script, the art).
const inputs = [
  resolve(here, "../../../packages/content/generated/badges.ts"),
  resolve(here, "../../../packages/content/generated/public.ts"),
  resolve(here, "../../../packages/ui/generated/tokens.ts"),
  resolve(here, "../lib/badge-art.ts"),
  import.meta.filename,
];
const names = [...badges.map((b) => `badge-${b.id}`), ...licenses.map((l) => `license-${l.id}`), ...districts.map((d) => `certificate-${d.id}`)];
const newest = Math.max(...inputs.filter(existsSync).map((f) => statSync(f).mtimeMs));
if (!process.argv.includes("--force") && names.every((n) => existsSync(resolve(out, `${n}.png`)) && statSync(resolve(out, `${n}.png`)).mtimeMs >= newest)) {
  console.log(`og: ${names.length} images up to date`);
  process.exit(0);
}

mkdirSync(out, { recursive: true });
for (const b of badges)
  await render(`badge-${b.id}`, card({ art: badgeSvg(b.tier, b.glyph, colors, 320), label: `${TIER_LABEL[b.tier]} badge`, labelColor: TIER_COLOR[b.tier], title: b.name, body: b.description }));
for (const l of licenses) {
  const d = districts.find((x) => x.id === l.district);
  await render(`license-${l.id}`, card({ art: licenseSvg("earned", colors, 320), label: `License${d ? ` · ${d.name}` : ""}`, labelColor: "brand-amber", title: l.name, body: "Proved by hand with the AI locked, before delegating it." }));
}
for (const d of districts)
  await render(
    `certificate-${d.id}`,
    card({ art: badgeSvg("commendation", "ribbon", colors, 320), label: "Certificate from Underhood", labelColor: "brand-amber", title: `Underhood Certified: ${d.name}`, body: "30-minute exam, AI offline, scored on the server. Pass mark 80%." }),
  );
console.log(`og: rendered ${names.length} images to public/og/`);
