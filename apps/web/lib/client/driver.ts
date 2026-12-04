"use client";
import { cannedAsk } from "../echo-lines";
import type { Files, TestResult } from "@underhood/sandbox";
import {
  ENERGY,
  finish,
  ownershipQuestions,
  publicMission,
  publicPatch,
  runBrief,
  type Answer,
  type Breakdown,
  type Brief,
  type PublicMissionData,
  type PublicPatch,
  type PublicQuestion,
  type QuestionResult,
  type ReviewInput,
} from "@underhood/game";
import { api } from "./api";
import { GUEST_INTRO_KEY, loadGuest, saveGuest } from "./guest";

export type Phase = "brief" | "generate" | "verify" | "review" | "deploy" | "own" | "done";
export interface StartState {
  attemptId: string;
  mission: PublicMissionData;
  phase: Phase;
  energyUsed: number;
  brief?: Brief | null;
  patch?: PublicPatch | null;
  verdict?: "approve" | "reject" | null;
  /** How many times this run re-briefed Echo after a reject. */
  rebriefs?: number;
}
export interface BriefResult {
  manual?: boolean;
  briefScore?: number;
  /** How many rubric items the brief covered (never which). */
  coveredCount?: number;
  rubricSize?: number;
  /** The grader's read of the brief (Claude only). */
  feedback?: string | null;
  patch?: PublicPatch;
  energyUsed?: number;
  phase?: Phase;
}
export interface Reveal {
  flaws: { id: string; category: string; title: string; explanation: string }[];
  flawLines: Record<string, number[]>;
  review: { points: number; verdictCorrect: boolean; categoryCorrect: boolean; lineCorrect: boolean; proofBonus?: number } | null;
  claims?: { id: string; text: string; real: boolean }[];
  confidence?: number;
}
export interface Replay {
  covered: number;
  total: number;
  yours: Files;
  better: { files: Files; echoMessage: string; flawCount: number } | null;
}
export interface FinishResult {
  breakdown: Breakdown & { xpGain?: number };
  ownership: QuestionResult[];
  reveal: Reveal | null;
  replay?: Replay | null;
  delegated?: string[];
  proofValid?: boolean | null;
  xp?: number;
  /** XP taken back because an earlier approval just fired as an incident. */
  xpLost?: number;
  rank?: string;
  licenseEarned?: string | null;
  incident?: string | null;
  /** Badges newly earned by this completion. */
  badges?: string[];
}
export interface DeployInput {
  results: TestResult[];
  /** Hidden checks on what shipped. */
  checks: TestResult[];
  proof?: { failsOnPatch: boolean; passesOnShipped: boolean };
  /** The run hit the sandbox's event cap ("the loop never finished"). */
  eventCapHit?: boolean;
}

/** Echo's reply; `live` is false when it came from canned lines (offline, guest, or an AI error). */
export type EchoAnswer = { message: string; energyUsed: number; live?: boolean };

