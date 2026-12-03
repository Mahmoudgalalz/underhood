/**
 * Mutation engine: applies a flaw's `mutation` (content/flaws/*.yaml) to correct code and reports
 * which lines of the result changed. Used at content build time to turn correct snippets into
 * flawed ones (Daily Diff, Review Gauntlet), so it runs on strings of a dozen lines and is cheap.
 *
 * Kinds:
 *   { kind: replace, from, to }   first occurrence of `from` becomes `to`
 *   { kind: remove, text }        first occurrence of `text` is deleted
 *   { kind: remove-try-catch }    the first try/catch is unwrapped: the try body stays, dedented
 * A line left empty (or holding only ";") by a deletion is dropped.
 */
import { diffLines } from "./diff";

export type Mutation = { kind: "replace"; from: string; to: string } | { kind: "remove"; text: string } | { kind: "remove-try-catch" };
export type MutationResult = { code: string; /** 1-based lines of the mutated code where the change sits. */ lines: number[] };

export class MutationError extends Error {}

export const MUTATION_KINDS = ["replace", "remove", "remove-try-catch"] as const;

/** Narrows the loosely typed `mutation` record from content into a Mutation, or throws. */
export function asMutation(m: Record<string, unknown>): Mutation {
  const str = (k: string) => {
    const v = m[k];
    if (typeof v !== "string") throw new MutationError(`mutation ${String(m.kind)} needs a string "${k}"`);
    return v;
  };
  switch (m.kind) {
    case "replace":
      return { kind: "replace", from: str("from"), to: str("to") };
    case "remove":
      return { kind: "remove", text: str("text") };
    case "remove-try-catch":
      return { kind: "remove-try-catch" };
    default:
      throw new MutationError(`unknown mutation kind ${String(m.kind)}`);
  }
}

export function mutate(code: string, mutation: Mutation | Record<string, unknown>): MutationResult {
  const m = asMutation(mutation as Record<string, unknown>);
  let out: string;
  if (m.kind === "replace") out = splice(code, m.from, m.to);
  else if (m.kind === "remove") out = splice(code, m.text, "");
  else out = unwrapTry(code);
  if (out === code) throw new MutationError("mutation changes nothing");
  return { code: out, lines: changedLines(code, out) };
}

function splice(code: string, target: string, replacement: string): string {
  if (!target) throw new MutationError("empty mutation target");
  const at = code.indexOf(target);
  if (at < 0) throw new MutationError(`mutation target not found: ${JSON.stringify(target)}`);
  let out = code.slice(0, at) + replacement + code.slice(at + target.length);
  if (replacement) return out;
  // A pure deletion: don't leave a double space behind ("if (x) return" -> "return").
  if (out[at] === " " && (at === 0 || /[\s([]/.test(out[at - 1]!))) out = out.slice(0, at) + out.slice(at + 1);
  // Drop the line if the deletion emptied it.
  const start = out.lastIndexOf("\n", at - 1) + 1;
  const endNl = out.indexOf("\n", at);
  const end = endNl < 0 ? out.length : endNl;
  const before = code.slice(start, code.indexOf("\n", start) < 0 ? code.length : code.indexOf("\n", start));
  if (/^\s*;?\s*$/.test(out.slice(start, end)) && !/^\s*;?\s*$/.test(before)) {
    out = endNl < 0 ? out.slice(0, Math.max(0, start - 1)) : out.slice(0, start) + out.slice(endNl + 1);
  }
  return out;
}

function unwrapTry(code: string): string {
  const lines = code.split("\n");
  const tryAt = lines.findIndex((l) => /^\s*try\s*\{\s*$/.test(l));
  if (tryAt < 0) throw new MutationError("no try { on its own line");
  const indent = lines[tryAt]!.match(/^\s*/)![0];
  const catchAt = lines.findIndex((l, i) => i > tryAt && l.startsWith(indent + "}") && /^\s*\}\s*catch\b.*\{\s*$/.test(l) && leading(l) === indent.length);
  if (catchAt < 0) throw new MutationError("no matching catch for try");
  const endAt = lines.findIndex((l, i) => i > catchAt && leading(l) === indent.length && /^\s*\}\s*;?\s*$/.test(l));
  if (endAt < 0) throw new MutationError("catch block never closes");
  const body = lines.slice(tryAt + 1, catchAt);
  const step = Math.min(...body.filter((l) => l.trim()).map(leading)) - indent.length;
  const dedented = body.map((l) => (l.trim() ? l.slice(Math.max(0, step)) : l));
  return [...lines.slice(0, tryAt), ...dedented, ...lines.slice(endAt + 1)].join("\n");
}

const leading = (l: string) => l.match(/^\s*/)![0].length;

/**
 * Lines of `after` that differ from `before`. When the change only deleted lines, the lines on
 * either side of the gap count: that is where a reviewer would point.
 */
export function changedLines(before: string, after: string): number[] {
  const d = diffLines(before, after);
  const added = d.filter((l) => l.kind === "add").map((l) => l.newNo!);
  if (added.length) return added;
  const out = new Set<number>();
  d.forEach((l, i) => {
    if (l.kind !== "del") return;
    const prev = d.slice(0, i).reverse().find((x) => x.newNo !== undefined);
    const next = d.slice(i + 1).find((x) => x.newNo !== undefined);
    if (prev?.newNo) out.add(prev.newNo);
    if (next?.newNo) out.add(next.newNo);
  });
  return [...out].sort((a, b) => a - b);
}
