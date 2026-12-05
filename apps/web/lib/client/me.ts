"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import type { UserSettings } from "@underhood/db/schema";
import { identify, track } from "./analytics";

export type MissionProgress = { status: "in_progress" | "passed" | "mastered" | "failed"; total: number | null; postmortem: boolean; inProgressId?: string };
export interface Me {
  user: {
    id: string;
    handle: string | null;
    email: string;
    image: string | null;
    /** Generated avatar seed; null means the user id (lib/avatar.ts avatarSeedOf). */
    avatarSeed: string | null;
    /** The photo to show (GitHub, unless they picked the generated avatar); null for generated. */
    avatarImage: string | null;
    /** Signed in with GitHub and has a photo there, so Settings can offer the choice. */
    hasGithubPhoto: boolean;
    /** Public GitHub details copied at sign-in (lib/github.ts). */
    github: { login: string; name: string | null; bio: string | null; location: string | null; blog: string | null } | null;
    xp: number;
    rank: string;
    aiUsage: string | null;
    settings: UserSettings;
  } | null;
  nextRank?: { rank: string; xp: number } | null;
  /** Level 1–60 (levels.ts), capped by the rank gates; `next` is the XP for the next level. */
  level?: { level: number; rank: string; floor: number; next: number | null; capped: boolean };
  /** Earned badge ids. */
  badges?: string[];
  licenses?: { id: string; state: "earned" | "delegated" }[];
  progress?: Record<string, MissionProgress>;
  incidents?: { id: string; attemptId: string; missionId: string; firedAt: string | null }[];
  merged?: boolean;
  /** Opens /admin (lib/admin.ts). */
  isAdmin?: boolean;
}

let cache: Promise<Me> | null = null;
/** One /api/me per page load, shared by every component that asks. */
export function fetchMe(fresh = false) {
  if (!cache || fresh)
    cache = api<Me>("/api/me")
      .catch(() => ({ user: null }) as Me)
      .then((m) => {
        identify(m.user?.id ?? null);
        if (m.merged) track("guest_merged");
        document.documentElement.dataset.motion = m.user?.settings?.reducedMotion ? "reduce" : "";
        return m;
      });
  return cache;
}

export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  const reload = useCallback(() => fetchMe(true).then(setMe), []);
  useEffect(() => {
    let live = true;
    fetchMe().then((m) => live && setMe(m));
    return () => {
      live = false;
    };
  }, []);
  return { me, loading: me === null, reload };
}

/** Settings or the OS say no motion: cuts instead of camera moves. */
export const prefersReducedMotion = () =>
  document.documentElement.dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
