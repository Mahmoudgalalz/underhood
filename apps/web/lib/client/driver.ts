"use client";
import type { Files, TestResult } from "@underhood/sandbox";
import {
  ENERGY,
  finish,
  ownershipQuestions,
  publicMission,
  runBrief,
  type Answer,
  type Breakdown,
  type Brief,
  type PublicMissionData,
  type PublicQuestion,
  type QuestionResult,
  type ReviewInput,
} from "@underhood/game";
import { api } from "./api";
import { GUEST_INTRO_KEY, loadGuest, saveGuest } from "./guest";

export type Phase = "brief" | "generate" | "review" | "deploy" | "own" | "done";
export interface StartState {
  attemptId: string;
  mission: PublicMissionData;
  phase: Phase;
  energyUsed: number;
  brief?: Brief | null;
  patch?: { files: Files; echoMessage: string } | null;
}
export interface BriefResult {
  manual?: boolean;
  briefScore?: number;
  covered?: { id: string; label: string }[];
  missed?: { id: string; label: string; note?: string }[];
  /** The grader's read of the brief (Claude only). */
  feedback?: string | null;
  patch?: { files: Files; echoMessage: string };
  energyUsed?: number;
}
export interface Reveal {
  flaws: { id: string; category: string; title: string; explanation: string }[];
  flawLines: Record<string, number[]>;
  review: { points: number; verdictCorrect: boolean; categoryCorrect: boolean; lineCorrect: boolean } | null;
}
export interface FinishResult {
  breakdown: Breakdown & { xpGain?: number };
  ownership: QuestionResult[];
  reveal: Reveal | null;
  xp?: number;
  rank?: string;
  licenseEarned?: string | null;
  incident?: string | null;
}

/** How the Mission screen talks to "the server". Remote for players, Local for the guest intro. */
export interface MissionDriver {
  readonly guest: boolean;
  start(): Promise<StartState>;
  brief(b: Brief): Promise<BriefResult>;
  echo(action: "why" | "hint", line?: number, file?: string): Promise<{ message: string; energyUsed: number }>;
  review(r: ReviewInput): Promise<void>;
  tests(): Promise<Files>;
  deploy(results: TestResult[]): Promise<{ testsPassed: boolean }>;
  questions(): Promise<PublicQuestion[]>;
  submit(answers: Answer[]): Promise<FinishResult>;
}

export class RemoteDriver implements MissionDriver {
  readonly guest = false;
  private id = "";
  constructor(private missionId: string) {}
  async start() {
    const s = await api<StartState>("/api/attempts", { json: { missionId: this.missionId } });
    this.id = s.attemptId;
    if (s.phase !== "brief") return { ...s, ...(await api<Partial<StartState>>(`/api/attempts/${this.id}`)) };
    return s;
  }
  brief(b: Brief) {
    return api<BriefResult>(`/api/attempts/${this.id}/brief`, { json: b });
  }
  echo(action: "why" | "hint", line?: number, file?: string) {
    return api<{ message: string; energyUsed: number }>(`/api/attempts/${this.id}/echo`, { json: { action, line, file } });
  }
  async review(r: ReviewInput) {
    await api(`/api/attempts/${this.id}/review`, { json: r });
  }
  async tests() {
    return (await api<{ tests: Files }>(`/api/attempts/${this.id}/tests`)).tests;
  }
  deploy(results: TestResult[]) {
    return api<{ testsPassed: boolean }>(`/api/attempts/${this.id}/deploy`, { json: { results: results.map(({ name, status }) => ({ name, status })) } });
  }
  async questions() {
    return (await api<{ questions: PublicQuestion[] }>(`/api/attempts/${this.id}/ownership`)).questions;
  }
  submit(answers: Answer[]) {
    return api<FinishResult>(`/api/attempts/${this.id}/ownership`, { json: { answers } });
  }
}

/** Guest snapshot saved to IndexedDB after each phase; uploaded on sign-up for the merge. */
export interface GuestSnapshot {
  missionId: string;
  phase: Phase;
  brief: Brief;
  variantId: string | null;
  review: ReviewInput | null;
  testResults: { name: string; status: "pass" | "fail" }[];
  answers: Answer[];
  energyUsed: number;
  result?: FinishResult;
}

