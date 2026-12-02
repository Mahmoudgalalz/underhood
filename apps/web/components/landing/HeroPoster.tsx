/**
 * The hero's still image: an isometric night skyline of The Loop drawn in SVG with token colors.
 * It paints with the HTML (no image request, no JS) and stays as the hero under 1024 px, under
 * reduced motion and without WebGL. DESIGN-GAP: the spec's WebP poster render of the 3D scene
 * replaces this once the art is final.
 */
const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const S = 30; // half-width of one iso cell

function iso(gx: number, gz: number) {
  return { x: 520 + (gx - gz) * S * 1.9, y: 330 + (gx + gz) * S * 0.95 };
}

export function HeroPoster() {
  const towers: { gx: number; gz: number; h: number; w: number; i: number }[] = [];
  for (let gx = -3; gx <= 3; gx++)
    for (let gz = -3; gz <= 3; gz++) {
      const i = (gx + 3) * 7 + (gz + 3);
      if (rnd(i) < 0.3 || gz === 1) continue;
      towers.push({ gx, gz, h: 40 + rnd(i + 7) * 150, w: 0.55 + rnd(i + 3) * 0.25, i });
    }
  // Painter's order: back to front.
  towers.sort((a, b) => a.gx + a.gz - (b.gx + b.gz));
  const street = [iso(-3.6, 1), iso(3.6, 1)];
  return (
    <svg viewBox="0 0 1040 720" preserveAspectRatio="xMidYMid slice" className="size-full" aria-hidden>
      <defs>
        <radialGradient id="hp-glow" cx="50%" cy="45%" r="50%">
          <stop offset="0%" className="[stop-color:var(--uh-color-echo-violet)]" stopOpacity={0.18} />
          <stop offset="100%" className="[stop-color:var(--uh-color-bg-base)]" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect width="1040" height="720" className="fill-bg-base" />
      <ellipse cx="520" cy="300" rx="460" ry="300" fill="url(#hp-glow)" />
      {/* Ground grid */}
      {Array.from({ length: 9 }, (_, k) => {
        const a = iso(k - 4, -4), b = iso(k - 4, 4), c = iso(-4, k - 4), d = iso(4, k - 4);
        return (
          <g key={k} className="stroke-border-default" strokeWidth={1} opacity={0.6}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
            <line x1={c.x} y1={c.y} x2={d.x} y2={d.y} />
          </g>
        );
      })}
      {/* The street with data packets */}
      <line x1={street[0]!.x} y1={street[0]!.y} x2={street[1]!.x} y2={street[1]!.y} className="stroke-data-cyan" strokeWidth={2} opacity={0.5} />
      {Array.from({ length: 7 }, (_, k) => {
        const p = iso(-3 + k, 1);
        return <rect key={k} x={p.x - 4} y={p.y - 4} width={8} height={8} transform={`rotate(45 ${p.x} ${p.y})`} className="fill-data-cyan" />;
      })}
      {towers.map((t) => {
        const p = iso(t.gx, t.gz);
        const w = S * 1.9 * t.w, d = S * 0.95 * t.w;
        const incident = t.i === 23;
        const top = `${p.x},${p.y - t.h - d} ${p.x + w},${p.y - t.h} ${p.x},${p.y - t.h + d} ${p.x - w},${p.y - t.h}`;
        const left = `${p.x - w},${p.y - t.h} ${p.x},${p.y - t.h + d} ${p.x},${p.y + d} ${p.x - w},${p.y}`;
        const right = `${p.x + w},${p.y - t.h} ${p.x},${p.y - t.h + d} ${p.x},${p.y + d} ${p.x + w},${p.y}`;
        const rows = Math.floor((t.h - 14) / 16);
        return (
          <g key={t.i}>
            <polygon points={left} className="fill-bg-surface" />
            <polygon points={right} className="fill-bg-raised" />
            <polygon points={top} className={incident ? "fill-bg-raised stroke-status-incident" : "fill-border-default"} strokeWidth={2} />
            {Array.from({ length: rows }, (_, r) =>
              [0.3, 0.7].map((f, c) => {
                const n = t.i * 31 + r * 5 + c;
                if (rnd(n) < 0.5) return null;
                const onRight = rnd(n + 1) < 0.5;
                const x = onRight ? p.x + w * f : p.x - w * f;
                const y = p.y - t.h + 12 + r * 16 + d * f;
                return <rect key={`${r}-${c}`} x={x - 2} y={y} width={4} height={4} className={rnd(n + 2) < 0.75 ? "fill-brand-amber" : "fill-data-cyan"} opacity={0.9} />;
              }),
            )}
            {incident && <circle cx={p.x} cy={p.y - t.h} r={26} className="fill-status-incident" opacity={0.12} />}
          </g>
        );
      })}
      {/* Echo's core */}
      <g transform="translate(520 120)">
        <circle r={60} className="fill-echo-violet" opacity={0.12} />
        <polygon points="0,-34 26,0 0,34 -26,0" className="fill-echo-violet" />
        <polygon points="0,-34 26,0 0,0" className="fill-text-primary" opacity={0.18} />
      </g>
    </svg>
  );
}
