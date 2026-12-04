"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { districts } from "@underhood/content";
import { cx } from "../ui/cx";
import { Box, Cylinder, faceQuad, HW, iso, pts, type Faces, type Pt } from "./iso";

type DistrictId = (typeof districts)[number]["id"];
// Districts sit on a 3 x 2 grid of 2 x 2 tiles.
const STEP = 3;
const GRID: Record<DistrictId, [number, number]> = { core: [0, 0], loop: [1, 0], harbor: [2, 0], vault: [0, 1], gate: [1, 1], grid: [2, 1] };
const center = (id: DistrictId) => ({ gx: GRID[id][0] * STEP, gy: GRID[id][1] * STEP });
const VB = { x: -340, y: -152, w: 870, h: 530 };
/** How tall each skyline stands, so its name floats just above it. */
const TOP: Record<DistrictId, number> = { core: 100, loop: 96, harbor: 92, vault: 62, gate: 72, grid: 92 };
const pct = (p: Pt) => ({ left: `${((p.x - VB.x) / VB.w) * 100}%`, top: `${((p.y - VB.y) / VB.h) * 100}%` });

// Closed districts: matte, unlit. The open one: a shade brighter, and it has lights.
const DARK: Faces = { top: "fill-border-default", left: "fill-bg-raised", right: "fill-bg-surface" };
const LIT: Faces = { top: "fill-border-strong/60", left: "fill-border-default", right: "fill-bg-raised" };
/** A block that's been restored: lit amber. */
const CELL_LIT: Faces = { top: "fill-brand-amber", left: "fill-brand-amber/70", right: "fill-brand-amber/45" };
/** `lit`: the share of the district's missions passed (0 to 1). */
type ArtProps = { f: Faces; on: boolean; lit?: number };
const hash = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
};

/** The Core (memory, references, copies): a reactor spire in a field of identical memory cells. */
function Core({ f, on, lit = 0 }: ArtProps) {
  const cells: [number, number, number][] = [
    [-0.65, -0.65, 1], [0, -0.7, 2], [0.65, -0.65, 1],
    [-0.7, 0, 2], [0.7, 0, 1],
    [-0.65, 0.65, 1], [0, 0.7, 1], [0.65, 0.65, 2],
  ];
  const ring = Array.from({ length: 40 }, (_, k) => iso(Math.cos((k / 40) * Math.PI * 2) * 0.45, Math.sin((k / 40) * Math.PI * 2) * 0.45, 30));
  return (
    <g>
      {cells.slice(0, 4).map(([x, y, n], i) => (
        <g key={i}>
          {Array.from({ length: n }, (_, k) => (
            <Box key={k} cx={x} cy={y} a={0.32} b={0.32} z0={k * 13} h={12} faces={on && i < Math.round(lit * cells.length) ? CELL_LIT : f} />
          ))}
        </g>
      ))}
      <Cylinder r={0.24} h={88} body={f.right} cap={f.top} />
      <polygon points={pts(ring)} className={cx("fill-none", on ? "stroke-data-cyan" : "stroke-border-strong/60")} strokeWidth={2} />
      {cells.slice(4).map(([x, y, n], i) => (
        <g key={i}>
          {Array.from({ length: n }, (_, k) => (
            <Box key={k} cx={x} cy={y} a={0.32} b={0.32} z0={k * 13} h={12} faces={on && i + 4 < Math.round(lit * cells.length) ? CELL_LIT : f} />
          ))}
        </g>
      ))}
    </g>
  );
}

