import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { cleanSnippets, puzzles } from "@underhood/content/puzzles";
import type { CleanSnippet, Puzzle } from "@underhood/content/schema";
import { schema, uuidv7 } from "@underhood/db";
import { rankFor } from "@underhood/game";
import { avatarImageOf, avatarSeedOf } from "./avatar";
import { CHALLENGE_PARTICIPATION_XP, isBetter, missionRunScore, parseConfig, phaseOf, pickReviewSet, type ChallengeConfig, type ReviewConfig } from "./challenges";
import { db } from "./env";
import { xpEvent } from "./xp";

const W = schema.weeklyChallenges;
const E = schema.challengeEntries;
const U = schema.user;

export type ChallengeRow = typeof W.$inferSelect;
export type EntryRow = typeof E.$inferSelect;
export type EntryDetails = {
  /** A review run in progress: when the server started the clock. */
  run?: { startedAt: number } | null;
  /** The best run's per-item results (review) or the attempt id (missions). */
  best?: Record<string, unknown>;
  last?: Record<string, unknown>;
  xpAwarded?: boolean;
};

/** A challenge's config, parsed for its kind. Bad stored configs come back null (never thrown). */
export function configOf(c: Pick<ChallengeRow, "kind" | "config">): ChallengeConfig | null {
  const r = parseConfig(c.kind, c.config);
  return r.ok ? r.value : null;
}

/** What players may see of a challenge (no config secrets: the review seed stays here). */
export function publicChallenge(c: ChallengeRow) {
  const cfg = configOf(c);
  return {
    id: c.id,
    slug: c.slug,
    title: c.title,
    summary: c.summary,
    body: c.body,
    kind: c.kind,
    startsAt: +c.startsAt,
    endsAt: +c.endsAt,
    phase: phaseOf(c),
    missionId: cfg && cfg.kind !== "review" ? cfg.config.missionId : null,
    parMinutes: cfg?.kind === "speedrun" ? cfg.config.parMinutes : null,
    review: cfg?.kind === "review" ? { count: cfg.config.count, timeLimitSec: cfg.config.timeLimitSec, maxAttempts: cfg.config.maxAttempts } : null,
  };
}
export type PublicChallenge = ReturnType<typeof publicChallenge>;

export async function challengeBySlug(slug: string, opts: { published?: boolean } = {}) {
  const row = await db().query.weeklyChallenges.findFirst({ where: eq(W.slug, slug) });
  if (!row || (opts.published && row.status !== "published")) return null;
  return row;
}

/** The current challenge (live, published; the latest to start wins), upcoming and past ones. */
export async function challengeLists(now = Date.now()) {
  const rows = await db().select().from(W).where(eq(W.status, "published")).orderBy(desc(W.startsAt)).limit(60);
  const live = rows.filter((r) => phaseOf(r, now) === "live");
  const upcoming = rows.filter((r) => phaseOf(r, now) === "upcoming").reverse();
  const past = rows.filter((r) => phaseOf(r, now) === "ended").slice(0, 10);
  const winners = await topEntries(
    past.map((p) => p.id),
    3,
  );
  return {
    current: live[0] ? publicChallenge(live[0]) : null,
    alsoLive: live.slice(1).map(publicChallenge),
    upcoming: upcoming.map((u) => ({ slug: u.slug, title: u.title, startsAt: +u.startsAt })),
    past: past.map((p) => ({ ...publicChallenge(p), winners: winners.get(p.id) ?? [] })),
  };
}

export type StandingRow = { rank: number; userId: string; handle: string; avatarSeed: string; avatarImage: string | null; score: number; timeMs: number };

/** Hidden players (settings.leaderboardHidden) are left out, except for themselves. */
const visible = (viewerId: string | null) => sql`(coalesce(json_extract(u.settings, '$.leaderboardHidden'), 0) = 0 ${viewerId ? sql`or u.id = ${viewerId}` : sql``})`;

