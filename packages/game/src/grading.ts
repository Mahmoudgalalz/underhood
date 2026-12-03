/**
 * Rubric grading. An LLM grader (Claude, in apps/web/lib/grader.ts) judges what an answer means,
 * so any wording that states the idea earns it. Keyword matching is the offline fallback and is
 * what the guest intro uses in the browser.
 */
import type { ArtifactKind, Question, RubricItem, Spec } from "@underhood/content/schema";

/** What the grader is judging, so the same rubric can be read in context. */
export interface GradeTask {
  kind: "brief" | "explain" | "write";
  /** The question asked, or the mission objective for a brief. */
  prompt: string;
  artifact?: ArtifactKind;
  /** The mission's declarative spec, rendered by `specText`. */
  context?: string;
}
export interface ItemVerdict {
  id: string;
  covered: boolean;
  /** One short sentence on what the answer did or didn't say for this item. */
  note?: string;
}
export interface GradeResult {
  covered: string[];
  feedback?: string;
  items?: ItemVerdict[];
  source: "keywords" | "llm";
}
export type Grader = (rubric: RubricItem[], answer: string, task?: GradeTask) => Promise<GradeResult>;

/** The spec as plain text for a grader or Echo prompt. */
export function specText(spec: Spec) {
  const req = spec.requirements.map((r) => `- [${r.id} · ${r.stage}] ${r.given ? `Given ${r.given}, w` : "W"}hen ${r.when}, then ${r.then}`);
  return [
    `Context: ${spec.context}`,
    `Life-cycle stages: ${spec.stages.join(", ")}`,
    `Requirements:\n${req.join("\n")}`,
    spec.constraints.length ? `Constraints:\n${spec.constraints.map((c) => `- ${c}`).join("\n")}` : "",
    spec.nonGoals.length ? `Non-goals:\n${spec.nonGoals.map((c) => `- ${c}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

const norm = (s: string) => s.toLowerCase().replace(/[`'"]/g, "").replace(/\s+/g, " ");

export function keywordGrade(rubric: RubricItem[], answer: string): GradeResult {
  const text = norm(answer);
  return { covered: rubric.filter((r) => r.keywords.some((k) => text.includes(norm(k)))).map((r) => r.id), source: "keywords" };
}
export const keywordGrader: Grader = async (rubric, answer) => keywordGrade(rubric, answer);

export interface Brief {
  goal: string;
  constraints: string;
  edgeCases: string;
  doneWhen: string;
}
export const briefText = (b: Brief) =>
  [`Goal: ${b.goal}`, `Constraints: ${b.constraints}`, `Edge cases: ${b.edgeCases}`, `Done when: ${b.doneWhen}`].join("\n");
const briefChars = (b: Brief) => [b.goal, b.constraints, b.edgeCases, b.doneWhen].join("").trim().length;
/** Longest brief field accepted. Short fields keep a brief a brief, not a dump of every keyword. */
export const BRIEF_FIELD_MAX = 400;

/**
 * True when a brief reads as a list of terms rather than stated behaviour: most fields are short
 * comma- or line-separated fragments of one or two words. Used to cap the keyword fallback (Claude
 * is told to judge this itself).
 */
export function looksLikeKeywordList(b: Brief) {
  const chunks = [b.goal, b.constraints, b.edgeCases, b.doneWhen]
    .flatMap((f) => f.split(/[,;\n]|\s-\s/))
    .map((c) => c.trim())
    .filter(Boolean);
  if (chunks.length < 5) return false;
  const short = chunks.filter((c) => c.split(/\s+/).length <= 2).length;
  return short / chunks.length >= 0.7;
}

/** Brief score 0-100 = rubric coverage. */
export async function gradeBrief(rubric: RubricItem[], brief: Brief, grader: Grader = keywordGrader, task?: GradeTask) {
  if (!rubric.length) return { score: 100, covered: [] as string[], feedback: undefined as string | undefined, items: [] as ItemVerdict[] };
  if (briefChars(brief) < 12) return { score: 0, covered: [], feedback: undefined, items: [] };
  const clipped = { goal: brief.goal.slice(0, BRIEF_FIELD_MAX), constraints: brief.constraints.slice(0, BRIEF_FIELD_MAX), edgeCases: brief.edgeCases.slice(0, BRIEF_FIELD_MAX), doneWhen: brief.doneWhen.slice(0, BRIEF_FIELD_MAX) };
  const res = await grader(rubric, briefText(clipped), task);
  let covered = rubric.map((r) => r.id).filter((id) => res.covered.includes(id));
  // A keyword list can't earn more than the low tier from the keyword fallback.
  if (res.source === "keywords" && looksLikeKeywordList(clipped)) covered = covered.slice(0, Math.max(0, Math.ceil(rubric.length * 0.39) - 1));
  return { score: Math.round((covered.length / rubric.length) * 100), covered, feedback: res.feedback, items: res.items ?? [] };
}

export type Answer = { id: string; order?: string[]; text?: string; choice?: number };
/** Longest free-text answer graded (a written artifact gets more room than an explanation). */
export const MAX_ANSWER = { explain: 2000, write: 6000 } as const;

export interface QuestionResult {
  id: string;
  credit: number;
  /** Answered by Echo because the player holds the license for this question's skill. */
  delegated?: string;
  correct: unknown;
  feedback?: string;
  /** Per rubric item, for explain and write questions. */
  items?: { label: string; covered: boolean; note?: string }[];
}

/** Ownership: average of the questions, scaled to 30. Free-text questions are graded in parallel. */
export async function gradeOwnership(questions: Question[], answers: Answer[], grader: Grader = keywordGrader, context?: string, licenses: string[] = []) {
  const per: QuestionResult[] = await Promise.all(
    questions.map(async (q): Promise<QuestionResult> => {
      const a = answers.find((x) => x.id === q.id);
      if (q.skill && licenses.includes(q.skill)) return { id: q.id, credit: 1, correct: null, delegated: q.skill };
      if (q.kind === "predict-order") {
        const ok = !!a?.order && a.order.length === q.answer.length && a.order.every((v, i) => v === q.answer[i]);
        return { id: q.id, credit: ok ? 1 : 0, correct: q.answer };
      }
      if (q.kind === "multiple-choice") return { id: q.id, credit: a?.choice === q.answer ? 1 : 0, correct: q.answer };
      const correct = q.rubric.map((r) => r.label);
      const text = (a?.text ?? "").slice(0, MAX_ANSWER[q.kind]);
      if (text.trim().length < 8) return { id: q.id, credit: 0, correct, items: q.rubric.map((r) => ({ label: r.label, covered: false })) };
      const res = await grader(q.rubric, text, { kind: q.kind, prompt: q.prompt, artifact: q.kind === "write" ? q.artifact : undefined, context });
      const items = q.rubric.map((r) => ({ label: r.label, covered: res.covered.includes(r.id), note: res.items?.find((i) => i.id === r.id)?.note }));
      return { id: q.id, credit: items.filter((i) => i.covered).length / q.rubric.length, correct, feedback: res.feedback, items };
    }),
  );
  const avg = per.length ? per.reduce((s, p) => s + p.credit, 0) / per.length : 0;
  return { score: Math.round(avg * 30), per };
}

/** Questions as the client sees them: answers and rubrics removed. */
export function publicQuestions(questions: Question[], licenses: string[] = []) {
  return questions.map((q) => {
    if (q.skill && licenses.includes(q.skill)) return { id: q.id, kind: "delegated" as const, prompt: q.prompt, skill: q.skill };
    if (q.kind === "predict-order") return { id: q.id, kind: q.kind, prompt: q.prompt, code: q.code, options: shuffle(q.options, q.id) };
    if (q.kind === "multiple-choice") return { id: q.id, kind: q.kind, prompt: q.prompt, choices: q.choices };
    if (q.kind === "write") return { id: q.id, kind: q.kind, prompt: q.prompt, artifact: q.artifact, scaffold: q.scaffold };
    return { id: q.id, kind: q.kind, prompt: q.prompt };
  });
}
export type PublicQuestion = ReturnType<typeof publicQuestions>[number];

/** Deterministic shuffle so the options aren't shown in answer order. */
function shuffle<T>(arr: T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
    const j = Math.abs(h) % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
