import "server-only";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { schema } from "@underhood/db";
import type { RubricItem } from "@underhood/content/schema";
import { keywordGrade, type Grader } from "@underhood/game";
import { getFlaw, getMission } from "./content";
import { db } from "./env";

/**
 * Written postmortem (plan idea 8): three lines after an incident trace, graded by rubric with the
 * same Claude grader as missions. Blameless: the rubric asks why the *review* missed it, never who.
 */
export const POSTMORTEM_LINES = [
  { id: "what", label: "What broke", hint: "The symptom, and the code behaviour behind it." },
  { id: "why", label: "Why review missed it", hint: "What about the patch or the process let it through. Not who." },
  { id: "check", label: "What check would catch it", hint: "A test, lint rule, checklist item or runtime guard." },
] as const;
export const LINE_MAX = 280;

const CATEGORY_WORDS: Record<string, string[]> = {
  "race-condition": ["race", "concurrent", "at the same time", "interleav", "overwrit", "lost update", "twice", "double"],
  "missing-await": ["await", "promise", "pending", "before it", "not awaited", "settle"],
  "unhandled-rejection": ["reject", "unhandled", "catch", "swallow", "silent", "error"],
  "off-by-one": ["off by one", "off-by-one", "boundary", "index", "one too", "last"],
  "wrong-api": ["doesn't exist", "does not exist", "invented", "wrong api", "not a real", "undefined is not a function", "hallucinat"],
  "shared-mutation": ["mutat", "shared", "same object", "reference", "in place", "changed the original"],
  "shallow-copy": ["shallow", "nested", "deep copy", "structuredclone", "spread", "same reference"],
  "memory-leak": ["leak", "grow", "never freed", "retain", "listener", "unbounded", "memory"],
  "needless-copy": ["copy", "quadratic", "every iteration", "allocat", "spread in a loop", "slow"],
  "status-handling": ["status", "404", "500", "4xx", "5xx", "res.ok", "error response"],
  "unsafe-retry": ["retry", "idempot", "twice", "duplicate", "post again", "double"],
  "missing-timeout": ["timeout", "hang", "abort", "never return", "forever", "deadline"],
  "stale-cache": ["cache", "stale", "invalidat", "ttl", "old data", "etag"],
  other: ["block", "timeout", "retry", "jitter", "cache", "loop", "cpu", "freeze", "flag"],
};

/** The rubric for one incident: item 1 is specific to the flaw, items 2 and 3 are general. */
export function postmortemRubric(flawId: string): RubricItem[] {
  const flaw = getFlaw(flawId);
  const titleWords = (flaw?.title ?? "").toLowerCase().split(/\W+/).filter((w) => w.length > 4);
  return [
    {
      id: "what",
      label: `Says concretely what broke: the symptom in production and the code behaviour that caused it${flaw ? ` (${flaw.title})` : ""}.`,
      stage: "operations",
      keywords: [...new Set([...titleWords, ...(CATEGORY_WORDS[flaw?.category ?? "other"] ?? CATEGORY_WORDS.other!)])],
    },
    {
      id: "why",
      label: "Explains why the review let it through, in terms of the patch or the process (it looked plausible, no test covered the case, it wasn't run, the claim wasn't checked), not by blaming a person.",
      stage: "review",
      keywords: ["test", "covered", "coverage", "plausible", "looked", "assum", "trusted", "didn't run", "did not run", "didn't check", "did not check", "happy path", "skimm", "edge case", "confident"],
    },
    {
      id: "check",
      label: "Proposes a concrete check that would catch this class of flaw next time: a named test case, a lint rule, a review checklist item, a type, or a runtime guard or alert.",
      stage: "testing",
      keywords: ["test", "lint", "eslint", "checklist", "assert", "no-floating-promises", "type", "guard", "alert", "monitor", "timeout", "expect("],
    },
  ];
}

/**
 * Grades the three lines. Claude sees them together with the incident as context; with no key or
 * a used-up cap, each line is keyword-matched against its own item, which is fairer than matching
 * the whole text against every item.
 */