/** Top `n` scored entries for each challenge id, best first (one query, window function). */
export async function topEntries(challengeIds: string[], n: number, viewerId: string | null = null) {
  const out = new Map<string, StandingRow[]>();
  if (!challengeIds.length) return out;
  const rows = await db().all<{ challenge_id: string; user_id: string; handle: string | null; avatar_seed: string | null; image: string | null; avatar_source: string | null; score: number; time_ms: number; rn: number }>(sql`
    select * from (
      select e.challenge_id, e.user_id, u.handle, u.avatar_seed, u.image, json_extract(u.settings, '$.avatarSource') as avatar_source, e.score, e.time_ms,
        row_number() over (partition by e.challenge_id order by e.score desc, e.time_ms asc) as rn
      from challenge_entries e join user u on u.id = e.user_id
      where e.challenge_id in (${sql.join(
        challengeIds.map((id) => sql`${id}`),
        sql`, `,
      )}) and e.time_ms is not null and ${visible(viewerId)}
    ) where rn <= ${n}
    order by challenge_id, rn`);
  for (const r of rows) {
    const list = out.get(r.challenge_id) ?? [];
    list.push({ rank: r.rn, userId: r.user_id, handle: r.handle ?? "anonymous", avatarSeed: avatarSeedOf({ id: r.user_id, avatarSeed: r.avatar_seed }), avatarImage: avatarImageOf({ image: r.image, settings: { avatarSource: r.avatar_source ?? undefined } }), score: r.score, timeMs: r.time_ms });
    out.set(r.challenge_id, list);
  }
  return out;
}

/** Top 20 plus the viewer's own row (and rank) when they're outside it. */
export async function standings(challengeId: string, viewerId: string | null) {
  const top = (await topEntries([challengeId], 20, viewerId)).get(challengeId) ?? [];
  const [count] = await db()
    .select({ n: sql<number>`count(*)` })
    .from(E)
    .where(and(eq(E.challengeId, challengeId), sql`${E.timeMs} is not null`));
  let me: StandingRow | null = top.find((r) => r.userId === viewerId) ?? null;
  const entry = viewerId ? await entryOf(challengeId, viewerId) : null;
  if (!me && entry && entry.timeMs !== null) {
    const [r] = await db().all<{ ahead: number }>(sql`
      select count(*) as ahead from challenge_entries e join user u on u.id = e.user_id
      where e.challenge_id = ${challengeId} and e.time_ms is not null and ${visible(viewerId)}
        and (e.score > ${entry.score} or (e.score = ${entry.score} and e.time_ms < ${entry.timeMs}))`);
    const u = await db().query.user.findFirst({ where: eq(U.id, viewerId!), columns: { id: true, handle: true, avatarSeed: true, image: true, settings: true } });
    me = { rank: (r?.ahead ?? 0) + 1, userId: viewerId!, handle: u?.handle ?? "you", avatarSeed: avatarSeedOf(u ?? { id: viewerId! }), avatarImage: u ? avatarImageOf(u) : null, score: entry.score, timeMs: entry.timeMs };
  }
  return { top, me, entries: count?.n ?? 0, entry };
}

export async function entryOf(challengeId: string, userId: string) {
  return (await db().query.challengeEntries.findFirst({ where: and(eq(E.challengeId, challengeId), eq(E.userId, userId)) })) ?? null;
}

// ---------------------------------------------------------------- review sets

export type ReviewItem = { kind: "flawed"; puzzle: Puzzle } | { kind: "clean"; snippet: CleanSnippet };

export function reviewItems(cfg: ReviewConfig): ReviewItem[] {
  const flawed = puzzles;
  return pickReviewSet(cfg.seed, cfg.count, cfg.cleanCount, flawed, cleanSnippets).map((p) =>
    p.kind === "flawed" ? { kind: "flawed", puzzle: flawed[p.index]! } : { kind: "clean", snippet: cleanSnippets[p.index]! },
  );
}

/** Code only: never which snippets are flawed, where, or why (same as the Gauntlet). */
export const publicReviewItems = (items: ReviewItem[]) => items.map((it) => (it.kind === "flawed" ? { file: it.puzzle.file, code: it.puzzle.code } : { file: it.snippet.file, code: it.snippet.code }));

/** After the challenge ends: the full answers, for the challenge page. */
export const revealedReviewItems = (items: ReviewItem[]) =>
  items.map((it) =>
    it.kind === "flawed"
      ? { file: it.puzzle.file, code: it.puzzle.code, flawed: true, lines: it.puzzle.lines, category: it.puzzle.category, title: it.puzzle.title, why: it.puzzle.why }
      : { file: it.snippet.file, code: it.snippet.code, flawed: false, lines: [] as number[], category: null, title: null, why: null },
  );