/** The Loop (async, the event loop): towers inside a lit ring road with data in flight. */
function Loop({ f, on, lit = 0 }: ArtProps) {
  const ring = Array.from({ length: 48 }, (_, k) => iso(Math.cos((k / 48) * Math.PI * 2) * 0.82, Math.sin((k / 48) * Math.PI * 2) * 0.82));
  const towers: [number, number, number][] = [
    [-0.25, -0.3, 62], [0.25, -0.25, 44], [-0.3, 0.2, 38], [0.2, 0.25, 74],
  ];
  const packets = [0.1, 0.45, 0.8].map((t) => iso(Math.cos(t * Math.PI * 2) * 0.82, Math.sin(t * Math.PI * 2) * 0.82));
  // Windows light up in a scattered but fixed order as missions pass: none at the start, all when
  // the district is restored.
  const windows = towers.flatMap(([, , h], i) => [0.2, 0.55].flatMap((u) => Array.from({ length: Math.floor((h - 10) / 12) }, (_, r) => `${i}-${u}-${r}`)));
  const litSet = new Set([...windows].sort((a, b) => hash(a) - hash(b)).slice(0, Math.round(lit * windows.length)));
  return (
    <g>
      <polygon points={pts(ring)} className="fill-none stroke-bg-base" strokeWidth={12} strokeLinejoin="round" />
      <polygon points={pts(ring)} className={cx("fill-none", on ? "stroke-brand-amber" : "stroke-border-strong")} strokeWidth={1.5} strokeDasharray="6 6" />
      {towers.map(([x, y, h], i) => (
        <g key={i}>
          <Box cx={x} cy={y} a={0.34} b={0.34} h={h} faces={f} />
          {on &&
            [0.2, 0.55].flatMap((u) =>
              Array.from({ length: Math.floor((h - 10) / 12) }, (_, r) => (
                <polygon
                  key={`${u}-${r}`}
                  points={faceQuad(u > 0.5 ? "right" : "left", { cx: x, cy: y, a: 0.34, b: 0.34 }, 0.3, 0.7, 8 + r * 12, 13 + r * 12)}
                  className={!litSet.has(`${i}-${u}-${r}`) ? "fill-bg-base" : (i + r) % 3 === 0 ? "fill-data-cyan" : "fill-brand-amber"}
                />
              )),
            )}
        </g>
      ))}
      {on &&
        lit > 0 &&
        packets.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={3} className="fill-data-cyan motion-safe:animate-[uh-dot_1.6s_ease-in-out_infinite]" style={{ animationDelay: `${i * 0.5}s` }} />
        ))}
    </g>
  );
}

/** The Harbor (HTTP, the wire): water, a pier, stacked containers, a crane and a lighthouse. */
function Harbor({ f, on, lit = 0 }: ArtProps) {
  const water = [iso(0.15, -1), iso(1, -1), iso(1, 1), iso(0.15, 1)];
  const mast = iso(-0.15, -0.45, 0);
  const lamp = iso(0.55, 0.6, 70);
  return (
    <g>
      <polygon points={pts(water)} className={on ? "fill-data-cyan/15" : "fill-bg-base"} />
      {[-0.6, -0.1, 0.4].map((y) => (
        <line key={y} x1={iso(0.35, y).x} y1={iso(0.35, y).y} x2={iso(0.85, y + 0.12).x} y2={iso(0.85, y + 0.12).y} className="stroke-border-strong/50" strokeWidth={1} />
      ))}
      <Box cx={0.45} cy={-0.35} a={0.6} b={0.18} h={4} faces={f} />
      {/* crane */}
      <line x1={mast.x} y1={mast.y} x2={mast.x} y2={mast.y - 78} className="stroke-border-strong" strokeWidth={3} />
      <line x1={mast.x - 18} y1={mast.y - 74} x2={iso(0.6, -0.55, 74).x} y2={iso(0.6, -0.55, 74).y} className="stroke-border-strong" strokeWidth={2.5} />
      <line x1={iso(0.45, -0.55, 74).x} y1={iso(0.45, -0.55, 74).y} x2={iso(0.45, -0.55, 30).x} y2={iso(0.45, -0.55, 30).y} className="stroke-border-strong" strokeWidth={1} />
      {/* containers */}
      {(
        [
          [-0.7, -0.2, 0], [-0.7, -0.2, 1], [-0.7, 0.2, 0], [-0.35, 0.2, 0], [-0.35, 0.2, 1], [-0.35, 0.2, 2], [-0.7, 0.6, 0], [-0.35, 0.6, 0],
        ] as const
      ).map(([x, y, k], i) => (
        <Box key={i} cx={x} cy={y} a={0.3} b={0.34} z0={k * 12} h={12} faces={on && i < Math.round(lit * 8) ? CELL_LIT : f} />
      ))}
      {/* lighthouse */}
      <Cylinder cx={0.55} cy={0.6} r={0.1} h={64} body={f.right} cap={f.top} />
      <circle cx={lamp.x} cy={lamp.y} r={4} className={on && lit > 0 ? cx("fill-brand-amber", lit >= 1 && "motion-safe:animate-[uh-dot_2s_ease-in-out_infinite]") : "fill-border-strong/60"} />
    </g>
  );
}

