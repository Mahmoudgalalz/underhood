/**
 * Badge rules, evaluated from a player's server-held state. Pure: no D1, no request context, so
 * it can run in tests and scripts. The loader and the writes live in lib/badges.ts.
 */
import { badges, type Badge } from "@underhood/content/badges";
import { getMission, licenses, missions } from "@underhood/content/server";
import { ENERGY, GATES, gatedRank, RANK_LEVELS, type Rank, type RankGates } from "@underhood/game";

export type Status = "in_progress" | "passed" | "mastered" | "failed";
export interface BadgeState {
  user: { xp: number; rank: Rank; handle: string | null };
  attempts: {
    id: string;
    missionId: string;
    status: Status;
    verdict: "approve" | "reject" | null;
    variantId: string | null;
    rejectCategory: string | null;
    briefScore: number | null;
    energyUsed: number;
    breakdown: unknown;
    verify: unknown;
    source: "api" | "guest";
    completedAt: number;
  }[];
  consequences: { status: string; resolvedAt: number | null }[];
  licenses: string[];
  owned: Set<string>;
  daily: { day: number; correct: boolean; at: number }[];
  gauntlet: { correct: number; ms: number }[];
  drillStreak: number;
  certificates: string[];
}

// ---- Evaluation ----
const STATUS_ORDER: Record<Status, number> = { in_progress: 0, failed: 1, passed: 2, mastered: 3 };
const RANK_ORDER = RANK_LEVELS.map((r) => r.rank);

function variantOf(missionId: string, variantId: string | null) {
  if (!variantId) return undefined;
  return getMission(missionId)?.patchVariants.find((v) => v.id === variantId);
}
/** Approving a clean patch or rejecting a flawed one. Null when there was no verdict. */
function verdictCorrect(a: BadgeState["attempts"][number]): boolean | null {
  const v = variantOf(a.missionId, a.variantId);
  if (!a.verdict || !v) return null;
  return (a.verdict === "reject") === v.flaws.length > 0;
}

/** Every verdict in time order: mission reviews and Daily Diffs. */
function verdicts(s: BadgeState): boolean[] {
  const list: { at: number; ok: boolean }[] = [];
  for (const a of s.attempts) {
    const ok = verdictCorrect(a);
    if (ok !== null) list.push({ at: a.completedAt, ok });
  }
  for (const r of s.daily) list.push({ at: r.at, ok: r.correct });
  return list.sort((x, y) => x.at - y.at).map((x) => x.ok);
}

/** YYYYMMDD -> days since epoch (UTC). */
function dayNumber(day: number) {
  const y = Math.floor(day / 10000);
  const m = Math.floor((day % 10000) / 100);
  return Math.floor(Date.UTC(y, m - 1, day % 100) / 86_400_000);
}
const monthOf = (dayNum: number) => {
  const d = new Date(dayNum * 86_400_000);
  return d.getUTCFullYear() * 100 + d.getUTCMonth() + 1;
};

/** Longest Daily Diff streak in played days; missed days use freezes, at most `perMonth` per calendar month. */
export function longestDailyStreak(days: number[], perMonth: number): number {
  const nums = [...new Set(days.map(dayNumber))].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let used = new Map<number, number>();
  let prev = -Infinity;
  for (const n of nums) {
    let ok = run > 0;
    if (ok) {
      const tentative = new Map(used);
      for (let missed = prev + 1; missed < n && ok; missed++) {
        const m = monthOf(missed);
        const c = (tentative.get(m) ?? 0) + 1;
        if (c > perMonth) ok = false;
        else tentative.set(m, c);
      }
      if (ok) used = tentative;
    }
    if (ok) run++;
    else {
      run = 1;
      used = new Map();
    }
    prev = n;
    best = Math.max(best, run);
  }
  return best;
}

/** Longest run of correct Daily Diffs on consecutive days. */
function longestCorrectDays(daily: BadgeState["daily"]): number {
  const rows = daily.map((r) => ({ n: dayNumber(r.day), ok: r.correct })).sort((a, b) => a.n - b.n);
  let best = 0;
  let run = 0;
  let prev = -Infinity;
  for (const r of rows) {
    run = r.ok ? (r.n === prev + 1 ? run + 1 : 1) : 0;
    prev = r.n;
    best = Math.max(best, run);
  }
  return best;
}