export async function gradePostmortem(flawId: string, lines: string[], grader: Grader) {
  const rubric = postmortemRubric(flawId);
  const flaw = getFlaw(flawId);
  const answer = POSTMORTEM_LINES.map((l, i) => `${l.label}: ${lines[i] ?? ""}`).join("\n");
  const res = await grader(rubric, answer, {
    kind: "write",
    artifact: "postmortem",
    prompt:
      "Write a blameless three-line postmortem for an incident caused by a patch the player approved: what broke, why review missed it, and what check would catch it next time.",
    context: flaw ? `Incident seen in production: ${flaw.incident ?? flaw.title}\nRoot cause: ${flaw.title}. ${flaw.explanation}` : undefined,
  });
  let items: { label: string; covered: boolean; note?: string }[];
  if (res.source === "llm" && res.items) {
    items = rubric.map((r, i) => {
      const v = res.items!.find((x) => x.id === r.id);
      return { label: POSTMORTEM_LINES[i]!.label, covered: !!v?.covered, note: v?.note };
    });
  } else {
    items = rubric.map((r, i) => {
      const covered = (lines[i] ?? "").trim().length >= 12 && keywordGrade([r], lines[i] ?? "").covered.length > 0;
      return { label: POSTMORTEM_LINES[i]!.label, covered, note: covered ? "You covered this." : `Missing: ${POSTMORTEM_LINES[i]!.hint}` };
    });
  }
  const score = Math.round((items.filter((i) => i.covered).length / items.length) * 100);
  return { text: lines.map((l) => l.trim()).join("\n"), score, items, feedback: res.source === "llm" ? res.feedback : undefined };
}

export interface PublicPostmortem {
  id: string;
  missionTitle: string;
  flawTitle: string;
  lines: { label: string; text: string; covered: boolean }[];
  score: number;
  at: string | null;
}

const cacheKey = (handle: string) => new Request(`https://profile.cache/u/${encodeURIComponent(handle)}/postmortems`);
const edge = () => (globalThis as { caches?: { default?: Cache } }).caches?.default;

/** The player's latest written postmortems for their public profile. Cached at the edge like the profile. */
export async function publicPostmortems(handle: string, limit = 5): Promise<PublicPostmortem[]> {
  const hit = await edge()?.match(cacheKey(handle));
  if (hit) return (await hit.json()) as PublicPostmortem[];
  const d = db();
  const u = await d.query.user.findFirst({ where: eq(schema.user.handle, handle), columns: { id: true } });
  const rows = u
    ? await d
        .select({ id: schema.consequences.id, flawId: schema.consequences.flawId, postmortem: schema.consequences.postmortem, resolvedAt: schema.consequences.resolvedAt, missionId: schema.attempts.missionId })
        .from(schema.consequences)
        .innerJoin(schema.attempts, eq(schema.attempts.id, schema.consequences.attemptId))
        .where(and(eq(schema.consequences.userId, u.id), isNotNull(schema.consequences.postmortem)))
        .orderBy(desc(schema.consequences.resolvedAt))
        .limit(limit)
    : [];
  const list: PublicPostmortem[] = rows.map((r) => {
    const pm = r.postmortem!;
    const text = pm.text.split("\n");
    return {
      id: r.id,
      missionTitle: getMission(r.missionId)?.title ?? r.missionId,
      flawTitle: getFlaw(r.flawId)?.title ?? "",
      lines: pm.items.map((it, i) => ({ label: it.label, text: text[i] ?? "", covered: it.covered })),
      score: pm.score,
      at: r.resolvedAt ? new Date(r.resolvedAt).toISOString() : null,
    };
  });
  await edge()?.put(cacheKey(handle), new Response(JSON.stringify(list), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } }));
  return list;
}

export async function purgePostmortems(handle: string | null | undefined) {
  if (handle) await edge()?.delete(cacheKey(handle));
}