/** The Vault (data, transactions): a colonnaded bank with a round vault door, and stacked drums. */
function Vault({ f }: ArtProps) {
  const bank = { cx: -0.1, cy: 0.05, a: 1.2, b: 0.95 };
  // A round door on the right face: a circle in the face's plane, projected.
  const door = Array.from({ length: 24 }, (_, k) => iso(bank.cx + 1.05 / 2, bank.cy + Math.cos((k / 24) * Math.PI * 2) * 0.2, 22 + Math.sin((k / 24) * Math.PI * 2) * 11));
  return (
    <g>
      {[0, 1, 2].map((k) => (
        <Cylinder key={k} cx={-0.55} cy={-0.65} r={0.18} z0={k * 15} h={13} body={f.right} cap={f.top} />
      ))}
      {[0, 1].map((k) => (
        <Cylinder key={k} cx={-0.05} cy={-0.75} r={0.18} z0={k * 15} h={13} body={f.right} cap={f.top} />
      ))}
      <Box {...bank} h={8} faces={f} />
      <Box {...bank} a={1.05} b={0.82} z0={8} h={30} faces={f} />
      {[0.08, 0.28, 0.48, 0.68, 0.88].map((u) => (
        <polygon key={u} points={faceQuad("left", { ...bank, a: 1.05, b: 0.82 }, u - 0.03, u + 0.03, 8, 38)} className="fill-border-default" />
      ))}
      <Box {...bank} a={1.15} b={0.92} z0={38} h={6} faces={f} />
      <polygon points={pts(door)} className="fill-bg-base stroke-border-strong" strokeWidth={1.5} />
    </g>
  );
}

/** The Gate (auth, trust boundaries): a wall across the district with a guarded gate and a barrier. */
function Gate({ f }: ArtProps) {
  const arm0 = iso(0.25, 0.45, 10);
  const arm1 = iso(0.25, 0.95, 10);
  return (
    <g>
      <Box cx={-0.65} cy={0} a={0.7} b={0.16} h={24} faces={f} />
      <Box cx={-0.18} cy={0} a={0.3} b={0.34} h={52} faces={f} />
      {[-0.28, -0.08].map((x) => (
        <Box key={x} cx={x} cy={-0.1} a={0.08} b={0.08} z0={52} h={7} faces={f} />
      ))}
      <Box cx={0.32} cy={0} a={0.3} b={0.34} h={52} faces={f} />
      {[0.22, 0.42].map((x) => (
        <Box key={x} cx={x} cy={-0.1} a={0.08} b={0.08} z0={52} h={7} faces={f} />
      ))}
      <Box cx={0.78} cy={0} a={0.5} b={0.16} h={24} faces={f} />
      <Box cx={0.3} cy={0.55} a={0.14} b={0.14} h={16} faces={f} />
      <line x1={arm0.x} y1={arm0.y} x2={arm1.x} y2={arm1.y} className="stroke-text-muted" strokeWidth={3} strokeDasharray="5 4" />
      <Box cx={-0.55} cy={0.6} a={0.4} b={0.32} h={18} faces={f} />
    </g>
  );
}