function longestTrue(xs: boolean[]): number {
  let best = 0;
  let run = 0;
  for (const x of xs) {
    run = x ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** The gates in levels.ts, from server-held state. */
export function rankGates(s: BadgeState): RankGates {
  const last = verdicts(s).slice(-GATES.reviewWindow);
  const reviewAccuracy = last.length >= GATES.minVerdicts ? last.filter(Boolean).length / last.length : null;
  const done = s.attempts.map((a) => a.completedAt).sort((a, b) => b - a);
  const windowStart = done.length >= GATES.steward.incidentWindow ? done[GATES.steward.incidentWindow - 1]! : -Infinity;
  const missedIncidentRecently = s.consequences.some((c) => c.status === "missed" && (c.resolvedAt ?? Infinity) >= windowStart);
  return { certificates: s.certificates.length, reviewAccuracy, missedIncidentRecently };
}

type Evidence = Record<string, unknown>;

function evaluate(b: Badge, s: BadgeState, rank: Rank): Evidence | null {
  // Anti-cheat: Distinction and Legend count only server-scored events (no guest imports), and the
  // guest-played intro mission is left out of "finish the district" checks.
  const serverOnly = b.tier === "distinction" || b.tier === "legend";
  const atts = serverOnly ? s.attempts.filter((a) => a.source !== "guest") : s.attempts;
  const best = new Map<string, Status>();
  for (const a of atts) if (STATUS_ORDER[a.status] > STATUS_ORDER[best.get(a.missionId) ?? "in_progress"]) best.set(a.missionId, a.status);
  const districtMissions = (district: string) => missions.filter((m) => m.district === district && !(serverOnly && m.sortOrder === 0));
  const cleared = (district: string, status: "passed" | "mastered") => {
    const list = districtMissions(district);
    return list.length > 0 && list.every((m) => STATUS_ORDER[best.get(m.id) ?? "in_progress"] >= STATUS_ORDER[status]);
  };
  const r = b.rule;
  switch (r.id) {
    case "mission_completed": {
      const st = best.get(r.params.mission);
      return st && STATUS_ORDER[st] >= STATUS_ORDER[r.params.status] ? { mission: r.params.mission } : null;
    }
    case "district_cleared":
      return cleared(r.params.district, r.params.status) ? { district: r.params.district } : null;
    case "no_flawed_approval": {
      if (!cleared(r.params.district, "passed")) return null;
      const ids = new Set<string>(missions.filter((m) => m.district === r.params.district).map((m) => m.id));
      // Every attempt counts here, guest or not: one flawed approval anywhere in the district rules it out.
      const shipped = s.attempts.some((a) => ids.has(a.missionId) && a.verdict === "approve" && (variantOf(a.missionId, a.variantId)?.flaws.length ?? 0) > 0);
      return shipped ? null : { district: r.params.district };
    }
    case "lean_echo": {
      if (!cleared(r.params.district, "passed")) return null;
      // The run that first finished each Echo mission; generating the patch is required, so only
      // "Ask why" and hints count against the budget.
      const echo = districtMissions(r.params.district).filter((m) => m.type !== "manual");
      if (!echo.length) return null;
      let spent = 0;
      for (const m of echo) {
        const first = atts
          .filter((a) => a.missionId === m.id && (a.status === "passed" || a.status === "mastered"))
          .sort((a, b) => a.completedAt - b.completedAt)[0];
        if (!first) return null;
        spent += Math.max(0, first.energyUsed - ENERGY.generate);
      }
      const share = spent / (echo.length * (ENERGY.start - ENERGY.generate));
      return share < r.params.maxShare ? { share: Math.round(share * 1000) / 1000 } : null;
    }
    case "incidents_traced": {
      const n = s.consequences.filter((c) => c.status === "traced").length;
      return n >= r.params.count ? { traced: n } : null;
    }
    case "licenses": {
      if (r.params.district) {
        const need = licenses.filter((l) => l.district === r.params.district).map((l) => l.id);
        return need.length && need.every((id) => s.licenses.includes(id)) ? { district: r.params.district } : null;
      }
      return s.licenses.length >= (r.params.count ?? 1) ? { licenses: s.licenses.length } : null;
    }
    case "verdict_run": {
      const run = longestTrue(verdicts({ ...s, attempts: atts }));
      return run >= r.params.count ? { run } : null;
    }
    case "clean_approvals": {
      const n = atts.filter((a) => a.verdict === "approve" && variantOf(a.missionId, a.variantId)?.flaws.length === 0).length;
      return n >= r.params.count ? { approvals: n } : null;
    }
    case "brief_score": {
      const ms = new Set(atts.filter((a) => (a.briefScore ?? -1) >= r.params.min).map((a) => a.missionId));
      return ms.size >= r.params.count ? { missions: ms.size } : null;
    }
    case "daily_correct_run": {
      const run = longestCorrectDays(s.daily);
      return run >= r.params.count ? { run } : null;
    }
    case "daily_streak": {
      const run = longestDailyStreak(s.daily.map((d) => d.day), r.params.freezesPerMonth);
      return run >= r.params.days ? { days: run } : null;
    }
    case "drill_streak":
      return s.drillStreak >= r.params.count ? { streak: s.drillStreak } : null;
    case "gauntlet": {
      const run = s.gauntlet.filter((g) => g.correct >= r.params.correct && g.ms < r.params.maxMs).sort((a, b) => a.ms - b.ms)[0];
      return run ? { correct: run.correct, ms: run.ms } : null;
    }
    case "certificates":
      return s.certificates.length >= r.params.count ? { certificates: s.certificates } : null;
    case "rank":
      return RANK_ORDER.indexOf(rank) >= RANK_ORDER.indexOf(r.params.rank) ? { rank } : null;
    case "hunt_claims": {
      const hunts = missions.filter((m) => m.type === "hunt");
      if (!hunts.length) return null;
      const proof: string[] = [];
      for (const m of hunts) {
        const hit = atts.find((a) => {
          if (a.missionId !== m.id || (a.status !== "passed" && a.status !== "mastered")) return false;
          const v = variantOf(a.missionId, a.variantId) as { flaws: string[]; claims?: { id: string; real: boolean }[] } | undefined;
          if (!v) return false;
          const claims = Array.isArray(v.claims) ? v.claims : null;
          if (claims) {
            const fake = claims.filter((c) => c && c.real === false);
            if (!fake.length) return false;
            const answers = Array.isArray(a.verify) ? (a.verify as { id?: unknown; real?: unknown }[]) : [];
            return fake.every((c) => answers.some((x) => x && x.id === c.id && x.real === false));
          }
          // Hunt variants without claims yet: rejecting a fake-API patch as "wrong-api" catches it.
          const fakeApi = v.flaws.some((f) => f === "fake-api");
          return fakeApi && a.verdict === "reject" && a.rejectCategory === "wrong-api";
        });
        if (!hit) return null;
        proof.push(hit.id);
      }
      return { attempts: proof };
    }
    case "event_cap_fixed": {
      // Set by the deploy step when the sandbox trace hit MAX_EVENTS: attempts.breakdown.eventCapHit.
      const capped = s.attempts.filter((a) => (a.breakdown as { eventCapHit?: unknown } | null)?.eventCapHit === true);
      const fixed = capped.find((c) => s.attempts.some((a) => a.missionId === c.missionId && a.completedAt >= c.completedAt && (a.status === "passed" || a.status === "mastered")));
      return fixed ? { mission: fixed.missionId } : null;
    }
  }
}

/** Badges newly earned (not already owned) and the gated rank. */
export function evaluateBadges(s: BadgeState): { earned: { id: string; evidence: Evidence }[]; rank: Rank } {
  const rank = gatedRank(s.user.xp, rankGates(s));
  const earned: { id: string; evidence: Evidence }[] = [];
  for (const b of badges) {
    if (s.owned.has(b.id)) continue;
    const ev = evaluate(b, s, rank);
    if (ev) earned.push({ id: b.id, evidence: ev });
  }
  return { earned, rank };
}
