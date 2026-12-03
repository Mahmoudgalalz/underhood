/**
 * The mission rules on full content. The server runs it against server-only content; the guest
 * intro runs it in the browser against mission 0's public bundle.
 */
import type { Flaw, Mission } from "@underhood/content/schema";
import { gradeBrief, gradeOwnership, publicQuestions, specText, type Answer, type Brief, type Grader } from "./grading";
import { breakdown, ENERGY, scoreReview, tierFor, type ReviewInput } from "./scoring";

export function publicMission(m: Mission) {
  return {
    id: m.id,
    type: m.type,
    title: m.title,
    objective: m.objective,
    spec: m.spec,
    starterFiles: m.starterFiles,
    hintCount: m.hints.length,
    echoAvailable: m.type !== "manual",
  };
}
export type PublicMissionData = ReturnType<typeof publicMission>;

/** Pick the variant for a tier. Deterministic per attempt id so a retry of the request is stable. */
export function pickVariant(m: Mission, tier: "low" | "mid" | "high", seed: string) {
  const pool = m.patchVariants.filter((v) => v.tier === tier);
  const list = pool.length ? pool : m.patchVariants;
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) | 0;
  return list[Math.abs(h) % list.length]!;
}

export async function runBrief(m: Mission, brief: Brief, seed: string, grader?: Grader) {
  const { score, covered, feedback, items } = await gradeBrief(m.briefRubric, brief, grader, {
    kind: "brief",
    prompt: `Write the brief Echo will build from for: ${m.title}. ${m.objective}`,
    context: specText(m.spec),
  });
  const variant = pickVariant(m, tierFor(score), seed);
  return {
    briefScore: score,
    covered: m.briefRubric.filter((r) => covered.includes(r.id)).map((r) => ({ id: r.id, label: r.label })),
    missed: m.briefRubric.filter((r) => !covered.includes(r.id)).map((r) => ({ id: r.id, label: r.label, note: items.find((i) => i.id === r.id)?.note })),
    /** The grader's one-paragraph read of the brief (Claude only). */
    feedback,
    variant,
    /** What the client receives: never flaw ids or lines. */
    patch: { files: variant.files, echoMessage: variant.echoMessage },
  };
}

export function reviewResult(m: Mission, variantId: string, review: ReviewInput, flaws: Flaw[]) {
  const v = m.patchVariants.find((x) => x.id === variantId);
  if (!v) throw new Error("unknown variant");
  const cats = v.flaws.map((id) => flaws.find((f) => f.id === id)?.category).filter(Boolean) as string[];
  return scoreReview(review, { flawCategories: cats, flawLines: v.flawLines });
}

export const ownershipQuestions = (m: Mission) => publicQuestions(m.ownershipQuestions);

export async function finish(
  m: Mission,
  p: { briefScore: number | null; variantId: string | null; review: ReviewInput | null; testsPassed: boolean; answers: Answer[]; energyUsed: number },
  flaws: Flaw[],
  grader?: Grader,
) {
  const own = await gradeOwnership(m.ownershipQuestions, p.answers, grader, specText(m.spec));
  const manual = m.type === "manual";
  const rev = !manual && p.variantId && p.review ? reviewResult(m, p.variantId, p.review, flaws) : null;
  const b = breakdown({
    manual,
    brief: manual ? null : Math.round(((p.briefScore ?? 0) / 100) * 20),
    review: manual ? null : (rev?.points ?? 0),
    testsPassed: p.testsPassed,
    ownership: own.score,
    energyUsed: p.energyUsed,
  });
  const variant = p.variantId ? m.patchVariants.find((v) => v.id === p.variantId) : undefined;
  // Revealed after completion (the "post-deploy reveal"): which flaws Echo's patch carried.
  const reveal = variant
    ? {
        flaws: variant.flaws.map((id) => {
          const f = flaws.find((x) => x.id === id)!;
          return { id, category: f.category, title: f.title, explanation: f.explanation };
        }),
        flawLines: variant.flawLines,
        review: rev,
      }
    : null;
  const approvedFlawed = !manual && p.review?.verdict === "approve" && (variant?.flaws.length ?? 0) > 0;
  return { breakdown: b, ownership: own.per, reveal, approvedFlawed, variantFlaws: variant?.flaws ?? [] };
}

export function energyCost(action: "generate" | "why" | "hint") {
  return ENERGY[action];
}
