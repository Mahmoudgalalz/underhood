export const RESERVED = new Set(
  "admin api app auth city settings signin signup login logout welcome mission missions incident incidents play u user users profile root support help about terms privacy contact underhood echo staff team teams static assets null undefined".split(" "),
);
export const HANDLE_RE = /^[a-z0-9-]{3,20}$/;

export function handleProblem(h: string): string | null {
  if (!HANDLE_RE.test(h)) return "3 to 20 characters: a to z, 0 to 9 and hyphens.";
  if (h.startsWith("-") || h.endsWith("-")) return "Can't start or end with a hyphen.";
  if (RESERVED.has(h)) return "That one's reserved.";
  return null;
}

export function suggestHandle(seed: string): string {
  const base = seed.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 16) || "engineer";
  return base.length < 3 ? `${base}-dev` : base;
}
