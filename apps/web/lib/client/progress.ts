"use client";
import { missions } from "@underhood/content";
import type { Me, MissionProgress } from "./me";
import type { NodeState } from "@/components/game/MissionNode";

/** Play order across the city: The Core, then The Loop, then The Harbor. */
export const ordered = [...missions].sort((a, b) => a.order - b.order);
const cleared = (p?: MissionProgress) => p?.status === "passed" || p?.status === "mastered";

/** Mirrors lib/game.ts isUnlocked: a mission needs the one before it (in city order) passed. */
export function nodeState(me: Me, id: string, guestIntroDone = false): NodeState {
  const i = ordered.findIndex((m) => m.id === id);
  const p = me.progress?.[id];
  if (me.incidents?.some((x) => x.missionId === id)) return "incident";
  if (!me.user) {
    if (i === 0) return guestIntroDone ? "passed" : "available";
    return i === 1 && guestIntroDone ? "available" : "locked";
  }
  if (p?.status === "mastered") return "mastered";
  if (p?.status === "passed") return "passed";
  if (p?.inProgressId) return "in_progress";
  if (p) return "available";
  if (i === 0 || cleared(me.progress?.[ordered[i - 1]!.id])) return "available";
  return "locked";
}

export const missionHref = (id: string, signedIn = true) => (!signedIn && id === ordered[0]!.id ? "/play/intro" : `/mission/${id}`);

export function nextMission(me: Me) {
  const incident = me.incidents?.[0];
  if (incident) return { href: `/incident/${incident.id}`, label: "Trace the incident" };
  const m = ordered.find((x) => ["available", "in_progress"].includes(nodeState(me, x.id)));
  if (!m) return null;
  return { href: missionHref(m.id), label: nodeState(me, m.id) === "in_progress" ? `Continue: ${m.title}` : `Next: ${m.title}` };
}
