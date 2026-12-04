/**
 * One run of a bulk email (challenge announcements), as a pure function over its storage so it
 * can be tested without D1 or Resend. The D1 and Resend sides are in lib/challenge-email.ts.
 *
 * Claim, then send: each recipient's email_sends row is inserted (status "sent") BEFORE the email
 * goes out, with ON CONFLICT DO NOTHING; only rows this run actually inserted are sent. So two
 * runs at once (the cron and an admin's "Send now") never send to the same player, and a rerun
 * after a crash resumes from where it stopped. A failed send flips its row to "failed". If the
 * Worker dies between claim and send, that player gets nothing rather than two emails.
 */
export interface BatchStore<R extends { userId: string }> {
  /** Eligible recipients with no email_sends row yet, at most `limit`. */
  pending(limit: number): Promise<R[]>;
  /** Inserts rows for these users; returns the ids actually inserted (not already there). */
  claim(userIds: string[]): Promise<string[]>;
  /** Sends to all of them at once (Resend's batch endpoint). Throws if the batch failed. */
  send(recipients: R[]): Promise<void>;
  markFailed(userIds: string[]): Promise<void>;
}

export async function runEmailBatch<R extends { userId: string }>(store: BatchStore<R>, limit: number) {
  if (limit <= 0) return { candidates: 0, claimed: 0, sent: 0, failed: 0 };
  const candidates = await store.pending(limit);
  if (!candidates.length) return { candidates: 0, claimed: 0, sent: 0, failed: 0 };
  const ids = new Set(await store.claim(candidates.map((c) => c.userId)));
  const mine = candidates.filter((c) => ids.has(c.userId));
  if (!mine.length) return { candidates: candidates.length, claimed: 0, sent: 0, failed: 0 };
  try {
    await store.send(mine);
    return { candidates: candidates.length, claimed: mine.length, sent: mine.length, failed: 0 };
  } catch (e) {
    console.error("[email-batch] send failed", e instanceof Error ? e.message : e);
    await store.markFailed(mine.map((m) => m.userId));
    return { candidates: candidates.length, claimed: mine.length, sent: 0, failed: mine.length };
  }
}

/** How many a run may send: the per-run cap, and what is left of the day's budget. */
export const runLimit = (perRun: number, perDay: number, sentToday: number) => Math.max(0, Math.min(perRun, perDay - sentToday));
