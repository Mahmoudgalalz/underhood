/**
 * D1 schema. Only per-user data lives here; districts, missions, flaws, patch variants and
 * licenses are content (see packages/content) and are referenced by string id.
 * Timestamps are integer Unix ms. Row ids are UUIDv7 text.
 */
import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/** Per-user preferences (Settings screen). */
export type UserSettings = {
  reducedMotion?: boolean;
  sound?: boolean;
  echoSpeed?: number;
  /** Hide countdowns in timed modes (Daily Diff, Gauntlet). */
  timersOff?: boolean;
  /** Opt-in: one email when an incident fires in the player's city. */
  incidentEmail?: boolean;
  /** Opt-in: the weekly on-call digest. */
  onCallEmail?: boolean;
  /** Monaco's screen-reader mode (accessibilitySupport "on"). */
  screenReader?: boolean;
  /** The 5-question learning check, before mission 1 and after mission 8. Score is 0-5. */
  learningCheck?: { pre?: { score: number; at: number }; post?: { score: number; at: number } };
  /** Weekly on-call traces (apps/web/lib/oncall.ts): running totals and the last week answered (YYYYWW). */
  onCall?: { correct: number; total: number; week: number };
  /** The week (YYYYWW) the last on-call digest email went out, so each player gets at most one a week. */
  onCallSent?: number;
  /** Leave the player off public leaderboards (they still see their own rank). */
  leaderboardHidden?: boolean;
  /** Weekly challenge announcement emails. On unless set to false; every email links to turn it off. */
  challengeEmail?: boolean;
  /** Which picture to show: the GitHub photo (default when there is one) or the generated avatar. */
  avatarSource?: "github" | "generated";
  /** Show the GitHub name, bio, location and site on the public profile. On unless set to false. */
  showGithub?: boolean;
};

/** Public GitHub profile fields, refreshed from api.github.com/user on each GitHub sign-in. */
export type GithubProfile = { login: string; name: string | null; bio: string | null; location: string | null; blog: string | null; syncedAt: number };

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;
const ts = (name: string) => integer(name, { mode: "timestamp_ms" });

