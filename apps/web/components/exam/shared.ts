"use client";
import type { ExamResult, PublicPaper, ScoreBand } from "@underhood/game";

/** GET /api/exam/:district */
export interface ExamStatus {
  districtId: string;
  licenses: { id: string; name: string; held: boolean }[];
  licensesOk: boolean;
  certificate: { id: string; band: ScoreBand; score: number; issuedAt: string } | null;
  inProgress: { id: string; deadline: string } | null;
  last: { id: string; submitted: boolean; score: number | null; passed: boolean | null; band: ScoreBand | null } | null;
  nextAttemptAt: string | null;
  eligible: boolean;
  durationMinutes: number;
  passAt: number;
}

/** GET /api/exam/attempts/:id */
export type ExamAttempt =
  | { state: "open"; id: string; districtId: string; startedAt: string; deadline: string; serverNow: string; paper: PublicPaper }
  | { state: "submitted"; id: string; districtId: string; result: ExamResult; late: boolean; certificateId: string | null; nextAttemptAt: string };

export { CATEGORY_LABEL } from "../game/categories";

export const BAND_LABEL: Record<ScoreBand, string> = { pass: "Pass", merit: "Merit", distinction: "Distinction" };

export const formatDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** What each district's certificate says the holder can do. */
export const CERT_TITLE: Record<string, string> = {
  core: "Memory, References and Copies",
  loop: "Async and the Event Loop",
  harbor: "HTTP and the Wire",
};
export const CERT_BLURB: Record<string, string> = {
  core: "read and review code that shares, copies and holds on to data, without an AI in the room",
  loop: "read, review and trace async JavaScript without an AI in the room",
  harbor: "review HTTP clients and servers for status, retry, timeout and caching bugs without an AI in the room",
};
