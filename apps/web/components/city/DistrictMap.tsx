"use client";
import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { Check, Lock, Star } from "lucide-react";
import type { PublicMission } from "@underhood/content";
import { MISSION_TYPES } from "../game/missionTypes";
import { nodeLabel, type NodeState } from "../game/MissionNode";
import { cx } from "../ui/cx";
import { BUILDING_TOP, MissionBuilding } from "./MissionBuilding";
import { iso, pts, type Pt } from "./iso";

// Plots: three rows of four, walked as a serpentine. The street enters at the front-left corner,
// so the first (lit) missions sit nearest the viewer and the locked ones fade into the back.
const COLS = [0, 1.75, 3.5, 5.25];
const ROWS = [4.8, 2.4, 0];
const ROAD = 0.85; // the street runs this far in front of each row
const TURN = { right: 6.35, left: -1.0 };
const plot = (i: number) => {
  const row = Math.floor(i / 4);
  const col = row % 2 ? 3 - (i % 4) : i % 4;
  return { gx: COLS[col]!, gy: ROWS[row]! };
};
// The view box, fitted to the ground slab and the tallest roofs.
const VB = { x: -540, y: -170, w: 1040, h: 620 };
const SLAB = { x0: -1.7, x1: 6.9, y0: -0.8, y1: 6.5, depth: 14 };

type RoadPt = Pt & { mission?: number };
/** The street, from the city gate through every mission in order, with corners between rows. */
function road(count: number): RoadPt[] {
  const out: RoadPt[] = [{ ...iso(-1.45, ROWS[0]! + ROAD) }];
  if (count === 0) return [...out, iso(TURN.right + 0.3, ROWS[0]! + ROAD)];
  for (let i = 0; i < count; i++) {
    const { gx, gy } = plot(i);
    if (i > 0 && i % 4 === 0) {
      const prevRow = ROWS[i / 4 - 1]! + ROAD;
      const turnX = (i / 4) % 2 ? TURN.right : TURN.left;
      out.push(iso(turnX, prevRow), iso(turnX, gy + ROAD));
    }
    out.push({ ...iso(gx, gy + ROAD), mission: i });
  }
  const last = Math.floor((count - 1) / 4);
  out.push(iso(last % 2 ? TURN.left - 0.3 : TURN.right + 0.3, ROWS[last]! + ROAD));
  return out;
}

const pct = (p: Pt) => ({ left: `${((p.x - VB.x) / VB.w) * 100}%`, top: `${((p.y - VB.y) / VB.h) * 100}%` });

export type DistrictMapHandle = { focus: (id: string) => void };
type Props = {
  missions: readonly PublicMission[];
  states: NodeState[];
  scores: (number | null)[];
  selected: string | null;
  onSelect: (id: string) => void;
  label: string;
};

/**
 * The district as a street of buildings, one per mission, in play order. Each building's
 * silhouette shows its type and its lights show its state; the street is lit up to the player's
 * progress. The drawing is decorative; a transparent button over each building carries the name,
 * hover, focus and click, in mission order.
 */
