import "server-only";
import { schema, uuidv7 } from "@underhood/db";
import { db } from "./env";

export type XpSource = "mission" | "guest-import" | "incident" | "daily" | "gauntlet" | "challenge" | "exam" | "other";

/**
 * The ledger row for an XP change. Batch it with the `user.xp` update that applies the change
 * (db().batch([...])) so the two never disagree. Leaderboards for a time window sum these rows.
 */
export function xpEvent(userId: string, amount: number, source: XpSource, refId?: string | null) {
  return db().insert(schema.xpEvents).values({ id: uuidv7(), userId, amount, source, refId: refId ?? null });
}