// ---- Better Auth core tables (user has Underhood extra fields) ----
export const user = sqliteTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull().default(""),
    email: text("email").notNull().unique(),
    emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
    image: text("image"),
    createdAt: ts("created_at").notNull().default(now),
    updatedAt: ts("updated_at").notNull().default(now),
    // Underhood fields
    handle: text("handle"),
    xp: integer("xp").notNull().default(0),
    rank: text("rank", { enum: ["intern", "builder", "reviewer", "architect", "steward"] }).notNull().default("intern"),
    completedCount: integer("completed_count").notNull().default(0),
    aiUsage: text("ai_usage", { enum: ["daily", "sometimes", "rarely"] }),
    settings: text("settings", { mode: "json" }).$type<UserSettings>(),
    // Claude call cap (DAILY_CAP in apps/web/lib/grader.ts): the day (YYYYMMDD) and the count used that day.
    aiDay: integer("ai_day").notNull().default(0),
    aiCalls: integer("ai_calls").notNull().default(0),
    /** Seed for the generated avatar (apps/web/lib/avatar.ts). Null: derived from the user id. */
    avatarSeed: text("avatar_seed"),
    /** Set from GitHub on sign-in (lib/github.ts); null for email-only accounts. */
    github: text("github", { mode: "json" }).$type<GithubProfile>(),
    /** "admin" opens /admin (analytics, weekly challenges). Also granted by the ADMIN_EMAILS var. */
    role: text("role", { enum: ["player", "admin"] }).notNull().default("player"),
  },
  // user_xp_idx: the all-time leaderboard walks it in order and counts players above a score.
  (t) => [uniqueIndex("user_handle_idx").on(t.handle), index("user_xp_idx").on(t.xp)],
);

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: ts("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: ts("created_at").notNull().default(now),
    updatedAt: ts("updated_at").notNull().default(now),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: ts("access_token_expires_at"),
    refreshTokenExpiresAt: ts("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: ts("created_at").notNull().default(now),
    updatedAt: ts("updated_at").notNull().default(now),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: ts("expires_at").notNull(),
    createdAt: ts("created_at").notNull().default(now),
    updatedAt: ts("updated_at").notNull().default(now),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

// ---- Game tables ----
export const attempts = sqliteTable(
  "attempts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    missionId: text("mission_id").notNull(),
    phase: text("phase", { enum: ["brief", "generate", "verify", "review", "deploy", "own", "done"] }).notNull().default("brief"),
    brief: text("brief", { mode: "json" }).$type<{ goal: string; constraints: string; edgeCases: string; doneWhen: string }>(),
    briefScore: integer("brief_score"),
    patchVariantId: text("patch_variant_id"),
    verdict: text("verdict", { enum: ["approve", "reject"] }),
    flaggedLines: text("flagged_lines", { mode: "json" }).$type<number[]>(),
    rejectCategory: text("reject_category"),
    testsPassed: integer("tests_passed", { mode: "boolean" }),
    ownershipScore: integer("ownership_score"),
    energyUsed: integer("energy_used").notNull().default(0),
    totalScore: integer("total_score"),
    status: text("status", { enum: ["in_progress", "passed", "mastered", "failed"] }).notNull().default("in_progress"),
    postmortem: integer("postmortem", { mode: "boolean" }).notNull().default(false),
    testResults: text("test_results", { mode: "json" }).$type<{ name: string; status: "pass" | "fail" }[]>(),
    answers: text("answers", { mode: "json" }).$type<unknown[]>(),
    breakdown: text("breakdown", { mode: "json" }).$type<Record<string, unknown>>(),
    /** "guest" when merged from a guest snapshot. */
    source: text("source", { enum: ["api", "guest"] }).notNull().default("api"),
    /** Earlier patches in this run (a Reject followed by a re-brief): variant, brief score, review. */
    history: text("history", { mode: "json" }).$type<{ variantId: string; briefScore: number | null; review: unknown }[]>(),
    /** Hunt missions: the player's verdict on each of Echo's claims. */
    verify: text("verify", { mode: "json" }).$type<{ id: string; real: boolean }[]>(),
    /** "Prove it with a test": did the player's test fail on Echo's patch and pass on what shipped. */
    proof: text("proof", { mode: "json" }).$type<{ failsOnPatch: boolean; passesOnShipped: boolean; valid: boolean }>(),
    /** False when the run was served a patch variant the player had already seen (no Mastered). */
    fresh: integer("fresh", { mode: "boolean" }).notNull().default(true),
    /**
     * What Deploy shipped, from the hidden detectors: the flaws still in the code and how many
     * checks passed. Drives incidents and the Outage "finish" score; never shown before they fire.
     */
    shipped: text("shipped", { mode: "json" }).$type<{ flaws: string[]; checksPassed: number; checksTotal: number; eventCapHit?: boolean }>(),
    createdAt: ts("created_at").notNull().default(now),
    completedAt: ts("completed_at"),
  },
  (t) => [index("attempts_user_mission_idx").on(t.userId, t.missionId), index("attempts_user_completed_idx").on(t.userId, t.completedAt)],
);

export const userLicenses = sqliteTable(
  "user_licenses",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    licenseId: text("license_id").notNull(),
    state: text("state", { enum: ["earned", "delegated"] }).notNull(),
    earnedAt: ts("earned_at").notNull().default(now),
  },
  (t) => [primaryKey({ columns: [t.userId, t.licenseId] }), index("user_licenses_user_idx").on(t.userId)],
);

