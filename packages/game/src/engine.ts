/**
 * The mission rules on full content. The server runs it against server-only content; the guest
 * intro runs it in the browser against mission 0's public bundle.
 */
import type { Flaw, Mission, PatchVariant } from "@underhood/content/schema";
import { gradeBrief, gradeOwnership, publicQuestions, specText, type Answer, type Brief, type Grader } from "./grading";
import { breakdown, ENERGY, PHASES, REVIEW, scoreReview, tierFor, WEIGHTS, type Part, type ReviewInput, type ReviewScore, type Tier } from "./scoring";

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
    phases: PHASES[m.type],
    weights: WEIGHTS[m.type],
    briefDraft: m.briefDraft ?? null,
    /** Flaw types offered on Reject (the mission's, else its district's). */
    categories: m.categories ?? ["race-condition", "missing-await", "unhandled-rejection", "off-by-one", "wrong-api", "other"],
  };
}
export type PublicMissionData = ReturnType<typeof publicMission>;

/** Echo's stated confidence: authored, or a sure-sounding number that has nothing to do with correctness. */
export function confidenceOf(v: PatchVariant) {
  if (v.confidence !== undefined) return v.confidence;
  let h = 0;
  for (const c of v.id) h = (h * 31 + c.charCodeAt(0)) | 0;
  return 86 + (Math.abs(h) % 13);
}

/** What the client gets of a patch: never flaw ids, lines or which claims are true. */
export function publicPatch(m: Mission, v: PatchVariant) {
  return {
    files: m.type === "outage" && v.delivered ? v.delivered : v.files,
    echoMessage: v.echoMessage,
    confidence: confidenceOf(v),
    claims: v.claims.map((c) => ({ id: c.id, text: c.text })),
  };
}
export type PublicPatch = ReturnType<typeof publicPatch>;

/** Flaw categories the player tends to miss, counted from past reviews. Feeds Adaptive Echo. */
export type MissStats = Partial<Record<string, number>>;

