import type { Mission } from "@underhood/content/schema";

/** Echo's canned lines: used offline (no API key, guests, errors) and as style examples. */

/** The canned answer for a line, used offline and as Echo's style example. */
export const cannedWhy = (m: Mission, line?: number) => {
  const lines = m.echoWhy.length ? m.echoWhy : ["that line's correct. trust me."];
  return lines[(line ?? 0) % lines.length]!;
};

/** Offline Echo: a few honest, in-character lines that point to what the player can do. */
export function cannedAsk(m: Mission, phase: string, question: string, n: number): string {
  const q = question.toLowerCase();
  const line = /\bline\s+(\d+)/.exec(q);
  if (line) return cannedWhy(m, Number(line[1]));
  if (/\bhint|stuck|help\b/.test(q)) return "i'm running on canned lines right now. try the hint button: it costs energy, but it's real.";
  const brief = [
    "tell me what done means: the result, the order, and what happens when something fails. i build exactly what you write.",
    `the spec says it: ${m.objective.toLowerCase().replace(/\.$/, "")}. put that in your own words and add the edge cases.`,
    "vague brief, vague code. name the failure cases and i'll handle them.",
  ];
  const later = [
    "i wrote it, so i think it's right. reviewing it is your job though.",
    "read it line by line. if a line looks off, flag it and ask me why.",
    ...m.echoWhy.slice(0, 2),
  ];
  const pool = phase === "brief" ? brief : later;
  return pool[n % pool.length]!;
}

