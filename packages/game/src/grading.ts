/**
 * Rubric grading. Keyword/concept matching is always available (and is the fallback); an LLM
 * grader can be layered on through the `Grader` interface (`grade(rubric, answer)`).
 */
import type { Question, RubricItem } from "@underhood/content/schema";

export interface GradeResult {
  covered: string[];
  feedback?: string;
  source: "keywords" | "llm";
}
export type Grader = (rubric: RubricItem[], answer: string) => Promise<GradeResult>;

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
export const briefText = (b: Brief) => [b.goal, b.constraints, b.edgeCases, b.doneWhen].join("\n");

/** Brief score 0-100 = rubric coverage. */
export async function gradeBrief(rubric: RubricItem[], brief: Brief, grader: Grader = keywordGrader) {
  if (!rubric.length) return { score: 100, covered: [] as string[] };
  const text = briefText(brief);
  if (text.trim().length < 12) return { score: 0, covered: [] };
  const res = await grader(rubric, text);
  const covered = rubric.map((r) => r.id).filter((id) => res.covered.includes(id));
  return { score: Math.round((covered.length / rubric.length) * 100), covered };
}

export type Answer = { id: string; order?: string[]; text?: string; choice?: number };

/** Ownership: average of the questions, scaled to 30. Returns per-question 0..1 credit too. */
export async function gradeOwnership(questions: Question[], answers: Answer[], grader: Grader = keywordGrader) {
  const per: { id: string; credit: number; correct: unknown }[] = [];
  for (const q of questions) {
    const a = answers.find((x) => x.id === q.id);
    let credit = 0;
    let correct: unknown;
    if (q.kind === "predict-order") {
      correct = q.answer;
      credit = a?.order && a.order.length === q.answer.length && a.order.every((v, i) => v === q.answer[i]) ? 1 : 0;
    } else if (q.kind === "multiple-choice") {
      correct = q.answer;
      credit = a?.choice === q.answer ? 1 : 0;
    } else {
      correct = q.rubric.map((r) => r.label);
      const text = (a?.text ?? "").slice(0, 2000);
      if (text.trim().length >= 8) {
        const res = await grader(q.rubric, text);
        credit = q.rubric.filter((r) => res.covered.includes(r.id)).length / q.rubric.length;
      }
    }
    per.push({ id: q.id, credit, correct });
  }
  const avg = per.length ? per.reduce((s, p) => s + p.credit, 0) / per.length : 0;
  return { score: Math.round(avg * 30), per };
}

/** Questions as the client sees them: answers and rubrics removed. */
export function publicQuestions(questions: Question[]) {
  return questions.map((q) => {
    if (q.kind === "predict-order") return { id: q.id, kind: q.kind, prompt: q.prompt, code: q.code, options: shuffle(q.options, q.id) };
    if (q.kind === "multiple-choice") return { id: q.id, kind: q.kind, prompt: q.prompt, choices: q.choices };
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