export const consequences = sqliteTable(
  "consequences",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    attemptId: text("attempt_id").notNull().references(() => attempts.id, { onDelete: "cascade" }),
    flawId: text("flaw_id").notNull(),
    fireAfterCompletions: integer("fire_after_completions").notNull(),
    status: text("status", { enum: ["scheduled", "fired", "traced", "missed"] }).notNull().default("scheduled"),
    firedAt: ts("fired_at"),
    resolvedAt: ts("resolved_at"),
    /** The player's written postmortem after the trace, graded by rubric. */
    postmortem: text("postmortem", { mode: "json" }).$type<{ text: string; score: number; items: { label: string; covered: boolean; note?: string }[] }>(),
    /** When the opt-in incident email went out. */
    notifiedAt: ts("notified_at"),
  },
  (t) => [index("consequences_user_status_idx").on(t.userId, t.status)],
);

export const guestImports = sqliteTable("guest_imports", {
  guestId: text("guest_id").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  /** Set for the email flow, so the link can be opened on another device and still merge. */
  email: text("email"),
  snapshot: text("snapshot", { mode: "json" }).notNull(),
  createdAt: ts("created_at").notNull().default(now),
});

export const waitlist = sqliteTable("waitlist", {
  email: text("email").primaryKey(),
  teamSize: text("team_size", { enum: ["1", "2-10", "11-50", "51-200", "200+"] }),
  role: text("role", { enum: ["manager", "lead", "developer", "educator", "other"] }),
  createdAt: ts("created_at").notNull().default(now),
});

/** "Next district opens" waitlist, one row per email and district. */
export const districtWaitlist = sqliteTable(
  "district_waitlist",
  {
    email: text("email").notNull(),
    districtId: text("district_id").notNull(),
    createdAt: ts("created_at").notNull().default(now),
  },
  (t) => [primaryKey({ columns: [t.email, t.districtId] })],
);

// ---- Progression: badges, certificates, daily and timed modes ----
export const userBadges = sqliteTable(
  "user_badges",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    badgeId: text("badge_id").notNull(),
    earnedAt: ts("earned_at").notNull().default(now),
    /** What earned it (attempt id, counts), for the badge page. */
    evidence: text("evidence", { mode: "json" }).$type<Record<string, unknown>>(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.badgeId] }), index("user_badges_badge_idx").on(t.badgeId)],
);

/** District certificates. `id` is the public credential id, e.g. UH-LOOP-2026-7F3K. */
export const certificates = sqliteTable(
  "certificates",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    districtId: text("district_id").notNull(),
    score: integer("score").notNull(),
    scoreBand: text("score_band", { enum: ["pass", "merit", "distinction"] }).notNull(),
    issuedAt: ts("issued_at").notNull().default(now),
    revokedAt: ts("revoked_at"),
    revokedReason: text("revoked_reason"),
  },
  (t) => [index("certificates_user_idx").on(t.userId)],
);

/** Certification exams: one every 7 days per district, server-scored from a seeded set. */
export const examAttempts = sqliteTable(
  "exam_attempts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    districtId: text("district_id").notNull(),
    seed: text("seed").notNull(),
    startedAt: ts("started_at").notNull().default(now),
    submittedAt: ts("submitted_at"),
    score: integer("score"),
    passed: integer("passed", { mode: "boolean" }),
    answers: text("answers", { mode: "json" }).$type<unknown>(),
  },
  (t) => [index("exam_attempts_user_idx").on(t.userId, t.districtId, t.startedAt)],
);

/** Daily Diff results for signed-in players (guests keep theirs in localStorage). `day` is YYYYMMDD UTC. */
export const dailyResults = sqliteTable(
  "daily_results",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    day: integer("day").notNull(),
    tries: integer("tries").notNull(),
    correct: integer("correct", { mode: "boolean" }).notNull(),
    categoryCorrect: integer("category_correct", { mode: "boolean" }).notNull(),
    createdAt: ts("created_at").notNull().default(now),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

/** Review Gauntlet runs. Scored on the server from verdicts; `week` is the ISO week as YYYYWW. */
export const gauntletRuns = sqliteTable(
  "gauntlet_runs",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    week: integer("week").notNull(),
    seed: text("seed").notNull(),
    startedAt: ts("started_at").notNull().default(now),
    finishedAt: ts("finished_at"),
    correct: integer("correct"),
    ms: integer("ms"),
  },
  (t) => [index("gauntlet_week_idx").on(t.week, t.correct), index("gauntlet_user_idx").on(t.userId, t.startedAt)],
);