/** How the Mission screen talks to "the server". Remote for players, Local for the guest intro. */
export interface MissionDriver {
  readonly guest: boolean;
  start(): Promise<StartState>;
  brief(b: Brief): Promise<BriefResult>;
  echo(action: "why" | "hint", line?: number, file?: string): Promise<EchoAnswer>;
  /** A free-form question to Echo (costs the same as "why"). */
  ask(question: string, history: { who: "echo" | "you"; text: string }[]): Promise<EchoAnswer>;
  verify(claims: { id: string; real: boolean }[]): Promise<void>;
  review(r: ReviewInput): Promise<void>;
  rebrief(): Promise<{ brief: Brief | null }>;
  tests(): Promise<{ tests: Files; checks: Files }>;
  deploy(d: DeployInput): Promise<{ testsPassed: boolean; proofValid?: boolean | null }>;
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
    return api<EchoAnswer>(`/api/attempts/${this.id}/echo`, { json: { action, line, file } });
  }
  ask(question: string, history: { who: "echo" | "you"; text: string }[]) {
    return api<EchoAnswer>(`/api/attempts/${this.id}/echo`, { json: { action: "ask", question, history: history.slice(-8).map((t) => ({ who: t.who, text: t.text.slice(0, 500) })) } });
  }
  async verify(claims: { id: string; real: boolean }[]) {
    await api(`/api/attempts/${this.id}/verify`, { json: { claims } });
  }
  async review(r: ReviewInput) {
    await api(`/api/attempts/${this.id}/review`, { json: r });
  }
  rebrief() {
    return api<{ brief: Brief | null }>(`/api/attempts/${this.id}/rebrief`, { json: {} });
  }
  tests() {
    return api<{ tests: Files; checks: Files }>(`/api/attempts/${this.id}/tests`);
  }
  deploy(d: DeployInput) {
    const strip = (rs: TestResult[]) => rs.map(({ name, status }) => ({ name, status }));
    return api<{ testsPassed: boolean; proofValid: boolean | null }>(`/api/attempts/${this.id}/deploy`, { json: { results: strip(d.results), checks: strip(d.checks), proof: d.proof } });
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
  checks?: { name: string; status: "pass" | "fail" }[];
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
      patch: v ? publicPatch(this.mission, v) : null,
      verdict: this.snap.review?.verdict ?? null,
    };
  }
  async brief(b: Brief) {
    const r = await runBrief(this.mission, b, localStorage.getItem("underhood.guestId") ?? "guest");
    Object.assign(this.snap, { brief: b, variantId: r.variant.id, phase: "review", energyUsed: this.snap.energyUsed + ENERGY.generate });
    await this.save();
    return { briefScore: r.briefScore, coveredCount: r.coveredCount, rubricSize: r.rubricSize, patch: r.patch, energyUsed: this.snap.energyUsed, phase: "review" as const };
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
    return { message, energyUsed: this.snap.energyUsed, live: false };
  }
  async ask(question: string, history: { who: "echo" | "you"; text: string }[]) {
    if (this.snap.energyUsed + ENERGY.why > ENERGY.start) throw new Error("echo is out of energy.");
    this.snap.energyUsed += ENERGY.why;
    await this.save();
    // Guests play offline: Echo answers from its canned lines.
    return { message: cannedAsk(this.mission, this.snap.phase, question, history.length), energyUsed: this.snap.energyUsed, live: false };
  }
  async verify() {
    // The intro is an Assisted mission: there are no claims to verify.
  }
  async review(r: ReviewInput) {
    Object.assign(this.snap, { review: r, phase: "deploy" });
    await this.save();
  }
  async rebrief(): Promise<{ brief: Brief | null }> {
    // SPEC-GAP: the guest intro keeps one patch per run; a rejected patch is fixed by hand.
    throw new Error("in the intro, fix it by hand. you can re-brief echo from mission 2 on.");
  }
  async tests() {
    return { tests: this.mission.tests, checks: this.mission.detectors };
  }
  async deploy(d: DeployInput) {
    const names = [...Object.values(this.mission.tests).join("\n").matchAll(/\b(?:it|test)\(\s*["'`](.+?)["'`]/g)].map((x) => x[1]);
    const testsPassed = names.every((n) => d.results.some((r) => r.name === n && r.status === "pass"));
    const strip = (rs: TestResult[]) => rs.map(({ name, status }) => ({ name, status }));
    Object.assign(this.snap, { testResults: strip(d.results), checks: strip(d.checks), phase: "own" });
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
    // What shipped is scored after sign-up: the merge recomputes it and schedules any incident.
    const result: FinishResult = { breakdown: r.breakdown, ownership: r.ownership, reveal: r.reveal, replay: r.replay, xp: r.breakdown.xp };
    Object.assign(s, { answers, phase: "done", result });
    await this.save();
    return result;
  }
}

/** The snapshot as the server's /api/guest/import and /api/signin/email expect it. */
export async function guestSnapshotForUpload() {
  const s = await loadGuest<GuestSnapshot>(GUEST_INTRO_KEY);
  if (!s || s.phase !== "done") return undefined;
  const { missionId, brief, variantId, review, testResults, checks = [], answers, energyUsed } = s;
  return { missionId, brief, variantId, review, testResults, checks, answers, energyUsed };
}