export const DistrictMap = forwardRef<DistrictMapHandle, Props>(function DistrictMap({ missions, states, scores, selected, onSelect, label }, ref) {
  const [hover, setHover] = useState<number | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  useImperativeHandle(ref, () => ({ focus: (id) => buttons.current[missions.findIndex((m) => m.id === id)]?.focus() }), [missions]);

  const path = road(missions.length);
  // Lit up to the furthest building the player can enter; all the way once the last one is cleared.
  const reach = states.reduce((k, s, i) => (s !== "locked" ? i : k), -1);
  const allDone = states.every((s) => s === "passed" || s === "mastered");
  const litTo = allDone ? path.length - 1 : path.findIndex((p) => p.mission === reach);
  const litPath = litTo >= 0 ? path.slice(0, litTo + 1) : [];
  const slab = [iso(SLAB.x0, SLAB.y0), iso(SLAB.x1, SLAB.y0), iso(SLAB.x1, SLAB.y1), iso(SLAB.x0, SLAB.y1)];
  // Painter's order: back to front.
  const drawOrder = missions.map((_, i) => i).sort((a, b) => plot(a).gx + plot(a).gy - (plot(b).gx + plot(b).gy));
  const tip = focus ?? hover;
  const lampAt = (i: number) => {
    const { gx, gy } = plot(i);
    return iso(gx - 0.55, gy + ROAD + 0.42);
  };

  return (
    <div className="relative select-none" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`} className="block w-full" aria-hidden>
        <defs>
          <radialGradient id="dm-glow-amber">
            <stop offset="0" style={{ stopColor: "var(--uh-color-brand-amber)", stopOpacity: 0.35 }} />
            <stop offset="1" style={{ stopColor: "var(--uh-color-brand-amber)", stopOpacity: 0 }} />
          </radialGradient>
          <radialGradient id="dm-glow-red">
            <stop offset="0" style={{ stopColor: "var(--uh-color-status-incident)", stopOpacity: 0.45 }} />
            <stop offset="1" style={{ stopColor: "var(--uh-color-status-incident)", stopOpacity: 0 }} />
          </radialGradient>
          <radialGradient id="dm-fog">
            <stop offset="0.3" style={{ stopColor: "var(--uh-color-bg-base)", stopOpacity: 0.4 }} />
            <stop offset="1" style={{ stopColor: "var(--uh-color-bg-base)", stopOpacity: 0 }} />
          </radialGradient>
        </defs>

        {/* Ground */}
        <polygon points={pts([slab[3]!, slab[2]!, { x: slab[2]!.x, y: slab[2]!.y + SLAB.depth }, { x: slab[3]!.x, y: slab[3]!.y + SLAB.depth }])} className="fill-bg-base stroke-border-default" strokeWidth={1} />
        <polygon points={pts([slab[2]!, slab[1]!, { x: slab[1]!.x, y: slab[1]!.y + SLAB.depth }, { x: slab[2]!.x, y: slab[2]!.y + SLAB.depth }])} className="fill-bg-base stroke-border-default" strokeWidth={1} />
        <polygon points={pts(slab)} className="fill-bg-surface stroke-border-default" strokeWidth={1} />
        <g className="stroke-border-default/40" strokeWidth={0.75}>
          {Array.from({ length: 8 }, (_, k) => SLAB.x0 + 0.5 + k).map((gx) => (
            <line key={`x${gx}`} x1={iso(gx, SLAB.y0).x} y1={iso(gx, SLAB.y0).y} x2={iso(gx, SLAB.y1).x} y2={iso(gx, SLAB.y1).y} />
          ))}
          {Array.from({ length: 7 }, (_, k) => SLAB.y0 + 0.5 + k).map((gy) => (
            <line key={`y${gy}`} x1={iso(SLAB.x0, gy).x} y1={iso(SLAB.x0, gy).y} x2={iso(SLAB.x1, gy).x} y2={iso(SLAB.x1, gy).y} />
          ))}
        </g>

        {/* Street: kerb, asphalt, centre line; then the lit stretch over it. */}
        <polyline points={pts(path)} className="fill-none stroke-border-default" strokeWidth={26} strokeLinejoin="round" strokeLinecap="round" />
        <polyline points={pts(path)} className="fill-none stroke-bg-base" strokeWidth={22} strokeLinejoin="round" strokeLinecap="round" />
        <polyline points={pts(path)} className="fill-none stroke-border-default" strokeWidth={1.5} strokeDasharray="8 10" />
        {litPath.length > 1 && (
          <>
            <polyline points={pts(litPath)} className="fill-none stroke-brand-amber/15" strokeWidth={22} strokeLinejoin="round" strokeLinecap="round" />
            <polyline points={pts(litPath)} className="fill-none stroke-brand-amber" strokeWidth={2} strokeDasharray="8 10" strokeLinecap="round" />
          </>
        )}
        <text x={path[0]!.x + 34} y={path[0]!.y + 44} className="fill-text-subtle font-mono text-[11px] tracking-[0.08em] uppercase" transform={`rotate(26.6 ${path[0]!.x + 34} ${path[0]!.y + 44})`}>
          from the city
        </text>

        {/* Buildings, back to front */}
        {drawOrder.map((i) => {
          const m = missions[i]!;
          const s = states[i]!;
          const { gx, gy } = plot(i);
          const at = iso(gx, gy);
          const lamp = lampAt(i);
          const lampOn = i <= reach;
          const lifted = hover === i || focus === i || selected === m.id;
          const top = BUILDING_TOP[m.type];
          return (
            <g key={m.id}>
              {/* street lamp */}
              <line x1={lamp.x} y1={lamp.y} x2={lamp.x} y2={lamp.y - 22} className="stroke-border-strong" strokeWidth={1.5} />
              {lampOn && <circle cx={lamp.x} cy={lamp.y} r={14} fill="url(#dm-glow-amber)" />}
              <circle cx={lamp.x} cy={lamp.y - 23} r={2.6} className={lampOn ? "fill-brand-amber" : "fill-border-default"} />

              <g transform={`translate(${at.x} ${at.y})`}>
                {s !== "locked" && (
                  <ellipse
                    rx={78}
                    ry={40}
                    fill={s === "incident" ? "url(#dm-glow-red)" : "url(#dm-glow-amber)"}
                    className={cx(s === "available" || s === "incident" ? "motion-safe:animate-[uh-dot_2s_ease-in-out_infinite]" : s === "in_progress" ? "opacity-60" : s === "passed" ? "opacity-70" : "")}
                  />
                )}
                {(lifted || selected === m.id) && (
                  <ellipse rx={58} ry={29} className={cx("fill-none", selected === m.id ? "stroke-brand-amber" : "stroke-border-strong")} strokeWidth={1.5} strokeDasharray={selected === m.id ? undefined : "4 4"} />
                )}
                <g
                  className="transition-transform duration-[var(--uh-duration-fast)] ease-[var(--ease-ui)]"
                  style={{ transform: lifted ? "translateY(-8px)" : undefined, opacity: s === "locked" && !lifted ? 0.8 : 1 }}
                >
                  <MissionBuilding type={m.type} state={s} />
                </g>
                {s === "locked" && <ellipse cy={-top / 2} rx={70} ry={top / 2 + 18} fill="url(#dm-fog)" className={cx("transition-opacity", lifted && "opacity-40")} pointerEvents="none" />}
              </g>
            </g>
          );
        })}

        {/* Pins: mission number and a state mark, above each roof (kept on top of every building). */}
        {missions.map((m, i) => {
          const { gx, gy } = plot(i);
          const at = iso(gx, gy, BUILDING_TOP[m.type] + 24 + (hover === i || focus === i || selected === m.id ? 8 : 0));
          return <Pin key={m.id} at={at} n={m.sortOrder} state={states[i]!} active={selected === m.id} />;
        })}
      </svg>

      {/* Interactive layer, in mission order. */}
      <ol aria-label={label} className="absolute inset-0">
        {missions.map((m, i) => {
          const { gx, gy } = plot(i);
          const s = states[i]!;
          const top = BUILDING_TOP[m.type];
          const a = iso(gx - 0.62, gy + 0.55, 0);
          const b = iso(gx + 0.55, gy - 0.62, top + 30);
          const box = { left: `${((a.x - VB.x) / VB.w) * 100}%`, top: `${((b.y - VB.y) / VB.h) * 100}%`, width: `${((b.x - a.x) / VB.w) * 100}%`, height: `${((iso(gx + 0.5, gy + 0.5).y - b.y) / VB.h) * 100}%` };
          const t = MISSION_TYPES[m.type];
          const score = scores[i];
          return (
            <li key={m.id}>
              <button
                ref={(el) => {
                  buttons.current[i] = el;
                }}
                type="button"
                style={box}
                className={cx("absolute cursor-pointer rounded-lg focus-visible:outline-offset-[-2px]", s === "locked" && "cursor-help")}
                aria-label={`Mission ${m.sortOrder}, ${m.title}. ${t.label} mission. ${nodeLabel(s)}${score != null && (s === "passed" || s === "mastered") ? `, best ${score} of 100` : ""}.`}
                aria-pressed={selected === m.id}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setFocus(i)}
                onBlur={() => setFocus(null)}
                onClick={() => onSelect(m.id)}
              />
            </li>
          );
        })}
      </ol>

      {tip != null && missions[tip] && selected !== missions[tip]!.id && <Tooltip m={missions[tip]!} state={states[tip]!} at={iso(plot(tip).gx, plot(tip).gy, BUILDING_TOP[missions[tip]!.type] + 62)} />}
    </div>
  );
});

const PIN: Record<NodeState, string> = {
  locked: "fill-bg-surface stroke-border-default",
  available: "fill-bg-base stroke-brand-amber",
  in_progress: "fill-bg-base stroke-brand-amber",
  passed: "fill-bg-base stroke-status-success",
  mastered: "fill-brand-amber stroke-brand-amber",
  incident: "fill-status-incident stroke-status-incident",
};
const PIN_TEXT: Record<NodeState, string> = {
  locked: "fill-text-muted",
  available: "fill-brand-amber",
  in_progress: "fill-brand-amber",
  passed: "fill-status-success",
  mastered: "fill-text-on-amber",
  incident: "fill-text-on-amber",
};

function Pin({ at, n, state, active }: { at: Pt; n: number; state: NodeState; active: boolean }) {
  const w = 40;
  const icon = { x: at.x + 3, y: at.y - 6, width: 12, height: 12, strokeWidth: 2.5, className: PIN_TEXT[state].replace("fill-", "text-") };
  return (
    <g className="transition-transform duration-[var(--uh-duration-fast)]">
      <line x1={at.x} y1={at.y + 10} x2={at.x} y2={at.y + 18} className="stroke-border-strong" strokeWidth={1} />
      <rect x={at.x - w / 2} y={at.y - 10} width={w} height={20} rx={10} className={cx(PIN[state], state === "available" && "motion-safe:animate-[uh-dot_2s_ease-in-out_infinite]")} strokeWidth={active ? 2 : 1.25} />
      <text x={state === "available" ? at.x : at.x - 7} y={at.y + 4} textAnchor="middle" className={cx("font-mono text-[11px] font-medium", PIN_TEXT[state])}>
        {String(n).padStart(2, "0")}
      </text>
      {state === "locked" && <Lock {...icon} />}
      {state === "passed" && <Check {...icon} />}
      {state === "mastered" && <Star {...icon} fill="currentColor" />}
      {state === "in_progress" && <path d={`M${at.x + 9},${at.y - 5} a5,5 0 0 1 0,10 z`} className="fill-brand-amber" />}
      {state === "in_progress" && <circle cx={at.x + 9} cy={at.y} r={5} className="fill-none stroke-brand-amber" strokeWidth={1.5} />}
      {state === "incident" && <circle cx={at.x + 9} cy={at.y} r={3.5} className="fill-text-on-amber motion-safe:animate-[uh-dot_1.2s_ease-in-out_infinite]" />}
    </g>
  );
}

function Tooltip({ m, state, at }: { m: PublicMission; state: NodeState; at: Pt }) {
  const t = MISSION_TYPES[m.type];
  return (
    <div
      role="tooltip"
      style={pct(at)}
      className="pointer-events-none absolute z-[var(--uh-z-hud)] -translate-x-1/2 -translate-y-full rounded-md border border-border-default bg-bg-raised px-3 py-2 whitespace-nowrap motion-safe:animate-[uh-in_120ms_var(--ease-ui)]"
    >
      <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">
        mission {m.sortOrder} · {t.label}
      </p>
      <p className="font-semibold">{m.title}</p>
      <p className="text-small text-text-secondary">{nodeLabel(state)}</p>
    </div>
  );
}