/** Order drills: running totals per player, server-checked. */
export const drillStats = sqliteTable("drill_stats", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  correct: integer("correct").notNull().default(0),
  total: integer("total").notNull().default(0),
  streak: integer("streak").notNull().default(0),
  updatedAt: ts("updated_at").notNull().default(now),
});

/** "Report a problem": free text plus where it happened. */
export const reports = sqliteTable("reports", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  attemptId: text("attempt_id"),
  page: text("page").notNull(),
  text: text("text").notNull(),
  createdAt: ts("created_at").notNull().default(now),
});

/** Hour-window limits for magic links (3 per email, 10 per IP). The Rate Limiting binding only does 10/60 s windows. */
export const authRate = sqliteTable(
  "auth_rate",
  {
    key: text("key").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("auth_rate_key_idx").on(t.key, t.createdAt)],
);

// ---- Leaderboards, weekly challenges, admin ----

/**
 * Every XP change, so leaderboards can rank by a time window (this week) and not only by the
 * running total on `user.xp`. `source`: mission, daily, gauntlet, challenge, incident (negative),
 * exam, other. `refId`: the attempt, run or challenge it came from.
 */
export const xpEvents = sqliteTable(
  "xp_events",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull(),
    source: text("source").notNull(),
    refId: text("ref_id"),
    createdAt: ts("created_at").notNull().default(now),
  },
  (t) => [index("xp_events_created_idx").on(t.createdAt), index("xp_events_user_idx").on(t.userId, t.createdAt)],
);

/** A weekly challenge, written by an admin. `config` depends on `kind` (see apps/web/lib/challenges.ts). */
export const weeklyChallenges = sqliteTable(
  "weekly_challenges",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    /** One line for cards and the email subject. */
    summary: text("summary").notNull(),
    /** Markdown-ish body shown on the challenge page and in the announcement email. */
    body: text("body").notNull().default(""),
    kind: text("kind", { enum: ["review", "mission", "speedrun"] }).notNull(),
    config: text("config", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at").notNull(),
    status: text("status", { enum: ["draft", "published", "archived"] }).notNull().default("draft"),
    /** Set once the announcement email run has been started; sends are tracked in email_sends. */
    announcedAt: ts("announced_at"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().default(now),
    updatedAt: ts("updated_at").notNull().default(now),
  },
  (t) => [uniqueIndex("weekly_challenges_slug_idx").on(t.slug), index("weekly_challenges_window_idx").on(t.status, t.startsAt)],
);

/** One row per player per challenge: their best score so far. */
export const challengeEntries = sqliteTable(
  "challenge_entries",
  {
    id: text("id").primaryKey(),
    challengeId: text("challenge_id").notNull().references(() => weeklyChallenges.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    score: integer("score").notNull().default(0),
    /** Lower wins ties (ms taken, for speedruns and timed reviews). */
    timeMs: integer("time_ms"),
    attempts: integer("attempts").notNull().default(0),
    details: text("details", { mode: "json" }).$type<Record<string, unknown>>(),
    createdAt: ts("created_at").notNull().default(now),
    updatedAt: ts("updated_at").notNull().default(now),
  },
  (t) => [uniqueIndex("challenge_entries_user_idx").on(t.challengeId, t.userId), index("challenge_entries_rank_idx").on(t.challengeId, t.score)],
);

/** Bulk emails sent (one row per player per email), so a resumed run never sends twice. */
export const emailSends = sqliteTable(
  "email_sends",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    /** e.g. "challenge-announce" */
    kind: text("kind").notNull(),
    refId: text("ref_id").notNull(),
    status: text("status", { enum: ["sent", "failed", "skipped"] }).notNull().default("sent"),
    sentAt: ts("sent_at").notNull().default(now),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind, t.refId] }), index("email_sends_ref_idx").on(t.kind, t.refId)],
);
