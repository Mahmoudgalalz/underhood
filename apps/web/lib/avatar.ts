/**
 * Generated avatars: a 5x5 mirrored pattern of city blocks in two brand colors, drawn from a seed.
 * The seed is `user.avatarSeed` (shuffled from Settings) or, until a player shuffles, their id.
 * Pure and dependency-free, so it runs on the server (OG images, emails) and in the browser.
 */
const fnv = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
};
/** A tiny seeded PRNG (mulberry32). */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Token color names (Tailwind `fill-*` classes use them; see packages/ui tokens). */
export const AVATAR_COLORS = ["brand-amber", "echo-violet", "data-cyan", "status-success", "rank-reviewer", "rank-architect", "rank-steward", "data-cyan-light"] as const;
export type AvatarColor = (typeof AVATAR_COLORS)[number];

export interface AvatarSpec {
  /** 25 cells, row by row: 0 empty, 1 main color, 2 accent color. Mirrored left to right. */
  cells: number[];
  main: AvatarColor;
  accent: AvatarColor;
  /** The shape of each block. */
  shape: "square" | "round" | "diamond";
}

export function avatarSpec(seed: string): AvatarSpec {
  const r = rng(fnv(seed || "underhood"));
  const main = AVATAR_COLORS[Math.floor(r() * AVATAR_COLORS.length)]!;
  let accent = AVATAR_COLORS[Math.floor(r() * AVATAR_COLORS.length)]!;
  if (accent === main) accent = AVATAR_COLORS[(AVATAR_COLORS.indexOf(main) + 3) % AVATAR_COLORS.length]!;
  const cells: number[] = [];
  let filled = 0;
  for (let y = 0; y < 5; y++) {
    const half = [0, 1, 2].map(() => {
      const v = r();
      return v < 0.42 ? 0 : v < 0.85 ? 1 : 2;
    });
    filled += half.filter(Boolean).length;
    cells.push(half[0]!, half[1]!, half[2]!, half[1]!, half[0]!);
  }
  // Never a blank or near-blank face.
  if (filled < 4) [6, 8, 12, 16, 18].forEach((i) => (cells[i] = 1));
  const shape = (["square", "round", "diamond"] as const)[Math.floor(r() * 3)]!;
  return { cells, main, accent, shape };
}

/** The seed in effect for a user. */
export const avatarSeedOf = (u: { id: string; avatarSeed?: string | null }) => u.avatarSeed || u.id;

/** GitHub's avatar host; anything else in `user.image` is never shown. */
export const isGithubAvatar = (url: string | null | undefined): url is string => !!url && /^https:\/\/avatars\.githubusercontent\.com\//.test(url);

/**
 * The photo to show for a player, or null for the generated avatar: their GitHub photo unless
 * they picked the generated one in Settings (settings.avatarSource).
 */
export const avatarImageOf = (u: { image?: string | null; settings?: { avatarSource?: string } | null }) =>
  u.settings?.avatarSource !== "generated" && isGithubAvatar(u.image) ? u.image : null;

/** A fresh random seed (for "Shuffle avatar"). */
export const newAvatarSeed = () => Math.random().toString(36).slice(2, 10);
