import type { MissionType } from "../game/missionTypes";
import type { NodeState } from "../game/MissionNode";
import { cx } from "../ui/cx";
import { Box, Cylinder, faceQuad, iso, pts, type Faces } from "./iso";

/** How tall each silhouette stands (px above the ground), for pins and hit areas. */
export const BUILDING_TOP: Record<MissionType, number> = { manual: 46, assisted: 104, hunt: 84, outage: 70 };

const FACES: Record<"dark" | "lit", Faces> = {
  dark: { top: "fill-bg-raised", left: "fill-bg-surface", right: "fill-bg-base" },
  lit: { top: "fill-border-default", left: "fill-bg-raised", right: "fill-bg-surface" },
};

/** Which windows burn, by state: dark, a third, most, all, or red. */
function windowClass(state: NodeState, i: number) {
  const amber = (i * 5) % 7 === 2 ? "fill-data-cyan" : "fill-brand-amber";
  switch (state) {
    case "locked":
      return "fill-bg-base";
    case "available":
      return "fill-bg-base";
    case "in_progress":
      return (i * 7) % 3 === 0 ? "fill-brand-amber" : "fill-bg-base";
    case "passed":
      return (i * 3) % 7 === 4 ? "fill-bg-base" : amber;
    case "mastered":
      return amber;
    case "incident":
      return cx("fill-status-incident", i % 3 === 0 && "motion-safe:animate-[uh-dot_1.2s_ease-in-out_infinite]");
  }
}

function doorClass(state: NodeState) {
  if (state === "locked") return "fill-bg-base";
  if (state === "incident") return "fill-status-incident motion-safe:animate-[uh-dot_1.2s_ease-in-out_infinite]";
  if (state === "available") return "fill-brand-amber motion-safe:animate-[uh-dot_2s_ease-in-out_infinite]";
  return "fill-brand-amber";
}

type Win = { side: "left" | "right"; u0: number; u1: number; z0: number; z1: number };
function Windows({ box, list, state }: { box: { cx?: number; cy?: number; a: number; b: number }; list: Win[]; state: NodeState }) {
  return (
    <g>
      {list.map((w, i) => (
        <polygon key={i} points={faceQuad(w.side, box, w.u0, w.u1, w.z0, w.z1)} className={windowClass(state, i)} style={state === "incident" ? { animationDelay: `${(i % 4) * 0.3}s` } : undefined} />
      ))}
    </g>
  );
}
const grid = (side: "left" | "right", cols: number[], rows: number[], w: number, h: number): Win[] =>
  rows.flatMap((z) => cols.map((u) => ({ side, u0: u, u1: u + w, z0: z, z1: z + h })));

/** Small workshop: a low hall with a gable roof and a chimney. */
function Workshop({ state, faces }: { state: NodeState; faces: Faces }) {
  const box = { a: 0.95, b: 0.7 };
  const h = 24;
  const r = 16;
  const x0 = -box.a / 2;
  const y0 = -box.b / 2;
  const yMid = 0;
  const roofBack = pts([iso(x0, y0, h), iso(x0 + box.a, y0, h), iso(x0 + box.a, yMid, h + r), iso(x0, yMid, h + r)]);
  const roofFront = pts([iso(x0, y0 + box.b, h), iso(x0 + box.a, y0 + box.b, h), iso(x0 + box.a, yMid, h + r), iso(x0, yMid, h + r)]);
  const gable = pts([iso(x0 + box.a, y0, h), iso(x0 + box.a, y0 + box.b, h), iso(x0 + box.a, yMid, h + r)]);
  return (
    <g>
      <Box cx={0.22} cy={-0.12} a={0.12} b={0.12} h={h + r + 8} faces={faces} />
      <Box {...box} h={h} faces={faces} />
      <polygon points={roofBack} className={faces.right} />
      <polygon points={gable} className={faces.right} />
      <polygon points={roofFront} className={cx(faces.top, "stroke-bg-base")} strokeWidth={0.75} />
      <Windows box={box} state={state} list={[...grid("left", [0.08, 0.7], [8], 0.18, 9), ...grid("right", [0.3], [8], 0.4, 9)]} />
      <polygon points={faceQuad("left", box, 0.38, 0.58, 0, 15)} className={doorClass(state)} />
    </g>
  );
}

/** Office tower: tall and narrow, a grid of windows, a setback and an aerial. */
function Tower({ state, faces }: { state: NodeState; faces: Faces }) {
  const box = { a: 0.62, b: 0.62 };
  const h = 86;
  const top = iso(0, 0, h + 12);
  return (
    <g>
      <Box {...box} h={h} faces={faces} />
      <Box a={0.38} b={0.38} z0={h} h={12} faces={faces} />
      <line x1={top.x} y1={top.y} x2={top.x} y2={top.y - 10} className="stroke-border-strong" strokeWidth={1.5} />
      <circle cx={top.x} cy={top.y - 10} r={1.8} className={state === "locked" ? "fill-border-default" : state === "incident" ? "fill-status-incident" : "fill-status-incident motion-safe:animate-[uh-dot_2.4s_ease-in-out_infinite]"} />
      <Windows box={box} state={state} list={[...grid("left", [0.1, 0.4, 0.7], [22, 34, 46, 58, 70], 0.2, 7), ...grid("right", [0.1, 0.4, 0.7], [22, 34, 46, 58, 70], 0.2, 7)]} />
      <polygon points={faceQuad("left", box, 0.36, 0.64, 0, 15)} className={doorClass(state)} />
    </g>
  );
}

