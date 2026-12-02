"use client";
import Link from "next/link";
import { districts } from "@underhood/content";
import { cx } from "../ui/cx";

// Isometric tile geometry (2:1). Districts sit on a 3 x 2 grid.
const W = 150;
const H = 75;
const D = 22;
const GAP = 34;
const pos = (col: number, row: number) => ({ x: 380 + (col - row) * (W / 2 + GAP), y: 90 + (col + row) * (H / 2 + GAP / 2) });
const GRID: Record<string, [number, number]> = { core: [0, 0], loop: [1, 0], harbor: [2, 0], vault: [0, 1], gate: [1, 1], grid: [2, 1] };

function Block({ x, y, lit, seed }: { x: number; y: number; lit: boolean; seed: number }) {
  // A handful of low-poly towers per tile, deterministic per district.
  const towers = [0, 1, 2, 3].map((i) => {
    const r = ((seed * 9301 + i * 49297) % 233280) / 233280;
    return { dx: -40 + i * 26 + r * 6, dy: -6 + ((i % 2) * 12 - 6), h: 18 + r * 34, w: 16 };
  });
  return (
    <g transform={`translate(${x} ${y})`}>
      <polygon points={`0,${-H / 2} ${W / 2},0 0,${H / 2} ${-W / 2},0`} className={lit ? "fill-bg-raised stroke-brand-amber/60" : "fill-bg-surface stroke-border-default"} strokeWidth={1} />
      <polygon points={`${-W / 2},0 0,${H / 2} 0,${H / 2 + D} ${-W / 2},${D}`} className="fill-bg-base" />
      <polygon points={`${W / 2},0 0,${H / 2} 0,${H / 2 + D} ${W / 2},${D}`} className="fill-bg-surface" />
      {towers.map((t, i) => (
        <g key={i} transform={`translate(${t.dx} ${t.dy})`}>
          <polygon points={`0,0 ${t.w / 2},${t.w / 4} ${t.w / 2},${t.w / 4 - t.h} 0,${-t.h}`} className={lit ? "fill-bg-surface" : "fill-bg-base"} />
          <polygon points={`0,0 ${-t.w / 2},${t.w / 4} ${-t.w / 2},${t.w / 4 - t.h} 0,${-t.h}`} className={lit ? "fill-bg-raised" : "fill-bg-surface"} />
          <polygon points={`0,${-t.h} ${t.w / 2},${t.w / 4 - t.h} 0,${t.w / 2 - t.h} ${-t.w / 2},${t.w / 4 - t.h}`} className={lit ? "fill-text-subtle" : "fill-border-default"} />
          {lit && <rect x={2} y={-t.h + 8} width={3} height={3} className={cx(i % 2 ? "fill-brand-amber" : "fill-data-cyan", "motion-safe:animate-[uh-dot_3s_ease-in-out_infinite]")} style={{ animationDelay: `${i * 0.7}s` }} />}
          {lit && t.h > 30 && <rect x={-5} y={-t.h + 18} width={3} height={3} className="fill-brand-amber" />}
        </g>
      ))}
    </g>
  );
}

/**
 * The city hub's map: six districts, The Loop lit, the rest in fog. A flat isometric drawing
 * (fast, accessible, no WebGL); every district is a real link or a labelled "coming soon".
 */
export function CityMap() {
  const list = [...districts].sort((a, b) => GRID[a.id]![1] - GRID[b.id]![1] || GRID[a.id]![0] - GRID[b.id]![0]);
  return (
    <div className="relative">
      <svg viewBox="0 0 760 400" className="w-full" role="img" aria-label="Map of the city. The Loop is open; the other five districts are coming soon.">
        {list.map((d, i) => {
          const [c, r] = GRID[d.id]!;
          const p = pos(c, r);
          return (
            <g key={d.id}>
              {d.isOpen && <ellipse cx={p.x} cy={p.y + 8} rx={W / 1.5} ry={H / 1.1} className="fill-brand-amber opacity-[0.07]" />}
              <Block x={p.x} y={p.y} lit={d.isOpen} seed={i + 3} />
            </g>
          );
        })}
        {/* Fog over closed districts */}
        {list
          .filter((d) => !d.isOpen)
          .map((d) => {
            const p = pos(...GRID[d.id]!);
            return <ellipse key={d.id} cx={p.x} cy={p.y - 10} rx={W / 1.9} ry={H / 1.2} className="fill-bg-base opacity-40" />;
          })}
      </svg>
      {list.map((d) => {
        const p = pos(...GRID[d.id]!);
        const style = { left: `${(p.x / 760) * 100}%`, top: `${((p.y + H / 2 + D + 6) / 400) * 100}%` };
        return d.isOpen ? (
          <Link
            key={d.id}
            href={`/city/${d.id}`}
            style={style}
            className="absolute -translate-x-1/2 rounded-full border border-brand-amber bg-bg-base px-3 py-1 text-small font-semibold text-brand-amber motion-safe:animate-[uh-light-pulse_2s_ease-in-out_infinite] hover:bg-brand-amber hover:text-text-on-amber"
          >
            {d.name}
          </Link>
        ) : (
          <span key={d.id} style={style} className="absolute -translate-x-1/2 text-center text-small whitespace-nowrap text-text-subtle">
            {d.name}
            <span className="block font-mono text-[11px] tracking-[0.08em] uppercase">coming soon</span>
          </span>
        );
      })}
    </div>
  );
}
