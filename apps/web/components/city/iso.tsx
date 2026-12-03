/**
 * Isometric drawing helpers shared by the city hub and the district map. One grid unit is a 2:1
 * tile, HW px to each side and HH px down; z lifts a point straight up the screen.
 */
export const HW = 64;
export const HH = 32;
export type Pt = { x: number; y: number };

export const iso = (gx: number, gy: number, z = 0): Pt => ({ x: (gx - gy) * HW, y: (gx + gy) * HH - z });
export const pts = (ps: Pt[]) => ps.map((p) => `${Math.round(p.x * 10) / 10},${Math.round(p.y * 10) / 10}`).join(" ");

export type Faces = { top: string; left: string; right: string };
export type BoxProps = {
  /** Footprint, centred on (cx, cy) in grid units. */
  cx?: number;
  cy?: number;
  a: number;
  b: number;
  z0?: number;
  h: number;
  faces: Faces;
  /** Hairline edges so neighbouring faces of the same tone stay readable. */
  edge?: string;
};

/** A box: top, left face (facing +gy, toward the viewer's left) and right face (facing +gx). */
export function Box({ cx = 0, cy = 0, a, b, z0 = 0, h, faces, edge = "stroke-bg-base" }: BoxProps) {
  const x0 = cx - a / 2;
  const y0 = cy - b / 2;
  const z1 = z0 + h;
  return (
    <g strokeWidth={0.75} strokeLinejoin="round" className={edge}>
      <polygon points={pts([iso(x0, y0 + b, z0), iso(x0 + a, y0 + b, z0), iso(x0 + a, y0 + b, z1), iso(x0, y0 + b, z1)])} className={faces.left} />
      <polygon points={pts([iso(x0 + a, y0, z0), iso(x0 + a, y0 + b, z0), iso(x0 + a, y0 + b, z1), iso(x0 + a, y0, z1)])} className={faces.right} />
      <polygon points={pts([iso(x0, y0, z1), iso(x0 + a, y0, z1), iso(x0 + a, y0 + b, z1), iso(x0, y0 + b, z1)])} className={faces.top} />
    </g>
  );
}

/** A quad on a box's left face (u runs along gx, 0..1) or right face (u runs along gy). */
export function faceQuad(side: "left" | "right", box: { cx?: number; cy?: number; a: number; b: number }, u0: number, u1: number, z0: number, z1: number) {
  const x0 = (box.cx ?? 0) - box.a / 2;
  const y0 = (box.cy ?? 0) - box.b / 2;
  if (side === "left") {
    const y = y0 + box.b;
    return pts([iso(x0 + u0 * box.a, y, z0), iso(x0 + u1 * box.a, y, z0), iso(x0 + u1 * box.a, y, z1), iso(x0 + u0 * box.a, y, z1)]);
  }
  const x = x0 + box.a;
  return pts([iso(x, y0 + u0 * box.b, z0), iso(x, y0 + u1 * box.b, z0), iso(x, y0 + u1 * box.b, z1), iso(x, y0 + u0 * box.b, z1)]);
}

/** An upright cylinder (stacks, drums, towers): a body and an elliptical cap. */
export function Cylinder({ cx = 0, cy = 0, r, z0 = 0, h, body, cap }: { cx?: number; cy?: number; r: number; z0?: number; h: number; body: string; cap: string }) {
  const base = iso(cx, cy, z0);
  const top = iso(cx, cy, z0 + h);
  const rx = r * HW * 1.42;
  const ry = rx / 2;
  return (
    <g>
      <path d={`M${base.x - rx},${base.y} A${rx},${ry} 0 0 0 ${base.x + rx},${base.y} L${top.x + rx},${top.y} L${top.x - rx},${top.y} Z`} className={body} />
      <ellipse cx={top.x} cy={top.y} rx={rx} ry={ry} className={cap} />
    </g>
  );
}