/** The Grid (rendering, the browser): a dense block of pixel towers and a big screen. */
function GridD({ f }: ArtProps) {
  const hs = [18, 30, 22, 40, 26, 48, 34, 20, 44, 28, 36, 24, 30, 22, 52, 18];
  const sx = iso(-0.15, -0.75, 0);
  return (
    <g>
      <line x1={sx.x - 30} y1={sx.y} x2={sx.x - 30} y2={sx.y - 70} className="stroke-border-strong" strokeWidth={2} />
      <line x1={sx.x + 30} y1={sx.y + 15} x2={sx.x + 30} y2={sx.y - 55} className="stroke-border-strong" strokeWidth={2} />
      <polygon points={pts([{ x: sx.x - 40, y: sx.y - 95 }, { x: sx.x + 40, y: sx.y - 75 }, { x: sx.x + 40, y: sx.y - 35 }, { x: sx.x - 40, y: sx.y - 55 }])} className={cx(f.left, "stroke-border-strong/70")} strokeWidth={1.5} />
      {hs.map((h, i) => {
        const x = -0.6 + (i % 4) * 0.4;
        const y = -0.2 + Math.floor(i / 4) * 0.33;
        return <Box key={i} cx={x} cy={y} a={0.26} b={0.22} h={h * 0.8} faces={f} />;
      })}
    </g>
  );
}

const ART: Record<DistrictId, (p: ArtProps) => React.ReactNode> = { core: Core, loop: Loop, harbor: Harbor, vault: Vault, gate: Gate, grid: GridD };
/** Mono tag above each district: what it's about, at a glance. */
export const DISTRICT_TAG: Record<DistrictId, string> = { core: "memory", loop: "async", harbor: "http", vault: "data", gate: "auth", grid: "browser" };

type Props = {
  /** The card for a district (hovered, focused or pinned). */
  card: (id: DistrictId, close: (() => void) | null) => React.ReactNode;
  label: string;
  /** Districts with a fired incident: they glow red, and their name says so. */
  incidents?: readonly DistrictId[];
  /**
   * Per open district: missions passed of total, and whether the player has reached it (the
   * districts before it are done). A district lights up as its missions pass.
   */
  progress?: Partial<Record<DistrictId, { done: number; total: number; reached: boolean }>>;
};

/**
 * The city hub's map: six districts, each with its own skyline. Open districts light up as their
 * missions pass; closed ones sit in fog until hovered or focused. Hover or focus shows a district
 * card; an open district opens on click,
 * a closed district pins its card (with the waitlist) until Escape or a click elsewhere.
 */
