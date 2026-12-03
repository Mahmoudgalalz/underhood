/**
 * The hero: a side-on night street in The Loop. Lit windows, one building with an incident,
 * cyan data on the road (one packet red) and Echo floating above. Pure SVG with token colours, so
 * it paints with the HTML; motion is CSS and stops under reduced motion. Decorative.
 */
function rand(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const W = 1440;
const H = 860;
const GROUND = 700;
const BUILDINGS: [x: number, w: number, h: number][] = [
  [800, 120, 300],
  [940, 120, 430],
  [1080, 150, 250],
  [1250, 110, 360],
  [1370, 110, 280],
];
const INCIDENT = 2;
const PACKETS: [delay: number, dur: number][] = [
  [0, 6],
  [2.2, 7.5],
  [4.1, 6.8],
  [1.3, 9],
];

export function HeroStreet() {
  const r = rand(7);
  const far: { x: number; w: number; h: number }[] = [];
  for (let x = 760; x < W; x += 34 + r() * 30) far.push({ x, w: 28 + r() * 30, h: 120 + r() * 200 + 60 });
  const windows: { x: number; y: number; lit: boolean; o: number }[] = [];
  BUILDINGS.forEach(([x, w, h], i) => {
    for (let yy = GROUND - h + 24; yy < GROUND - 30; yy += 34)
      for (let xx = x + 18; xx < x + w - 30; xx += 30) {
        const lit = i !== INCIDENT && r() > 0.32;
        windows.push({ x: xx, y: yy, lit, o: lit ? 0.55 + r() * 0.45 : 1 });
      }
  });
  const lights: number[] = [];
  for (let x = 790; x < W; x += 170) lights.push(x);
  const [ix, , ih] = BUILDINGS[INCIDENT]!;
  const iy = GROUND - ih;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMaxYMax slice" className="block size-full" aria-hidden>
      <defs>
        <linearGradient id="hs-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="[stop-color:var(--uh-color-bg-base)]" />
          <stop offset="1" className="[stop-color:var(--uh-color-bg-surface)]" />
        </linearGradient>
        <radialGradient id="hs-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" className="[stop-color:var(--uh-color-data-cyan)]" stopOpacity={0.35} />
          <stop offset="1" className="[stop-color:var(--uh-color-data-cyan)]" stopOpacity={0} />
        </radialGradient>
        <linearGradient id="hs-cone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="[stop-color:var(--uh-color-brand-amber)]" stopOpacity={0.22} />
          <stop offset="1" className="[stop-color:var(--uh-color-brand-amber)]" stopOpacity={0} />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#hs-sky)" />

      {far.map((b, i) => (
        <rect key={i} x={b.x} y={GROUND - b.h} width={b.w} height={b.h} className="fill-bg-surface" />
      ))}

      {BUILDINGS.map(([x, w, h], i) => (
        <g key={x}>
          <rect
            x={x}
            y={GROUND - h}
            width={w}
            height={h}
            className={i === INCIDENT ? "fill-bg-raised stroke-status-incident" : "fill-bg-raised stroke-border-default"}
            strokeWidth={i === INCIDENT ? 2 : 1}
          />
          <rect x={x + w - 18} y={GROUND - h} width={18} height={h} className="fill-bg-base" opacity={0.35} />
        </g>
      ))}
      {windows.map((w, i) => (
        <rect key={i} x={w.x} y={w.y} width={14} height={16} rx={2} className={w.lit ? "fill-brand-amber" : "fill-bg-base"} opacity={w.o} />
      ))}
      <g className="motion-safe:animate-[uh-spark_2.6s_infinite]">
        <path d={`M${ix + 60} ${iy + 40} l14 22 -10 4 16 26`} className="fill-none stroke-status-incident" strokeWidth={3} strokeLinecap="round" />
        <circle cx={ix + 90} cy={iy + 92} r={5} className="fill-status-incident" />
      </g>

      {lights.map((x) => (
        <g key={x}>
          <path d={`M${x} ${GROUND} V${GROUND - 70} h18`} className="fill-none stroke-border-default" strokeWidth={3} />
          <path d={`M${x + 4} ${GROUND - 66} L${x + 44} ${GROUND} H${x - 6} Z`} fill="url(#hs-cone)" />
          <circle cx={x + 18} cy={GROUND - 68} r={4} className="fill-brand-amber" />
        </g>
      ))}

      <rect x={0} y={GROUND} width={W} height={H - GROUND} className="fill-bg-surface" />
      <rect x={0} y={GROUND + 34} width={W} height={2} className="fill-border-default" />

      {PACKETS.map(([delay, dur], i) => {
        const cy = GROUND + 18 + (i % 2) * 6;
        return (
          <g key={i} className="motion-safe:animate-[uh-drive_linear_infinite]" style={{ animationDuration: `${dur}s`, animationDelay: `-${delay}s` }}>
            <circle cx={0} cy={cy} r={16} fill="url(#hs-glow)" />
            <circle cx={0} cy={cy} r={6} className={i === 2 ? "fill-status-incident" : "fill-data-cyan"} />
          </g>
        );
      })}

      {/* Echo. The bob and the spin sit on separate groups so neither overrides the translate. */}
      <g className="motion-safe:animate-[uh-bob_4s_ease-in-out_infinite]">
        <circle cx={1155} cy={GROUND - 330} r={60} className="fill-echo-violet" opacity={0.08} />
        <g transform={`translate(1155 ${GROUND - 330})`}>
          <g
            className="fill-none stroke-echo-violet [transform-box:fill-box] [transform-origin:center] motion-safe:animate-[uh-spin_14s_linear_infinite]"
            strokeWidth={3}
            strokeLinejoin="round"
          >
            <polygon points="0,-36 31,-18 31,18 0,36 -31,18 -31,-18" />
            <polyline points="-31,-18 0,-5 31,-18" />
            <polyline points="0,-36 0,-5 -18,21 18,21 0,-5" />
            <polyline points="-31,18 -18,21 0,36 18,21 31,18" />
          </g>
        </g>
      </g>
    </svg>
  );
}

/** A dark skyline strip with a few lit windows, behind the final call to action. */
export function Skyline() {
  const r = rand(19);
  const towers: { x: number; w: number; h: number; lit: { x: number; y: number }[] }[] = [];
  for (let x = 0; x < 1440; x += 50 + r() * 40) {
    const w = 40 + r() * 50;
    const h = 60 + r() * 170;
    const lit: { x: number; y: number }[] = [];
    for (let k = 0; k < 3; k++) if (r() > 0.55) lit.push({ x: x + 8 + r() * (w - 20), y: 300 - h + 12 + r() * (h - 30) });
    towers.push({ x, w, h, lit });
  }
  return (
    <svg viewBox="0 0 1440 300" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-[55%] w-full" aria-hidden>
      {towers.map((t) => (
        <g key={t.x}>
          <rect x={t.x} y={300 - t.h} width={t.w} height={t.h} className="fill-bg-surface" />
          {t.lit.map((l, i) => (
            <rect key={i} x={l.x} y={l.y} width={8} height={10} rx={1} className="fill-brand-amber" opacity={0.8} />
          ))}
        </g>
      ))}
    </svg>
  );
}
