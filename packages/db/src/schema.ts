/**
 * D1 schema. Only per-user data lives here; districts, missions, flaws, patch variants and
 * licenses are content (see packages/content) and are referenced by string id.
 * Timestamps are integer Unix ms. Row ids are UUIDv7 text.
 */
import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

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
    settings: text("settings", { mode: "json" }).$type<{ reducedMotion?: boolean; sound?: boolean; echoSpeed?: number }>(),
  },
  (t) => [uniqueIndex("user_handle_idx").on(t.handle)],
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
    phase: text("phase", { enum: ["brief", "generate", "review", "deploy", "own", "done"] }).notNull().default("brief"),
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
    createdAt: ts("created_at").notNull().default(now),
    completedAt: ts("completed_at"),
  },
  (t) => [index("attempts_user_mission_idx").on(t.userId, t.missionId)],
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
  },
  (t) => [index("consequences_user_status_idx").on(t.userId, t.status)],
);

export const guestImports = sqliteTable("guest_imports", {
  guestId: text("guest_id").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  snapshot: text("snapshot", { mode: "json" }).notNull(),
  createdAt: ts("created_at").notNull().default(now),
});

export const waitlist = sqliteTable("waitlist", {
  email: text("email").primaryKey(),
  createdAt: ts("created_at").notNull().default(now),
});
