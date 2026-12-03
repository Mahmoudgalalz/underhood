import "server-only";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { schema } from "@underhood/db";
import { getFlaw, getMission } from "./content";
import { db } from "./env";
import { error } from "./http";
import type { SessionUser } from "./session";

const C = schema.consequences;
const A = schema.attempts;
const SUSPECTS = 5;
const MIN_SUSPECTS = 4;

export async function ownIncident(user: SessionUser, id: string) {
  const c = await db().query.consequences.findFirst({ where: and(eq(C.id, id), eq(C.userId, user.id)) });
  if (!c || c.status === "scheduled") return error(404, "not_found", "No such incident.");
  return c;
}

/**
 * The trace screen's data: what production saw, and the player's last five shipped patches,
 * approved or rejected (rejected ones are decoys), topped up with hand-written shifts so there
 * are at least four to choose from once the history allows. The culprit is always among them, in its natural place by
 * date; nothing marks it.
 */
export async function incidentView(user: SessionUser, c: typeof schema.consequences.$inferSelect) {
  const flaw = getFlaw(c.flawId)!;
  const cols = { id: A.id, missionId: A.missionId, variant: A.patchVariantId, completedAt: A.completedAt };
  const recent = await db()
    .select(cols)
    .from(A)
    .where(and(eq(A.userId, user.id), isNotNull(A.completedAt)))
    .orderBy(desc(A.completedAt))
    .limit(SUSPECTS * 3);
  // Patches Echo wrote come first; hand-written shifts (no patch) fill in so there are at least
  // MIN_SUSPECTS when the history allows.
  const withPatch = recent.filter((r) => r.variant).slice(0, SUSPECTS);
  const fill = recent.filter((r) => !r.variant).slice(0, Math.max(0, MIN_SUSPECTS - withPatch.length));
  let list = [...withPatch, ...fill];
  if (!list.some((r) => r.id === c.attemptId)) {
    const culprit = await db().select(cols).from(A).where(eq(A.id, c.attemptId));
    list = [...list.slice(0, SUSPECTS - 1), ...culprit];
  }
  list.sort((x, y) => +(y.completedAt ?? 0) - +(x.completedAt ?? 0));
  const suspects = list.map((r) => {
    const m = getMission(r.missionId)!;
    const v = m.patchVariants.find((x) => x.id === r.variant);
    return { attemptId: r.id, missionId: m.id, title: m.title, completedAt: r.completedAt, before: m.starterFiles, after: (m.type === "outage" ? v?.delivered : undefined) ?? v?.files ?? (m.type === "manual" ? m.solutionFiles : {}) };
  });
  const resolved = c.status === "traced" || c.status === "missed";
  return {
    id: c.id,
    status: c.status,
    firedAt: c.firedAt,
    symptom: flaw.incident ?? "Something you approved failed in production.",
    suspects,
    // Revealed only once the trace is done.
    answer: resolved ? answerOf(c) : null,
  };
}

export function answerOf(c: typeof schema.consequences.$inferSelect) {
  const flaw = getFlaw(c.flawId)!;
  return { attemptId: c.attemptId, flaw: { category: flaw.category, title: flaw.title, explanation: flaw.explanation } };
}