// ---------------------------------------------------------------- scoring writes

/**
 * Writes for a scored result: the entry's best (if better), and once per challenge the
 * participation XP (ledger row + user.xp, in the same batch). `entry` is the row before this run.
 */
export function resultWrites(
  challengeId: string,
  user: { id: string; xp: number },
  entry: EntryRow | null,
  r: { score: number; timeMs: number; best: Record<string, unknown> },
  extra: { details?: EntryDetails; bumpAttempts?: boolean } = {},
) {
  const d = db();
  const now = new Date();
  const prev = (entry?.details ?? {}) as EntryDetails;
  const better = isBetter({ score: r.score, timeMs: r.timeMs }, entry ? { score: entry.score, timeMs: entry.timeMs } : null);
  const awardXp = !prev.xpAwarded;
  const details: EntryDetails = { ...prev, ...extra.details, ...(better ? { best: r.best } : {}), ...(awardXp ? { xpAwarded: true } : {}) };
  const writes: any[] = [];
  if (!entry) {
    writes.push(d.insert(E).values({ id: uuidv7(), challengeId, userId: user.id, score: r.score, timeMs: r.timeMs, attempts: 1, details, updatedAt: now }).onConflictDoNothing());
  } else {
    writes.push(
      d
        .update(E)
        .set({
          ...(better ? { score: r.score, timeMs: r.timeMs } : {}),
          ...(extra.bumpAttempts ? { attempts: sql`${E.attempts} + 1` } : {}),
          details,
          updatedAt: now,
        })
        .where(eq(E.id, entry.id)),
    );
  }
  if (awardXp) {
    const xp = user.xp + CHALLENGE_PARTICIPATION_XP;
    writes.push(d.update(U).set({ xp: sql`${U.xp} + ${CHALLENGE_PARTICIPATION_XP}`, rank: rankFor(xp) }).where(eq(U.id, user.id)));
    writes.push(xpEvent(user.id, CHALLENGE_PARTICIPATION_XP, "challenge", challengeId));
  }
  return { writes, better, xpGain: awardXp ? CHALLENGE_PARTICIPATION_XP : 0 };
}

/**
 * Hook from the mission completion route: a finished run counts for every live, published
 * mission or speedrun challenge on that mission. Never throws (a challenge bug must not break
 * mission completion).
 */
export async function recordMissionRun(
  userId: string,
  run: { id: string; missionId: string; createdAt: Date; completedAt: Date; totalScore: number; status: string },
) {
  try {
    const now = run.completedAt.getTime();
    const live = await db()
      .select()
      .from(W)
      .where(and(eq(W.status, "published"), inArray(W.kind, ["mission", "speedrun"]), sql`${W.startsAt} <= ${now}`, sql`${W.endsAt} >= ${now}`));
    if (!live.length) return [];
    const user = await db().query.user.findFirst({ where: eq(U.id, userId), columns: { id: true, xp: true } });
    if (!user) return [];
    const counted: string[] = [];
    for (const c of live) {
      const cfg = configOf(c);
      if (!cfg) continue;
      const s = missionRunScore({ ...cfg, startsAt: +c.startsAt, endsAt: +c.endsAt }, { ...run, createdAt: +run.createdAt, completedAt: now });
      if (!s) continue;
      const entry = await entryOf(c.id, userId);
      const { writes, xpGain } = resultWrites(c.id, user, entry, { ...s, best: { attemptId: run.id, status: run.status, totalScore: run.totalScore } }, { bumpAttempts: true });
      await db().batch(writes as [any, ...any[]]);
      user.xp += xpGain;
      counted.push(c.slug);
    }
    return counted;
  } catch (e) {
    console.error("[challenges] mission hook failed", e instanceof Error ? e.message : e);
    return [];
  }
}

/** Entries for the admin page, best first. */
export async function adminEntries(challengeId: string) {
  return db()
    .select({ userId: E.userId, handle: U.handle, email: U.email, avatarSeed: U.avatarSeed, image: U.image, settings: U.settings, score: E.score, timeMs: E.timeMs, attempts: E.attempts, updatedAt: E.updatedAt })
    .from(E)
    .innerJoin(U, eq(U.id, E.userId))
    .where(eq(E.challengeId, challengeId))
    .orderBy(desc(E.score), asc(sql`coalesce(${E.timeMs}, 9e15)`))
    .limit(200);
}