/** Lab: a wide block with a strip of lab windows, a roof hut and a dish on a mast. */
function Lab({ state, faces }: { state: NodeState; faces: Faces }) {
  const box = { a: 0.95, b: 0.75 };
  const h = 36;
  const mastBase = iso(0.1, -0.1, h + 12);
  const mastTop = { x: mastBase.x, y: mastBase.y - 24 };
  const dishOn = state !== "locked";
  return (
    <g>
      <Box {...box} h={h} faces={faces} />
      <Box cx={0.1} cy={-0.1} a={0.32} b={0.3} z0={h} h={12} faces={faces} />
      <line x1={mastBase.x} y1={mastBase.y} x2={mastTop.x} y2={mastTop.y} className="stroke-border-strong" strokeWidth={2} />
      <g transform={`translate(${mastTop.x} ${mastTop.y}) rotate(-28)`}>
        <ellipse rx={15} ry={6} className={cx(faces.top, "stroke-border-strong")} strokeWidth={1} />
        <line x1={0} y1={0} x2={0} y2={-12} className="stroke-border-strong" strokeWidth={1} />
        <circle cy={-12} r={2} className={dishOn ? "fill-data-cyan" : "fill-border-default"} />
      </g>
      {dishOn && state !== "incident" && (
        <g className="motion-safe:animate-[uh-dot_2.4s_ease-in-out_infinite]" aria-hidden>
          <path d={`M${mastTop.x + 10},${mastTop.y - 24} a10,10 0 0 1 8,8`} className="fill-none stroke-data-cyan" strokeWidth={1.2} />
          <path d={`M${mastTop.x + 12},${mastTop.y - 31} a17,17 0 0 1 13,13`} className="fill-none stroke-data-cyan/60" strokeWidth={1.2} />
        </g>
      )}
      <Windows box={box} state={state} list={[...grid("left", [0.06, 0.24, 0.66, 0.84], [20], 0.12, 7), ...grid("right", [0.12, 0.42, 0.72], [20], 0.18, 7)]} />
      <polygon points={faceQuad("left", box, 0.4, 0.58, 0, 15)} className={doorClass(state)} />
    </g>
  );
}

/** Power station: a turbine hall with two stacks behind it and a bolt over the door. */
function Station({ state, faces }: { state: NodeState; faces: Faces }) {
  const box = { a: 1.0, b: 0.72 };
  const h = 28;
  const bolt = iso(-0.02, 0.36, 22);
  const on = state === "passed" || state === "mastered" || state === "in_progress";
  return (
    <g>
      <Cylinder cx={-0.28} cy={-0.3} r={0.12} h={64} body={faces.right} cap={faces.top} />
      <Cylinder cx={0.12} cy={-0.42} r={0.12} h={54} body={faces.right} cap={faces.top} />
      {on && (
        <g className="motion-safe:animate-[uh-dot_3s_ease-in-out_infinite]" aria-hidden>
          <ellipse cx={iso(-0.28, -0.3, 74).x} cy={iso(-0.28, -0.3, 74).y} rx={9} ry={5} className="fill-text-subtle/30" />
          <ellipse cx={iso(0.12, -0.42, 64).x} cy={iso(0.12, -0.42, 64).y} rx={8} ry={4} className="fill-text-subtle/25" />
        </g>
      )}
      <Box {...box} h={h} faces={faces} />
      <Windows box={box} state={state} list={[...grid("left", [0.06, 0.2, 0.7, 0.84], [5], 0.09, 16), ...grid("right", [0.15, 0.45, 0.75], [9], 0.14, 10)]} />
      <polygon points={faceQuad("left", box, 0.36, 0.6, 0, 14)} className={doorClass(state)} />
      <path
        d={`M${bolt.x + 2},${bolt.y - 4} l-5,6 h4 l-2,5 l6,-7 h-4 z`}
        className={state === "locked" ? "fill-border-default" : state === "incident" ? "fill-status-incident" : on ? "fill-brand-amber" : "fill-text-muted"}
      />
    </g>
  );
}

/** One mission as a building: its silhouette says the type, its lights say the state. */
export function MissionBuilding({ type, state }: { type: MissionType; state: NodeState }) {
  const faces = state === "locked" ? FACES.dark : FACES.lit;
  const props = { state, faces };
  return (
    <g className={cx(state === "incident" && "[&_polygon]:stroke-status-incident/50", state === "locked" && "[&_polygon]:stroke-border-default/70")}>
      {type === "manual" ? <Workshop {...props} /> : type === "assisted" ? <Tower {...props} /> : type === "hunt" ? <Lab {...props} /> : <Station {...props} />}
    </g>
  );
}