export function CityMap({ card, label, incidents = [], progress = {} }: Props) {
  const router = useRouter();
  const [hover, setHover] = useState<DistrictId | null>(null);
  const [pinned, setPinned] = useState<DistrictId | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const labels = useRef<Partial<Record<DistrictId, HTMLElement | null>>>({});
  const cardRef = useRef<HTMLDivElement>(null);
  const highlighted = pinned ?? hover;
  // The card below the map shows the pinned or hovered district, else the open one.
  // ...else the district the player is in (the last one reached).
  const current = [...districts].filter((d) => d.isOpen && progress[d.id]?.reached).sort((a, b) => b.sortOrder - a.sortOrder)[0]?.id;
  const shown = highlighted ?? current ?? districts.find((d) => d.isOpen)?.id ?? "loop";
  const litOf = (id: DistrictId) => {
    const p = progress[id];
    return p && p.total ? p.done / p.total : 0;
  };
  const sorted = [...districts].sort((a, b) => center(a.id).gx + center(a.id).gy - (center(b.id).gx + center(b.id).gy));

  // Hover intent: a short dwell before switching, so sweeping the pointer down to the card
  // doesn't flip it to every district on the way.
  const enter = (id: DistrictId, now = false) => {
    clearTimeout(timer.current);
    if (now) setHover(id);
    else timer.current = setTimeout(() => setHover(id), 90);
  };
  const cancel = () => clearTimeout(timer.current);
  const out = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setHover(null), 250);
  };
  const unpin = (refocus = true) => {
    const was = pinned;
    setPinned(null);
    setHover(null);
    if (refocus && was) labels.current[was]?.focus();
  };
  const pick = (id: DistrictId) => {
    const d = districts.find((x) => x.id === id)!;
    if (d.isOpen) return router.push(`/city/${id}`);
    if (pinned === id) return unpin(false);
    setPinned(id);
    requestAnimationFrame(() => (cardRef.current?.querySelector<HTMLElement>("form input, form button") ?? cardRef.current?.querySelector<HTMLElement>("button, a"))?.focus({ preventScroll: true }));
  };

  useEffect(() => {
    if (!pinned) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("dialog[open]") && unpin();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (cardRef.current?.contains(t) || (e.target as Element).closest?.("[data-district]")) return;
      unpin(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  });

  const active = highlighted;

  return (
    <div onMouseLeave={out}>
      <div className="relative select-none">
        <svg viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`} className="block w-full" aria-hidden>
          <defs>
            <radialGradient id="cm-glow">
              <stop offset="0" style={{ stopColor: "var(--uh-color-brand-amber)", stopOpacity: 0.22 }} />
              <stop offset="1" style={{ stopColor: "var(--uh-color-brand-amber)", stopOpacity: 0 }} />
            </radialGradient>
            <radialGradient id="cm-glow-red">
            <stop offset="0" style={{ stopColor: "var(--uh-color-status-incident)", stopOpacity: 0.3 }} />
            <stop offset="1" style={{ stopColor: "var(--uh-color-status-incident)", stopOpacity: 0 }} />
          </radialGradient>
          <radialGradient id="cm-fog">
              <stop offset="0.2" style={{ stopColor: "var(--uh-color-bg-base)", stopOpacity: 0.45 }} />
              <stop offset="1" style={{ stopColor: "var(--uh-color-bg-base)", stopOpacity: 0 }} />
            </radialGradient>
          </defs>
          {/* Streets between districts */}
          <g className="stroke-border-default" strokeWidth={1} strokeDasharray="3 7">
            {[STEP / 2, STEP * 1.5].map((gx) => (
              <line key={gx} x1={iso(gx, -1.2).x} y1={iso(gx, -1.2).y} x2={iso(gx, STEP + 1.2).x} y2={iso(gx, STEP + 1.2).y} />
            ))}
            <line x1={iso(-1.2, STEP / 2).x} y1={iso(-1.2, STEP / 2).y} x2={iso(STEP * 2 + 1.2, STEP / 2).x} y2={iso(STEP * 2 + 1.2, STEP / 2).y} />
          </g>
          {sorted.map((d) => {
            const c = center(d.id);
            const at = iso(c.gx, c.gy);
            const hot = active === d.id;
            const Art = ART[d.id];
            const slab = [iso(-1, -1), iso(1, -1), iso(1, 1), iso(-1, 1)];
            return (
              <g
                key={d.id}
                data-district={d.id}
                transform={`translate(${at.x} ${at.y})`}
                className="cursor-pointer"
                onMouseEnter={() => enter(d.id)}
                onMouseLeave={cancel}
                onClick={() => pick(d.id)}
              >
                {d.isOpen && (progress[d.id]?.reached ?? true) && (
                  <ellipse
                    rx={HW * 2.4}
                    ry={HW * 1.25}
                    fill={incidents.includes(d.id) ? "url(#cm-glow-red)" : "url(#cm-glow)"}
                    className={incidents.includes(d.id) ? "motion-safe:animate-[uh-dot_1.2s_ease-in-out_infinite]" : "motion-safe:animate-[uh-dot_4s_ease-in-out_infinite]"}
                  />
                )}
                <polygon points={pts([slab[3]!, slab[2]!, { x: slab[2]!.x, y: slab[2]!.y + 10 }, { x: slab[3]!.x, y: slab[3]!.y + 10 }])} className="fill-bg-base" />
                <polygon points={pts([slab[2]!, slab[1]!, { x: slab[1]!.x, y: slab[1]!.y + 10 }, { x: slab[2]!.x, y: slab[2]!.y + 10 }])} className="fill-bg-surface" />
                <polygon
                  points={pts(slab)}
                  className={cx("transition-colors duration-[var(--uh-duration-fast)]", d.isOpen ? "fill-bg-raised stroke-brand-amber/70" : hot ? "fill-bg-raised stroke-border-strong" : "fill-bg-surface stroke-border-default")}
                  strokeWidth={hot ? 1.5 : 1}
                />
                <g
                  className="transition-[opacity,transform] duration-[var(--uh-duration-fast)] ease-[var(--ease-ui)]"
                  style={{ opacity: d.isOpen || hot ? 1 : 0.8, transform: hot ? "translateY(-5px)" : undefined }}
                >
                  <Art f={d.isOpen ? LIT : DARK} on={d.isOpen} lit={litOf(d.id)} />
                </g>
                {!d.isOpen && <ellipse cy={-30} rx={150} ry={80} fill="url(#cm-fog)" className={cx("pointer-events-none transition-opacity duration-[var(--uh-duration-panel)]", hot && "opacity-0")} />}
              </g>
            );
          })}
        </svg>

        {/* Names: the keyboard path through the city, in district order. */}
        <ul aria-label={label}>
          {[...districts]
            .sort((x, y) => x.sortOrder - y.sortOrder)
            .map((d) => {
              const c = center(d.id);
              const p = iso(c.gx, c.gy, TOP[d.id] + 46);
              const hot = active === d.id;
              const common = {
                "data-district": d.id,
                style: pct(p),
                onMouseEnter: () => enter(d.id),
                onMouseLeave: cancel,
                onFocus: () => enter(d.id, true),
              };
              const inner = (
                <>
                  <span className="block font-semibold">{d.name}</span>
                  <span className={cx("block font-mono text-[11px] tracking-[0.08em] uppercase", incidents.includes(d.id) ? "text-status-incident group-hover:text-text-on-amber" : d.isOpen ? "text-brand-amber group-hover:text-text-on-amber" : "text-text-subtle")}>
                    {DISTRICT_TAG[d.id]} ·{" "}
                    {incidents.includes(d.id)
                      ? "incident"
                      : !d.isOpen
                        ? "coming soon"
                        : progress[d.id]
                          ? progress[d.id]!.total > 0 && progress[d.id]!.done === progress[d.id]!.total
                            ? "restored"
                            : `${progress[d.id]!.done}/${progress[d.id]!.total}`
                          : "open"}
                  </span>
                </>
              );
              const cls = cx(
                "absolute -translate-x-1/2 rounded-md border px-3 py-1 text-center text-small whitespace-nowrap transition-colors duration-[var(--uh-duration-fast)]",
                d.isOpen
                  ? cx(
                      "group border-brand-amber bg-bg-base text-brand-amber hover:bg-brand-amber hover:text-text-on-amber",
                      // Only the district the player is working in pulses.
                      !hot && current === d.id && "motion-safe:animate-[uh-light-pulse_2s_ease-in-out_infinite]",
                    )
                  : hot
                    ? "border-border-strong bg-bg-raised text-text-primary"
                    : "border-transparent bg-bg-base/60 text-text-secondary",
              );
              return (
                <li key={d.id}>
                  {d.isOpen ? (
                    <Link
                      href={`/city/${d.id}`}
                      ref={(el) => {
                        labels.current[d.id] = el;
                      }}
                      className={cls}
                      {...common}
                    >
                      {inner}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      ref={(el) => {
                        labels.current[d.id] = el;
                      }}
                      aria-expanded={pinned === d.id}
                      aria-controls="district-card"
                      className={cls}
                      onClick={() => pick(d.id)}
                      {...common}
                    >
                      {inner}
                    </button>
                  )}
                </li>
              );
            })}
        </ul>

      </div>

      <div
        ref={cardRef}
        id="district-card"
        aria-live="polite"
        onMouseEnter={cancel}
        onPointerDown={() => !pinned && !districts.find((d) => d.id === shown)!.isOpen && setPinned(shown)}
      >
        {card(shown, pinned ? () => unpin() : null)}
      </div>
    </div>
  );
}