/** Mission 0 for guests, fully in the browser from the public bundle. */
export class LocalDriver implements MissionDriver {
  readonly guest = true;
  private snap!: GuestSnapshot;
  private mission!: Awaited<ReturnType<typeof LocalDriver.content>>["introMission"];
  private flaws!: Awaited<ReturnType<typeof LocalDriver.content>>["flawLibrary"];
  static async content() {
    const [{ introMission }, { flawLibrary }] = await Promise.all([import("@underhood/content/intro"), import("@underhood/content/flaws")]);
    return { introMission, flawLibrary };
  }
  private save() {
    return saveGuest(GUEST_INTRO_KEY, this.snap);
  }
  async start(): Promise<StartState> {
    const c = await LocalDriver.content();
    this.mission = c.introMission;
    this.flaws = c.flawLibrary;
    const saved = await loadGuest<GuestSnapshot>(GUEST_INTRO_KEY);
    const fresh: GuestSnapshot = {
      missionId: this.mission.id,
      phase: "brief",
      brief: { goal: "", constraints: "", edgeCases: "", doneWhen: "" },
      variantId: null,
      review: null,
      testResults: [],
      answers: [],
      energyUsed: 0,
    };
    // A finished intro starts over when replayed; the saved result stays until it's merged.
    this.snap = saved && saved.missionId === this.mission.id && saved.phase !== "done" ? saved : fresh;
    const v = this.snap.variantId ? this.mission.patchVariants.find((x) => x.id === this.snap.variantId) : undefined;
    return {
      attemptId: "guest",
      mission: publicMission(this.mission),
      phase: this.snap.phase,
      energyUsed: this.snap.energyUsed,
      brief: this.snap.brief,
      patch: v ? { files: v.files, echoMessage: v.echoMessage } : null,
    };
  }
  async brief(b: Brief) {
    const r = await runBrief(this.mission, b, localStorage.getItem("underhood.guestId") ?? "guest");
    Object.assign(this.snap, { brief: b, variantId: r.variant.id, phase: "review", energyUsed: this.snap.energyUsed + ENERGY.generate });
    await this.save();
    return { briefScore: r.briefScore, covered: r.covered, missed: r.missed, patch: r.patch, energyUsed: this.snap.energyUsed };
  }
  async echo(action: "why" | "hint", line?: number) {
    const cost = ENERGY[action];
    if (this.snap.energyUsed + cost > ENERGY.start) throw new Error("echo is out of energy.");
    const used = this.snap.energyUsed;
    this.snap.energyUsed += cost;
    await this.save();
    const m = this.mission;
    const message =
      action === "hint"
        ? (m.hints[Math.min(Math.floor((used - (this.snap.variantId ? ENERGY.generate : 0)) / ENERGY.hint), m.hints.length - 1)] ?? "no hints left.")
        : (m.echoWhy[(line ?? 0) % Math.max(1, m.echoWhy.length)] ?? "that line's correct. trust me.");
    return { message, energyUsed: this.snap.energyUsed };
  }
  async review(r: ReviewInput) {
    Object.assign(this.snap, { review: r, phase: "deploy" });
    await this.save();
  }
  async tests() {
    return this.mission.tests;
  }
  async deploy(results: TestResult[]) {
    const names = [...Object.values(this.mission.tests).join("\n").matchAll(/\b(?:it|test)\(\s*["'`](.+?)["'`]/g)].map((x) => x[1]);
    const testsPassed = names.every((n) => results.some((r) => r.name === n && r.status === "pass"));
    Object.assign(this.snap, { testResults: results.map(({ name, status }) => ({ name, status })), phase: "own" });
    await this.save();
    return { testsPassed };
  }
  async questions() {
    return ownershipQuestions(this.mission);
  }
  async submit(answers: Answer[]) {
    const s = this.snap;
    const testsPassed = s.testResults.length > 0 && s.testResults.every((r) => r.status === "pass");
    const { score } = await import("@underhood/game").then((g) => g.gradeBrief(this.mission.briefRubric, s.brief));
    const r = await finish(this.mission, { briefScore: score, variantId: s.variantId, review: s.review, testsPassed, answers, energyUsed: s.energyUsed }, this.flaws);
    const result: FinishResult = { breakdown: r.breakdown, ownership: r.ownership, reveal: r.reveal, xp: r.breakdown.xp };
    Object.assign(s, { answers, phase: "done", result });
    await this.save();
    return result;
  }
}

/** The snapshot as the server's /api/guest/import and /api/signin/email expect it. */
export async function guestSnapshotForUpload() {
  const s = await loadGuest<GuestSnapshot>(GUEST_INTRO_KEY);
  if (!s || s.phase !== "done") return undefined;
  const { missionId, brief, variantId, review, testResults, answers, energyUsed } = s;
  return { missionId, brief, variantId, review, testResults, answers, energyUsed };
}