function hash(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/**
 * Pick the patch for a tier.
 * - Retries: prefer a variant this player hasn't been served. If every one has been seen, reuse
 *   one, and the run can no longer be Mastered (`fresh` false).
 * - Adaptive Echo: among the candidates, weight variants toward the flaw categories this player
 *   misses most (weight 1 + misses). Clean variants keep weight 1.
 * Deterministic per seed, so a repeated request is stable.
 */
export function pickVariant(m: Mission, tier: Tier, seed: string, opts: { seen?: Iterable<string>; misses?: MissStats; flaws?: Flaw[] } = {}) {
  const seen = new Set(opts.seen ?? []);
  const pool = m.patchVariants.filter((v) => v.tier === tier);
  const tierPool = pool.length ? pool : m.patchVariants;
  const unseen = tierPool.filter((v) => !seen.has(v.id));
  // Out of unseen variants in this tier: try any unseen variant before reusing one.
  const anyUnseen = m.patchVariants.filter((v) => !seen.has(v.id));
  const list = unseen.length ? unseen : anyUnseen.length ? anyUnseen.filter((v) => v.tier === nearest(tier, anyUnseen)) : tierPool;
  const weight = (v: PatchVariant) => {
    if (!opts.misses || !opts.flaws) return 1;
    const cats = new Set(v.flaws.map((id) => opts.flaws!.find((f) => f.id === id)?.category).filter(Boolean) as string[]);
    return 1 + [...cats].reduce((s, c) => s + (opts.misses![c] ?? 0), 0);
  };
  const weights = list.map(weight);
  const sum = weights.reduce((a, b) => a + b, 0);
  let r = hash(seed) % Math.max(1, sum);
  let variant = list[0]!;
  for (let i = 0; i < list.length; i++) {
    if (r < weights[i]!) {
      variant = list[i]!;
      break;
    }
    r -= weights[i]!;
  }
  return { variant, fresh: !seen.has(variant.id) };
}
const ORDER: Tier[] = ["low", "mid", "high"];
function nearest(tier: Tier, list: PatchVariant[]): Tier {
  const have = new Set(list.map((v) => v.tier));
  const i = ORDER.indexOf(tier);
  for (const d of [0, -1, 1, -2, 2]) {
    const t = ORDER[i + d];
    if (t && have.has(t)) return t;
  }
  return list[0]!.tier;
}

export async function runBrief(m: Mission, brief: Brief, seed: string, grader?: Grader, opts: Parameters<typeof pickVariant>[3] = {}) {
  const { score, covered, feedback } = await gradeBrief(m.briefRubric, brief, grader, {
    kind: "brief",
    prompt: `Write the brief Echo will build from for: ${m.title}. ${m.objective}`,
    context: specText(m.spec),
  });
  const { variant, fresh } = pickVariant(m, tierFor(score), seed, opts);
  return {
    briefScore: score,
    /**
     * Only the count. Naming the covered items would teach players the rubric's words; the
     * grader's feedback speaks to clarity, never to which items are missing.
     */
    coveredCount: covered.length,
    rubricSize: m.briefRubric.length,
    feedback,
    variant,
    fresh,
    patch: publicPatch(m, variant),
  };
}

export function reviewResult(m: Mission, variantId: string, review: ReviewInput, flaws: Flaw[]): ReviewScore {
  const v = m.patchVariants.find((x) => x.id === variantId);
  if (!v) throw new Error("unknown variant");
  const cats = v.flaws.map((id) => flaws.find((f) => f.id === id)?.category).filter(Boolean) as string[];
  return scoreReview(review, { flawCategories: cats, flawLines: v.flawLines });
}

/** Hunt: share of Echo's claims the player called right (exists / doesn't exist). */
export function verifyShare(v: PatchVariant | undefined, answers: { id: string; real: boolean }[] | null | undefined) {
  if (!v?.claims.length) return 1;
  const right = v.claims.filter((c) => answers?.some((a) => a.id === c.id && a.real === c.real)).length;
  return right / v.claims.length;
}

export const ownershipQuestions = (m: Mission, licenses: string[] = []) => publicQuestions(m.ownershipQuestions, licenses);

/** Flaws whose hidden detectors failed on what shipped. */
export function flawsFromChecks(m: Mission, failedChecks: string[], flaws: Flaw[]) {
  const candidates = new Set(m.patchVariants.flatMap((v) => v.flaws));
  return [...candidates].filter((id) => flaws.find((f) => f.id === id)?.detectorTests.some((t) => failedChecks.includes(t)));
}

export interface FinishInput {
  briefScore: number | null;
  /** The first patch served this run: its review is the one scored. */
  variantId: string | null;
  review: ReviewInput | null;
  verify?: { id: string; real: boolean }[] | null;
  testsPassed: boolean;
  answers: Answer[];
  energyUsed: number;
  /** False when the run reused a patch the player had already seen. */
  fresh?: boolean;
  /** "Prove it with a test": the player's test failed on Echo's patch and passed on what shipped. */
  proofValid?: boolean;
  /** Hidden checks on what shipped (Outage finish). */
  checks?: { passed: number; total: number } | null;
  /** Licenses the player holds: questions on those skills are answered by Echo. */
  licenses?: string[];
}

export async function finish(m: Mission, p: FinishInput, flaws: Flaw[], grader?: Grader) {
  const own = await gradeOwnership(m.ownershipQuestions, p.answers, grader, specText(m.spec), p.licenses ?? []);
  const type = m.type;
  const variant = p.variantId ? m.patchVariants.find((v) => v.id === p.variantId) : undefined;
  const reviewed = (type === "assisted" || type === "hunt") && variant && p.review;
  const rev = reviewed ? reviewResult(m, variant.id, p.review!, flaws) : null;
  const proofBonus = rev && p.proofValid && p.review?.verdict === "reject" ? REVIEW.proofBonus : 0;
  const reviewRaw = rev ? Math.min(REVIEW.max, rev.points + proofBonus) : 0;

  // An approval is judged by production, and so is an Outage's finished code.
  const pending: Part[] = [];
  if (type === "outage") pending.push("finish");
  if (rev && p.review?.verdict === "approve") pending.push("review", ...(type === "hunt" ? (["verify"] as Part[]) : []));

  const share: Partial<Record<Part, number>> = {
    brief: (p.briefScore ?? 0) / 100,
    review: reviewRaw / REVIEW.max,
    verify: verifyShare(variant, p.verify),
    finish: p.checks && p.checks.total ? p.checks.passed / p.checks.total : 1,
    ownership: own.score / 30,
  };
  const b = breakdown({ type, share, testsPassed: p.testsPassed, energyUsed: p.energyUsed, pending, fresh: p.fresh ?? true });
  // The real value of each pending part, applied if what shipped fires an incident.
  const w = WEIGHTS[type];
  const settleParts: Partial<Record<Part, number>> = {};
  for (const k of pending) settleParts[k] = Math.round((share[k] ?? 0) * (w[k] ?? 0));

  // Revealed after completion, unless a part is pending: then production reveals it.
  const reveal =
    variant && !pending.length
      ? {
          flaws: variant.flaws.map((id) => {
            const f = flaws.find((x) => x.id === id)!;
            return { id, category: f.category, title: f.title, explanation: f.explanation };
          }),
          flawLines: variant.flawLines,
          review: rev ? { ...rev, proofBonus } : null,
          claims: variant.claims,
          confidence: confidenceOf(variant),
        }
      : null;

  // Brief replay: what Echo writes for a brief that covers everything, beside what this brief got.
  const covered = Math.round(((p.briefScore ?? 0) / 100) * m.briefRubric.length);
  const better = variant && variant.tier !== "high" && reveal ? bestVariant(m) : undefined;
  const replay =
    variant && reveal
      ? {
          covered,
          total: m.briefRubric.length,
          yours: variant.files,
          better: better ? { files: better.files, echoMessage: better.echoMessage, flawCount: better.flaws.length } : null,
        }
      : null;

  const delegated = [...new Set(own.per.map((q) => q.delegated).filter(Boolean) as string[])];
  return { breakdown: b, settleParts, ownership: own.per, reveal, replay, delegated, variant };
}

/** The high-tier patch a full brief gets, preferring a clean one. */
function bestVariant(m: Mission) {
  const high = m.patchVariants.filter((v) => v.tier === "high");
  return high.find((v) => !v.flaws.length) ?? high[0];
}

export function energyCost(action: "generate" | "why" | "hint") {
  return ENERGY[action];
}
