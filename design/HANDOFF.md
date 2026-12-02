# Design handoff: status board

The code agent builds only from rows marked `ready` or `changed`. See `agents/HANDOFF_CONTRACT.md`.

> Note (code agent, 2026-12-02): this board was pasted by Mahmoud; the D0 files it lists other than `design/brand/icon*` are not in the repo yet. Code uses `packages/ui/tokens.placeholder.json` (spec tables + the D0 decisions below) until `design/tokens/tokens.json` lands.

| Deliverable | Path | Status | Updated | Notes |
|---|---|---|---|---|
| Design tokens | `design/tokens/tokens.json` | ready | 2026-12-02 | W3C Design Tokens. Color, type, space, radius, elevation, focus, motion, breakpoints, layout, z-index, icon sizes, rank colors, 3D materials, lights, fog, bloom. Two additions to the spec palette, see "Decisions" below. |
| Foundations specimen | `design/mockups/foundations.html`, `foundations.png` | ready | 2026-12-02 | Generated from tokens.json. Contrast ratio printed for every text/background pair. |
| App icon (all sizes) | `design/brand/icon*.svg`, `favicon.ico`, `png/` | ready | 2026-12-02 | Approved before D0; unchanged. |
| Wordmark | `design/brand/wordmark/wordmark{,-mono,-dark}.svg` | ready | 2026-12-02 | Space Grotesk 600, -0.02em, outlined (no font needed). `-mono` uses currentColor; `-dark` is bg.base for light surfaces. |
| Lockups | `design/brand/lockup/*.svg` | ready | 2026-12-02 | `lockup-horizontal` (48 px tall and up), `-small` (under 48 px: nav, top bar), `-light` (light surfaces), `-mono`, `lockup-stacked`, `lockup-stacked-mono`. |
| Brand sheet | `design/brand/brand-sheet.html`, `brand-sheet.png` | ready | 2026-12-02 | Usage: surfaces, mono, minimum sizes, clear space. |
| OG image | `design/og/og-image.png` (1200×630), source `design/og/og.html` | ready | 2026-12-02 | Static. Meta: `og:image`, `twitter:card=summary_large_image`. |
| Icon set | `design/icons/{district,flaw,skill}/*.svg`, `design/icons/icons.json` | ready | 2026-12-02 | 15 icons, 24 grid, stroke 1.5, round caps/joins, currentColor. icons.json maps id → label, description, file. |
| Icon preview sheet | `design/icons/preview.html`, `preview.png` | ready | 2026-12-02 | Includes side-by-side with Lucide at 20 px. |
| Public brand files | `apps/web/public/brand/` | ready | 2026-12-02 | Copies of the icon, lockups, wordmark and OG image for the app to serve. |

## How to use (code agent)

- **Tokens:** `build-tokens.ts` reads `design/tokens/tokens.json`. Values in `{curly.refs}` are aliases; resolve them. Colors with 8 hex digits carry alpha. `type.*` are composite typography tokens; `type.chip` carries `textTransform: uppercase` in `$extensions["dev.underhood"]`. `3d.*` colors are sRGB; convert to linear in three.js.
- **Icons:** import the SVGs as React components (SVGR) and keep `stroke="currentColor"`; set `strokeWidth` to 1.5 on Lucide icons too so both sets match. Default size 20 in UI, 24 on cards. Each icon has a `<title>`; drop it and pass `aria-label` when the icon is the only label, or `aria-hidden` when text sits next to it.
- **Lockup in the top bar / nav:** use `lockup-horizontal-small.svg` at 28 px tall (top bar 56 px, nav 64 px).
- **Fonts:** Space Grotesk, Inter, JetBrains Mono, all SIL OFL. Self-host (no Google Fonts request at runtime). Only the weights in tokens: Space Grotesk 600; Inter 400, 500, 600; JetBrains Mono 400, 500.

## Decisions in D0 (for Mahmoud)

1. **New `text.subtle` (#7F8BA0).** `text.muted` fails AA for text; it's now for disabled controls only. Placeholders, hints and timestamps use `text.subtle`.
2. **New `border.strong` (#66728A).** Inputs, checkboxes and the flag-line target use `border.strong`; cards and panels keep `border.default`.
3. **Lockup proportions follow the approved icon sheet.** Glyph sized to the cap height, top-aligned, 0.6× cap height gap.
4. **Hover and pressed amber** (`brand.amberHover` #FFC56E, `brand.amberPress` #E89E30), plus 8% and 16% tints for each accent.

## Changelog

- 2026-12-02: D0 Foundations delivered (all rows above).
