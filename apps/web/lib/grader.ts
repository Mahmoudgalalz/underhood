import "server-only";
import { eq, sql } from "drizzle-orm";
import { schema } from "@underhood/db";
import { keywordGrade, type Grader } from "@underhood/game";
import { cf, db } from "./env";
import type { SessionUser } from "./session";

const MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";
const DAILY_CAP = 60;
const today = () => Number(new Date().toISOString().slice(0, 10).replace(/-/g, ""));

/**
 * grade(rubric, answer) on Workers AI through AI Gateway, with strict JSON output and a 3 s
 * timeout. Keyword hits always count; the model can only add coverage. Falls back to keywords on
 * timeout, error, no AI binding (local dev) or a used-up daily cap. Swap MODEL/provider here only.
 */
export function aiGrader(user: SessionUser): Grader & { calls: number } {
  let used = user.aiDay === today() ? user.aiCalls : 0;
  const g = (async (rubric, answer) => {
    const kw = keywordGrade(rubric, answer);
    const env = cf();
    if (!env.AI || used >= DAILY_CAP || kw.covered.length === rubric.length) return kw;
    used++;
    g.calls++;
    const prompt = `You grade a developer's answer against a rubric. Return JSON {"covered": [ids], "feedback": string}. An item is covered only if the answer clearly states that idea.\nRubric:\n${rubric.map((r) => `- ${r.id}: ${r.label}`).join("\n")}\nAnswer:\n"""${answer.slice(0, 1500)}"""`;
    try {
      const run = env.AI.run(
        MODEL as any,
        {
          messages: [{ role: "user", content: prompt }],
          max_tokens: 200,
          response_format: {
            type: "json_schema",
            json_schema: { type: "object", properties: { covered: { type: "array", items: { type: "string" } }, feedback: { type: "string" } }, required: ["covered"] },
          },
        } as any,
        { gateway: { id: env.AI_GATEWAY_ID, skipCache: false } },
      );
      const out = (await Promise.race([run, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 3000))])) as { response?: unknown };
      const parsed = typeof out.response === "string" ? JSON.parse(out.response) : out.response;
      const ids = new Set(rubric.map((r) => r.id));
      const llm = Array.isArray(parsed?.covered) ? parsed.covered.filter((id: unknown) => typeof id === "string" && ids.has(id)) : [];
      return { covered: [...new Set([...kw.covered, ...llm])], feedback: typeof parsed?.feedback === "string" ? parsed.feedback : undefined, source: "llm" as const };
    } catch {
      return kw;
    }
  }) as Grader & { calls: number };
  g.calls = 0;
  return g;
}

/** Statement that records AI usage; include it in the handler's write batch. */
export function aiUsageUpdate(user: SessionUser, calls: number) {
  const day = today();
  return db()
    .update(schema.user)
    .set({ aiDay: day, aiCalls: user.aiDay === day ? sql`${schema.user.aiCalls} + ${calls}` : calls })
    .where(eq(schema.user.id, user.id));
}
