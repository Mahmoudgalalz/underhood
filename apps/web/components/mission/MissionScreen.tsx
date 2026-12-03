"use client";
import { setReportAttempt } from "@/lib/client/report";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Check, FastForward, FlaskConical, LogOut, Play, RefreshCw, Rocket, ThumbsDown, ThumbsUp } from "lucide-react";
import { BRIEF_FIELD_MAX, ENERGY, type Answer, type Brief, type PublicPatch, type PublicQuestion } from "@underhood/game";
import type { Files, TestResult, TraceEvent } from "@underhood/sandbox";
import type { FinishResult, MissionDriver, Phase, StartState } from "@/lib/client/driver";
import { ApiError } from "@/lib/client/api";
import { Button } from "../ui/Button";
import { Cube } from "../ui/Cube";
import { EchoCore } from "../ui/Echo";
import { EnergyGauge, PHASES, PhaseStepper } from "../ui/Game";
import { Tabs } from "../ui/Tabs";
import { useToast } from "../ui/Toast";
import { cx } from "../ui/cx";
import { DocsPanel } from "./DocsPanel";
import { EchoDock, EchoPanel, type EchoLine, type EchoStatus } from "./EchoPanel";
import { Drawer } from "./Drawer";
import { TrustMeter } from "./TrustMeter";
import { VerifyClaims, type ClaimCall } from "./VerifyClaims";
import { Ownership } from "./Ownership";
import { Result } from "./Result";
import { ReviewDiff, type FlaggedLine } from "./ReviewDiff";
import { SpecView } from "./SpecView";
import { Viewport } from "./Viewport";
import { track } from "@/lib/client/analytics";
import { api } from "@/lib/client/api";
import { prefersReducedMotion, useMe } from "@/lib/client/me";

const CodeEditor = dynamic(() => import("./CodeEditor").then((m) => m.CodeEditor), { ssr: false, loading: () => <Loading label="Loading the editor" /> });

const CATEGORIES = [
  { id: "race-condition", label: "Race condition" },
  { id: "missing-await", label: "Missing await" },
  { id: "unhandled-rejection", label: "Unhandled rejection" },
  { id: "off-by-one", label: "Off-by-one" },
  { id: "wrong-api", label: "Wrong API" },
  { id: "other", label: "Other" },
] as const;
const BRIEF_FIELDS: { key: keyof Brief; label: string; hint: string }[] = [
  { key: "goal", label: "Goal", hint: "What should this code do when it's right?" },
  { key: "constraints", label: "Constraints", hint: "Order, timing, things that must not change." },
  { key: "edgeCases", label: "Edge cases", hint: "What could go wrong? Failures, empty input, slow responses." },
  { key: "doneWhen", label: "Done when", hint: "How will you know it works?" },
];

type Tab = "brief" | "code" | "echo" | "docs";
const PROOF_FILE = "proof.test.ts";
const isTest = (f: string) => /\.test\.[jt]s$/.test(f);
const proofTemplate = (files: Files) => {
  const mod = Object.keys(files).find((f) => !isTest(f))?.replace(/\.(ts|js)$/, "") ?? "main";
  return `import { describe, it, expect } from "vitest";
import { api } from "api";
import * as code from "./${mod}";

// Prove the flaw: this test should fail on Echo's patch and pass on your fix.
describe("proof", () => {
  it("catches the flaw I flagged", async () => {
    api.reset();
    // arrange the case Echo's patch gets wrong, call code.<fn>(...), and expect the right result
    expect(true).toBe(true);
  });
});
`;
};

function Loading({ label }: { label: string }) {
  return (
    <div className="flex h-full items-center justify-center">
      <Cube size={48} pulse label={label} />
    </div>
  );
}

function errText(e: unknown) {
  if (e instanceof ApiError) {
    if (e.code === "locked") return "That mission is locked. Finish the one before it first.";
    if (e.code === "incident_pending") return "An incident is waiting for you. Trace it before starting new work.";
    return e.message || "Something went wrong on our side.";
  }
  return e instanceof Error ? e.message : "Something went wrong.";
}

/**
 * The core gameplay screen. One state machine over the five phases; the driver decides whether
 * "the server" is the real API (players) or the browser (the guest intro).
 */
export function MissionScreen({
  driver,
  district = "The Loop",
  nextHref,
  exitHref = "/city/loop",
  afterResult,
}: {
  driver: MissionDriver;
  district?: string;
  nextHref?: string | null;
  exitHref?: string;
  afterResult?: (r: FinishResult) => React.ReactNode;
}) {
  const toast = useToast();
  const [state, setState] = useState<StartState | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase | "generate">("brief");
  const [tab, setTab] = useState<Tab>("brief");
  const [busy, setBusy] = useState(false);
  const [energyUsed, setEnergyUsed] = useState(0);

  const [brief, setBrief] = useState<Brief>({ goal: "", constraints: "", edgeCases: "", doneWhen: "" });
  const [briefInfo, setBriefInfo] = useState<{ score: number; coveredCount: number; rubricSize: number; feedback?: string | null } | null>(null);
  const [patch, setPatch] = useState<PublicPatch | null>(null);
  const [claimCalls, setClaimCalls] = useState<ClaimCall[]>([]);
  const [rebriefs, setRebriefs] = useState(0);
  const [files, setFiles] = useState<Files>({});
  const [activeFile, setActiveFile] = useState("");
  const [echoLog, setEchoLog] = useState<EchoLine[]>([]);
  const [echoPending, setEchoPending] = useState(false);
  const [aiStatus, setAiStatus] = useState<EchoStatus>("unknown");
  const [readUpTo, setReadUpTo] = useState(0);
  /** While Echo "writes" the patch: how many diff rows are on screen. */
  const [typedRows, setTypedRows] = useState<number | undefined>();
  const afterTyping = useRef<() => void>(() => {});
  const { me } = useMe();
  const echoSpeed = Math.min(3, Math.max(0.5, me?.user?.settings?.echoSpeed ?? 1));

  const [flagged, setFlagged] = useState<FlaggedLine[]>([]);
  const [verdict, setVerdict] = useState<"approve" | "reject" | null>(null);
  const [category, setCategory] = useState<string>("");

  const [events, setEvents] = useState<TraceEvent[]>([]);
  const [logs, setLogs] = useState<string[]>([]);
  const [results, setResults] = useState<TestResult[]>([]);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | undefined>();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<"console" | "tests">("tests");

  const [questions, setQuestions] = useState<PublicQuestion[]>([]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [result, setResult] = useState<FinishResult | null>(null);
  const editsRef = useRef(false);

  const type = state?.mission.type;
  const manual = type === "manual";
  const hunt = type === "hunt";
  const energy = Math.max(0, ENERGY.start - energyUsed);
  // Outage missions: Echo drops offline mid-generate and the player finishes the code.
  const outage = type === "outage" && phase !== "brief" && phase !== "generate";
  const echoOffline = manual || outage || phase === "own" || phase === "done";
  const canRebrief = (type === "assisted" || type === "hunt") && !driver.guest && verdict === "reject" && phase === "deploy" && energy >= ENERGY.generate;
  const canProve = (type === "assisted" || type === "hunt") && verdict === "reject" && phase === "deploy";

  // Analytics: time per phase, and abandonment if the player leaves mid-mission.
  const phaseStart = useRef<{ phase: string; at: number }>({ phase: "brief", at: Date.now() });
  const phaseRef = useRef<string>("brief");
  useEffect(() => {
    const prev = phaseStart.current;
    if (state && prev.phase !== phase) track("phase_timed", { mission: state.mission.id, phase: prev.phase, ms: Date.now() - prev.at });
    phaseStart.current = { phase, at: Date.now() };
    phaseRef.current = phase;
  }, [phase, state]);
  const missionId = state?.mission.id;
  useEffect(() => {
    if (!missionId) return;
    const leave = () => {
      if (phaseRef.current !== "done") track("mission_abandoned", { mission: missionId, phase: phaseRef.current });
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [missionId]);
  // "Report a problem" attaches the attempt.
  const attemptId = state?.attemptId;
  useEffect(() => {
    setReportAttempt(attemptId ?? null);
    return () => setReportAttempt(null);
  }, [attemptId]);
  // Is Echo the live model or canned lines? Guests always play offline.
  useEffect(() => {
    if (driver.guest) return setAiStatus("offline");
    api<{ ai?: "live" | "offline" }>("/api/health")
      .then((h) => setAiStatus(h.ai === "live" ? "live" : "offline"))
      .catch(() => setAiStatus("unknown"));
  }, [driver.guest]);
  useEffect(() => {
    if (tab === "echo") setReadUpTo(echoLog.length);
  }, [tab, echoLog.length]);
  const say = useCallback((text: string, who: EchoLine["who"] = "echo") => setEchoLog((l) => [...l, { who, text }]), []);

  // The order shown is a valid (if unchanged) answer to "predict the order".
  const loadQuestions = useCallback((qs: PublicQuestion[]) => {
    setQuestions(qs);
    setAnswers(qs.flatMap((q) => (q.kind === "predict-order" ? [{ id: q.id, order: q.options }] : [])));
  }, []);

  const boot = useCallback(async () => {
    setFatal(null);
    try {
      const s = await driver.start();
      setState(s);
      setEnergyUsed(s.energyUsed);
      setPhase(s.phase);
      if (s.phase === "brief") track("mission_started", { mission: s.mission.id, type: s.mission.type });
      const empty = !s.brief || Object.values(s.brief).every((v) => !v);
      // The tutorial starts from a weak draft the player improves, rather than a blank form.
      if (!empty) setBrief(s.brief!);
      else if (s.phase === "brief" && s.mission.briefDraft) setBrief(s.mission.briefDraft);
      setVerdict(s.verdict ?? null);
      setRebriefs(s.rebriefs ?? 0);
      const work = s.patch?.files ?? s.mission.starterFiles;
      setPatch(s.patch ?? null);
      setFiles(work);
      setActiveFile(Object.keys(work)[0] ?? "");
      setEchoLog(s.mission.type === "manual" ? [] : [{ who: "echo", text: "hey. tell me what done means and i'll write it." }]);
      if (s.patch) setEchoLog((l) => [...l, { who: "echo", text: s.patch!.echoMessage }]);
      if (s.patch && s.mission.type === "outage") setEchoLog((l) => [...l, { who: "echo", text: "[echo is offline. finish what it started.]" }]);
      setTab(s.phase === "brief" ? "brief" : "code");
      if (s.phase === "own") loadQuestions(await driver.questions());
    } catch (e) {
      setFatal(errText(e));
    }
  }, [driver, loadQuestions]);
  useEffect(() => {
    void boot();
  }, [boot]);

  // Reset everything for "Retry".
  const retry = useCallback(() => {
    setResult(null);
    setBriefInfo(null);
    setClaimCalls([]);
    setFlagged([]);
    setVerdict(null);
    setCategory("");
    setEvents([]);
    setLogs([]);
    setResults([]);
    setAnswers([]);
    setQuestions([]);
    setBrief({ goal: "", constraints: "", edgeCases: "", doneWhen: "" });
    editsRef.current = false;
    void boot();
  }, [boot]);

  const fail = (e: unknown) => toast(errText(e), "incident");

  // --- Phase 1 + 2: brief -> generate --------------------------------------------------------
  async function submitBrief(override?: Brief) {
    if (!state) return;
    const sent = override ?? brief;
    if (override) setBrief(override);
    setBusy(true);
    if (!manual) {
      setPhase("generate");
      say("on it. writing the patch…");
      setTab("code");
    }
    try {
      const r = await driver.brief(sent);
      track("phase_completed", { mission: state.mission.id, phase: "brief", score: r.briefScore });
      if (r.manual) {
        setPhase("deploy");
        setTab("code");
        return;
      }
      setBriefInfo({ score: r.briefScore ?? 0, coveredCount: r.coveredCount ?? 0, rubricSize: r.rubricSize ?? 0, feedback: r.feedback });
      if (r.energyUsed !== undefined) {
        track("energy_spent", { mission: state.mission.id, action: "generate", amount: r.energyUsed - energyUsed });
        setEnergyUsed(r.energyUsed);
      }
      setVerdict(null);
      setFlagged([]);
      setCategory("");
      const next = r.phase ?? "review";
      if (r.patch) {
        const p = r.patch;
        const first = Object.keys(p.files)[0] ?? "";
        setPatch(p);
        setActiveFile(first);
        const land = () => {
          setTypedRows(undefined);
          setFiles(p.files);
          say(p.echoMessage);
          if (state.mission.type === "outage") {
            say("[echo is offline. finish what it started.]");
            toast("Echo went offline mid-patch. Finish the job yourself.", "warning");
          }
          setPhase(next);
        };
        // Echo "types" the patch into the diff, so Generate is a step you watch, not a flash.
        const rows = (starter[first] ?? "").split("\n").length + (p.files[first] ?? "").split("\n").length;
        if (prefersReducedMotion()) land();
        else {
          afterTyping.current = land;
          setTypedRows(0);
          const per = Math.max(1, Math.round(echoSpeed));
          const id = window.setInterval(() => {
            setTypedRows((n) => {
              if (n === undefined) {
                window.clearInterval(id);
                return n;
              }
              if (n + per >= rows) {
                window.clearInterval(id);
                window.setTimeout(() => afterTyping.current(), 250);
                return rows;
              }
              return n + per;
            });
          }, 45);
        }
      } else setPhase(next);
    } catch (e) {
      setPhase("brief");
      setTab("brief");
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  function skipTyping() {
    afterTyping.current();
    afterTyping.current = () => {};
  }

  // --- Echo actions ----------------------------------------------------------------------------
  async function askEcho(action: "why" | "hint", line?: number) {
    if (echoOffline || energy < ENERGY[action]) return;
    say(action === "hint" ? "give me a hint." : `why line ${line}?`, "you");
    setTab("echo");
    setEchoPending(true);
    try {
      const r = await driver.echo(action, line, action === "why" ? flagged[flagged.length - 1]?.file : undefined);
      track("energy_spent", { mission: state?.mission.id, action, amount: r.energyUsed - energyUsed });
      if (action === "hint") track("hint_used", { mission: state?.mission.id });
      setEnergyUsed(r.energyUsed);
      if (r.live !== undefined && action === "why") setAiStatus(r.live ? "live" : "offline");
      say(r.message);
    } catch (e) {
      say(errText(e));
    } finally {
      setEchoPending(false);
    }
  }
  async function askFree(question: string) {
    if (echoOffline || echoPending || energy < ENERGY.why) return;
    const history = echoLog;
    say(question, "you");
    setEchoPending(true);
    try {
      const r = await driver.ask(question, history);
      track("energy_spent", { mission: state?.mission.id, action: "ask", amount: r.energyUsed - energyUsed });
      setEnergyUsed(r.energyUsed);
      if (r.live !== undefined) setAiStatus(r.live ? "live" : "offline");
      say(r.message);
    } catch (e) {
      say(errText(e));
    } finally {
      setEchoPending(false);
    }
  }

  // --- Hunt: verify Echo's claims against the docs -----------------------------------------------
  const claims = patch?.claims ?? [];
  const canSubmitVerify = claims.length > 0 && claims.every((c) => claimCalls.some((x) => x.id === c.id));
  async function submitVerify() {
    if (!canSubmitVerify) return;
    setBusy(true);
    try {
      await driver.verify(claimCalls);
      track("phase_completed", { mission: state?.mission.id, phase: "verify" });
      setPhase("review");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  // --- Reject path: re-brief Echo for a new patch (30 energy) -------------------------------------
  async function rebrief() {
    if (!canRebrief) return;
    setBusy(true);
    try {
      const r = await driver.rebrief();
      if (r.brief) setBrief(r.brief);
      setRebriefs((n) => n + 1);
      setFlagged([]);
      setVerdict(null);
      setCategory("");
      setBriefInfo(null);
      setPhase("brief");
      setTab("brief");
      say("fine. tell me again what done means.");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }
  function addProof() {
    if (files[PROOF_FILE] !== undefined) return setActiveFile(PROOF_FILE);
    setFiles((f) => ({ ...f, [PROOF_FILE]: proofTemplate(f) }));
    setActiveFile(PROOF_FILE);
  }

  // --- Phase 3: review --------------------------------------------------------------------------
  const toggleFlag = (l: FlaggedLine) => setFlagged((f) => (f.some((x) => x.file === l.file && x.line === l.line) ? f.filter((x) => !(x.file === l.file && x.line === l.line)) : [...f, l]));
  const canSubmitReview = verdict === "approve" || (verdict === "reject" && !!category && flagged.length > 0);
  async function submitReview() {
    if (!verdict || !canSubmitReview) return;
    setBusy(true);
    try {
      await driver.review({ verdict, category: verdict === "reject" ? category : undefined, lines: verdict === "reject" ? flagged : [] });
      track("patch_verdict", { mission: state?.mission.id, verdict, category: verdict === "reject" ? category : undefined });
      track("phase_completed", { mission: state?.mission.id, phase: "review" });
      setPhase("deploy");
      say(verdict === "approve" ? "approved. let's ship it." : "fair. it's yours to fix, then deploy.");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  // --- Phase 4: deploy (sandbox) -----------------------------------------------------------------
  async function deploy() {
    if (!state || running) return;
    setRunning(true);
    setRunError(undefined);
    setResults([]);
    setLogs([]);
    setDrawerOpen(true);
    setDrawerTab("tests");
    try {
      const [{ runInSandbox }, { tests, checks }] = await Promise.all([import("@underhood/sandbox"), driver.tests()]);
      const source = Object.fromEntries(Object.entries(files).filter(([f]) => !isTest(f)));
      const proofSrc = files[PROOF_FILE];
      const out = await runInSandbox({ files: source, tests }, { onResult: (r) => setResults((x) => [...x, r]) });
      // Hidden checks on what ships: never shown. They decide what production sees later.
      const hidden = Object.keys(checks).length ? await runInSandbox({ files: source, tests: checks }) : null;
      // Prove it with a test: the player's test should fail on Echo's patch and pass on the fix.
      let proof: { failsOnPatch: boolean; passesOnShipped: boolean } | undefined;
      let proofResults: typeof out.results = [];
      if (canProve && proofSrc && /\b(?:it|test)\(/.test(proofSrc) && patch) {
        const onShip = await runInSandbox({ files: source, tests: { [PROOF_FILE]: proofSrc } });
        const onPatch = await runInSandbox({ files: patch.files, tests: { [PROOF_FILE]: proofSrc } });
        proofResults = onShip.results.map((x) => ({ ...x, name: `proof: ${x.name}` }));
        proof = {
          failsOnPatch: !!onPatch.error || onPatch.results.some((x) => x.status === "fail"),
          passesOnShipped: !onShip.error && onShip.results.length > 0 && onShip.results.every((x) => x.status === "pass"),
        };
      }
      setResults([...out.results, ...proofResults]);
      setLogs(out.logs);
      setEvents(out.events);
      if (out.error) setRunError(out.error);
      const r = await driver.deploy({ results: out.results, checks: hidden?.results ?? [], proof, eventCapHit: !!out.loopNeverFinished });
      track("phase_completed", { mission: state.mission.id, phase: "deploy", tests_passed: r.testsPassed });
      toast(r.testsPassed ? "Deployed. Acceptance tests pass." : "Deployed with failing tests. The city noticed.", r.testsPassed ? "success" : "warning");
      if (proof) toast(r.proofValid ? "Proof holds: your test fails on Echo's patch and passes on yours." : "Your proof test didn't separate the two versions. It needs to fail on Echo's patch and pass on yours.", r.proofValid ? "success" : "warning");
      loadQuestions(await driver.questions());
      setPhase("own");
    } catch (e) {
      fail(e);
    } finally {
      setRunning(false);
    }
  }

  // --- Phase 5: ownership ------------------------------------------------------------------------
  const answeredAll = questions.length > 0 && questions.every((q) => {
    if (q.kind === "delegated") return true;
    const a = answers.find((x) => x.id === q.id);
    return a && (a.order?.length || (a.text && a.text.trim().length >= 8) || a.choice !== undefined);
  });
  async function submitOwnership() {
    setBusy(true);
    try {
      const r = await driver.submit(answers);
      const mission = state?.mission.id;
      track("phase_completed", { mission, phase: "own", status: r.breakdown.status, total: r.breakdown.total });
      if (r.licenseEarned) track("license_earned", { mission, license: r.licenseEarned });
      if (r.incident) track("incident_fired", { mission });
      if (r.reveal?.review) for (const f of r.reveal.flaws.length ? r.reveal.flaws : [{ category: "none" }]) track("review_correct", { mission, flaw_category: f.category, correct: r.reveal.review.verdictCorrect && r.reveal.review.categoryCorrect });
      setResult(r);
      setPhase("done");
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  // Keyboard: Ctrl/Cmd+Enter submits whatever the current phase's primary action is.
  const primary = useRef<() => void>(() => {});
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        primary.current();
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const starter = state?.mission.starterFiles ?? {};
  const fileNames = useMemo(() => Object.keys(files), [files]);
  const briefReady = BRIEF_FIELDS.some((f) => brief[f.key].trim().length > 0);
  const deployed = results.length > 0 || running;

  if (fatal)
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="font-display text-heading font-semibold">{fatal}</p>
        <div className="flex gap-3">
          <Button onClick={() => void boot()}>Try again</Button>
          <Link href={exitHref} className="inline-flex h-10 items-center px-4 text-text-secondary hover:text-text-primary">
            Back to the city
          </Link>
        </div>
      </main>
    );
  if (!state) return <Loading label="Booting the sandbox" />;

  if (phase === "done" && result)
    return (
      <main className="mx-auto max-w-[720px] px-6 py-12">
        <p className="mb-2 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">{district}</p>
        <h1 className="mb-8 font-display text-display-sm font-semibold">{state.mission.title}</h1>
        <Result result={result} manual={manual} nextHref={nextHref} retry={retry} after={afterResult?.(result)} questions={questions} />
      </main>
    );

  // Manual shows "Code" and Outage "Finish" while the player writes, then "Deploy" once it runs.
  const stepper = phase === "deploy" && !deployed ? (manual ? "code" : type === "outage" ? "finish" : "deploy") : phase;
  const phaseList = state.mission.phases ?? PHASES;
  const stepIdx = Math.max(0, phaseList.findIndex((p) => p.id === stepper));
  const guide =
    phase === "brief"
      ? manual
        ? "Read the spec. Echo is locked for this one, so plan it for yourself, then start coding."
        : rebriefs
          ? "Echo's last patch didn't hold. Tell it what it got wrong, then send the brief again."
          : "Tell Echo what done means. Fill in the brief, then send it. A vague brief gets vague code."
      : phase === "generate"
        ? "Echo is writing the patch. Watch what it changes: you're about to review it."
        : phase === "verify"
          ? "Echo cites the docs as fact. Check each claim against the Docs tab before you review."
          : phase === "review"
            ? verdict === "reject"
              ? !flagged.length
                ? "Click the line in the diff where it goes wrong."
                : !category
                  ? "Now name the kind of flaw, then submit your review."
                  : "Ready. Submit your review."
              : verdict === "approve"
                ? "You're vouching for this patch. Submit when you're sure."
                : "Read the diff. Approve it if it's right, or reject it and flag the line that's wrong."
            : phase === "deploy"
              ? deployed
                ? "Running the acceptance tests in your browser…"
                : manual
                  ? "Write the code in the editor, then deploy. The tests run in your browser."
                  : type === "outage"
                    ? "Echo dropped mid-patch. Finish the code, then deploy."
                    : verdict === "reject"
                      ? "You rejected it, so it's yours. Fix it in the editor (or re-brief Echo), then deploy."
                      : "Approved. Deploy it and watch it run."
              : "Echo is offline. Show you understand what shipped.";
  const lastEcho = [...echoLog].reverse().find((l) => l.who === "echo")?.text;
  const unread = echoLog.slice(readUpTo).some((l) => l.who === "echo");

  primary.current =
    phase === "brief" ? () => briefReady && !busy && void submitBrief()
    : phase === "verify" ? () => canSubmitVerify && !busy && void submitVerify()
    : phase === "review" ? () => canSubmitReview && !busy && void submitReview()
    : phase === "deploy" ? () => void deploy()
    : phase === "own" ? () => answeredAll && !busy && void submitOwnership()
    : () => {};

  return (
    <div className="grid h-dvh min-w-[1024px] grid-rows-[56px_1fr_auto] bg-bg-base">
      {/* HUD */}
      <header className="flex items-center gap-6 border-b border-border-default bg-bg-surface px-4">
        <div className="min-w-0">
          <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">{district}</p>
          <h1 className="truncate text-[15px] font-semibold">{state.mission.title}</h1>
        </div>
        <div className="flex flex-1 justify-center">
          <PhaseStepper current={stepper} phases={state.mission.phases} />
        </div>
        <EnergyGauge energy={energy} offline={echoOffline} />
        <Link href={exitHref} className="flex size-9 items-center justify-center rounded-md text-text-secondary hover:bg-bg-raised hover:text-text-primary" aria-label="Exit mission">
          <LogOut size={18} />
        </Link>
      </header>

      <div className="grid min-h-0 grid-cols-[minmax(0,55fr)_minmax(0,45fr)]">
        {/* Viewport */}
        <section className="relative min-h-0 border-r border-border-default" aria-label="Simulation">
          <Viewport events={events} title={state.mission.title} running={running} />
          {events.length === 0 && !running && (
            <div className="pointer-events-none absolute inset-0 top-12 flex items-center justify-center p-8">
              <div className="max-w-sm rounded-lg border border-border-default bg-bg-surface/90 p-5 text-center backdrop-blur-sm motion-safe:animate-[uh-in_300ms_var(--ease-ui)]">
                <Play size={20} className="mx-auto mb-2 text-brand-amber" />
                <p className="mb-1 font-display text-[15px] font-semibold">The city runs your code here</p>
                <p className="text-small text-text-secondary">
                  {phase === "deploy" ? "Hit Deploy: every request, await and failure plays out on these lanes." : "Nothing has shipped yet. When you deploy, the real run plays back here, step by step."}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Work panel */}
        <section className="flex min-h-0 flex-col bg-bg-base" aria-label="Work panel">
          <div className="flex items-start gap-3 border-b border-border-default bg-bg-surface px-4 py-2.5" role="status" aria-live="polite">
            <span className="mt-0.5 shrink-0 rounded-sm bg-brand-amber/15 px-1.5 py-0.5 font-mono text-[11px] tracking-[0.08em] text-brand-amber uppercase">
              Step {stepIdx + 1}/{phaseList.length}
            </span>
            <p className="text-small text-text-primary">{guide}</p>
          </div>
          {phase === "own" ? (
            <div className="flex-1 overflow-auto p-6">
              <div className="mb-5 flex items-center gap-3 opacity-80 motion-safe:animate-[uh-in_300ms_var(--ease-ui)]">
                <EchoCore state="offline" />
                <div>
                  <p className="font-display text-heading font-semibold">Own it</p>
                  <p className="text-small text-text-secondary">Echo is offline. Show you understand what shipped.</p>
                </div>
              </div>
              {questions.length ? <Ownership questions={questions} answers={answers} onChange={setAnswers} disabled={busy} /> : <Loading label="Loading questions" />}
              <div className="mt-6 flex justify-end">
                <Button onClick={() => void submitOwnership()} disabled={!answeredAll || busy}>
                  {busy ? <Cube size={16} pulse label="Grading" /> : <Check size={16} />} Submit answers
                </Button>
              </div>
            </div>
          ) : (
            <>
              <Tabs
                label="Work panel"
                value={tab}
                onChange={setTab}
                tabs={[
                  { id: "brief", label: "Brief" },
                  { id: "code", label: "Code", badge: phase === "review" ? <span className="size-1.5 rounded-full bg-brand-amber" aria-label="patch ready" /> : null },
                  { id: "echo", label: "Echo", disabled: manual, badge: unread && tab !== "echo" ? <span className="size-1.5 rounded-full bg-echo-violet" aria-label="new message from Echo" /> : null },
                  ...(hunt ? [{ id: "docs" as const, label: "Docs" }] : []),
                ]}
              />
              <div className="min-h-0 flex-1 overflow-auto" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
                {tab === "brief" && (
                  <div className="space-y-5 p-6">
                    <SpecView objective={state.mission.objective} spec={state.mission.spec} />
                    <form
                      className="space-y-4"
                      onSubmit={(e) => {
                        e.preventDefault();
                        primary.current();
                      }}
                    >
                      <p className="text-small text-text-secondary">
                        {manual
                          ? "Echo is locked for this mission. Plan it anyway: it's for you."
                          : state.mission.briefDraft && phase === "brief" && !rebriefs
                            ? "We started a draft. It's thin: add one edge case, then send it. Echo builds from exactly what you write."
                            : rebriefs
                              ? "Echo's last patch didn't hold. Say what it got wrong, and what done means."
                              : "Your brief is what Echo builds from. A vague brief gets vague code."}
                      </p>
                      {BRIEF_FIELDS.map((f) => (
                        <label key={f.key} className="block">
                          <span className="mb-1 block text-small font-semibold">{f.label}</span>
                          <textarea
                            className="block min-h-[64px] w-full resize-y rounded-md border border-border-default bg-bg-surface px-3 py-2 text-body placeholder:text-text-muted focus:border-brand-amber focus:outline-none disabled:opacity-60"
                            placeholder={f.hint}
                            value={brief[f.key]}
                            maxLength={BRIEF_FIELD_MAX}
                            disabled={phase !== "brief" || busy}
                            onChange={(e) => setBrief((b) => ({ ...b, [f.key]: e.target.value }))}
                          />
                        </label>
                      ))}
                      {briefInfo && (
                        <div className="rounded-md border border-border-default bg-bg-surface p-4 text-small">
                          <p className="mb-2">
                            Brief score <span className="font-mono text-brand-amber">{briefInfo.score}</span>/100
                          </p>
                          <p className="text-text-secondary">
                            Your brief covered <span className="font-mono text-text-primary">{briefInfo.coveredCount}</span> of {briefInfo.rubricSize} things this mission cares about. Which ones is for you to work out.
                          </p>
                          {briefInfo.feedback && <p className="mt-2 text-text-primary">{briefInfo.feedback}</p>}
                        </div>
                      )}
                      {phase === "brief" && (
                        <div className="flex items-center justify-between">
                          <span className="text-small text-text-subtle">{manual ? "" : `Generating costs ${ENERGY.generate} energy.`}</span>
                          <span className="flex gap-2">
                            {state.mission.briefDraft && !manual && !rebriefs && (
                              <Button
                                type="button"
                                variant="ghost"
                                disabled={busy}
                                onClick={() => void submitBrief({ goal: "", constraints: "", edgeCases: "", doneWhen: "" })}
                              >
                                Skip, let Echo guess
                              </Button>
                            )}
                            <Button type="submit" disabled={(!briefReady && !state.mission.briefDraft) || busy}>
                              {manual ? "Start coding" : "Send to Echo"}
                            </Button>
                          </span>
                        </div>
                      )}
                    </form>
                  </div>
                )}

                {tab === "code" && (
                  <div className="flex h-full flex-col">
                    {fileNames.length > 1 && (
                      <div className="flex gap-1 border-b border-border-default px-3 py-1.5" role="group" aria-label="Files">
                        {fileNames.map((f) => (
                          <button key={f} onClick={() => setActiveFile(f)} aria-pressed={f === activeFile} className={cx("rounded-sm px-2 py-1 font-mono text-small", f === activeFile ? "bg-bg-raised text-text-primary" : "text-text-secondary hover:text-text-primary")}>
                            {f}
                          </button>
                        ))}
                      </div>
                    )}
                    {briefInfo && (phase === "review" || phase === "verify") && (
                      <div className="flex items-center gap-4 border-b border-border-default bg-bg-surface px-4 py-2 text-small motion-safe:animate-[uh-in_300ms_var(--ease-ui)]">
                        <span>
                          Brief <span className="font-mono font-semibold text-brand-amber">{briefInfo.score}</span>
                          <span className="text-text-subtle">/100</span>
                        </span>
                        <span className="text-text-secondary">
                          covered <span className="font-mono text-text-primary">{briefInfo.coveredCount}</span> of {briefInfo.rubricSize}
                        </span>
                        {briefInfo.feedback && <span className="min-w-0 flex-1 truncate text-text-secondary" title={briefInfo.feedback}>{briefInfo.feedback}</span>}
                        <button type="button" className="ml-auto shrink-0 text-text-subtle underline underline-offset-2 hover:text-text-primary" onClick={() => setTab("brief")}>
                          See brief
                        </button>
                      </div>
                    )}
                    {phase === "generate" && patch && typedRows !== undefined ? (
                      <div className="relative min-h-0 flex-1 overflow-auto">
                        <ReviewDiff before={starter[activeFile] ?? ""} after={patch.files[activeFile] ?? ""} file={activeFile} flagged={[]} typed={typedRows} disabled />
                        <Button variant="secondary" size="sm" className="absolute right-3 bottom-3" onClick={skipTyping}>
                          <FastForward size={14} /> Skip
                        </Button>
                      </div>
                    ) : phase === "generate" ? (
                      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-center">
                        <EchoCore state="thinking" size={48} />
                        <p className="font-mono text-code text-text-secondary">echo is reading your brief…</p>
                      </div>
                    ) : (phase === "review" || phase === "verify") && patch ? (
                      <div className="min-h-0 flex-1 overflow-auto">
                        <ReviewDiff before={starter[activeFile] ?? ""} after={patch.files[activeFile] ?? ""} file={activeFile} flagged={flagged} onToggle={phase === "review" ? toggleFlag : undefined} disabled={busy} />
                      </div>
                    ) : phase === "brief" ? (
                      <div className="min-h-0 flex-1">
                        <CodeEditor path={activeFile} value={files[activeFile] ?? ""} readOnly />
                      </div>
                    ) : (
                      <div className="min-h-0 flex-1">
                        <CodeEditor
                          path={activeFile}
                          value={files[activeFile] ?? ""}
                          readOnly={running}
                          onChange={(v) => {
                            editsRef.current = true;
                            setFiles((f) => ({ ...f, [activeFile]: v }));
                          }}
                        />
                      </div>
                    )}
                    {phase === "verify" && (
                      <div className="max-h-[50%] space-y-3 overflow-auto border-t border-border-default bg-bg-surface p-4">
                        <p className="text-small text-text-secondary">
                          Echo cites these as facts. Check each one in the <button type="button" className="text-data-cyan underline underline-offset-2" onClick={() => setTab("docs")}>Docs</button> tab before you review the patch.
                        </p>
                        <VerifyClaims claims={claims} calls={claimCalls} onChange={setClaimCalls} disabled={busy} />
                        <div className="flex justify-end">
                          <Button size="sm" disabled={!canSubmitVerify || busy} onClick={() => void submitVerify()}>
                            Done verifying
                          </Button>
                        </div>
                      </div>
                    )}
                    {phase === "review" && (
                      <div className="space-y-3 border-t border-border-default bg-bg-surface p-4">
                        {patch && <TrustMeter confidence={patch.confidence} />}
                        <div className="flex items-center gap-2">
                          <Button variant={verdict === "approve" ? "primary" : "secondary"} size="sm" aria-pressed={verdict === "approve"} onClick={() => setVerdict("approve")}>
                            <ThumbsUp size={14} /> Approve
                          </Button>
                          <Button variant={verdict === "reject" ? "danger" : "secondary"} size="sm" aria-pressed={verdict === "reject"} onClick={() => setVerdict("reject")}>
                            <ThumbsDown size={14} /> Reject
                          </Button>
                          <span className="flex-1" />
                          {flagged.length > 0 && !echoOffline && (
                            <Button variant="echo" size="sm" disabled={energy < ENERGY.why} onClick={() => void askEcho("why", flagged[flagged.length - 1]!.line)}>
                              Why line {flagged[flagged.length - 1]!.line}? · {ENERGY.why}
                            </Button>
                          )}
                        </div>
                        {verdict === "reject" && (
                          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Flaw category">
                            {CATEGORIES.map((c) => (
                              <button
                                key={c.id}
                                role="radio"
                                aria-checked={category === c.id}
                                onClick={() => setCategory(c.id)}
                                className={cx("rounded-full border px-3 py-1 text-small", category === c.id ? "border-status-incident text-status-incident" : "border-border-default text-text-secondary hover:text-text-primary")}
                              >
                                {c.label}
                              </button>
                            ))}
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <span className="text-small text-text-subtle">
                            {verdict === "reject"
                              ? flagged.length
                                ? `${flagged.length} line${flagged.length > 1 ? "s" : ""} flagged${category ? "" : " · pick a flaw type"}`
                                : "Click a line in the diff to flag it."
                              : verdict === "approve"
                                ? "No feedback until it ships. That's the job."
                                : "Pick Approve or Reject first."}
                          </span>
                          <Button size="sm" disabled={!canSubmitReview || busy} onClick={() => void submitReview()}>
                            Submit review
                          </Button>
                        </div>
                      </div>
                    )}
                    {phase === "deploy" && (
                      <div className="space-y-3 border-t border-border-default bg-bg-surface p-4">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-small text-text-secondary">
                            {manual
                              ? "Write it, then deploy. The tests run in your browser."
                              : type === "outage"
                                ? "Echo dropped mid-patch. Finish it, then deploy. What ships is what runs tonight."
                                : verdict === "reject"
                                  ? "You rejected it, so it's yours. Fix it by hand, or re-brief Echo for a new patch."
                                  : "Approved. Deploy it as is."}
                          </span>
                          <Button onClick={() => void deploy()} disabled={running || busy}>
                            {running ? <Cube size={16} pulse label="Running" /> : <Rocket size={16} />} Deploy
                          </Button>
                        </div>
                        {(canProve || canRebrief) && (
                          <div className="flex flex-wrap items-center gap-2">
                            {canProve && (
                              <Button variant="secondary" size="sm" onClick={addProof} disabled={running}>
                                <FlaskConical size={14} /> {files[PROOF_FILE] !== undefined ? "Open proof test" : "Prove it with a test"}
                              </Button>
                            )}
                            {canRebrief && (
                              <Button variant="echo" size="sm" onClick={() => void rebrief()} disabled={running || busy}>
                                <RefreshCw size={14} /> Re-brief Echo · {ENERGY.generate}
                              </Button>
                            )}
                            {canProve && <span className="text-small text-text-subtle">A test that fails on Echo&apos;s patch and passes on your fix earns up to {10} review points.</span>}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {tab === "docs" && <DocsPanel />}

                {tab === "echo" && (
                  <EchoPanel
                    log={echoLog}
                    phase={phase}
                    status={aiStatus}
                    offline={echoOffline}
                    pending={echoPending}
                    energy={energy}
                    hintCount={state.mission.hintCount}
                    flaggedLine={flagged[flagged.length - 1]?.line}
                    speed={echoSpeed}
                    onAsk={(q) => void askFree(q)}
                    onHint={() => void askEcho("hint")}
                  />
                )}
              </div>
              {tab !== "echo" && !manual && <EchoDock last={lastEcho} unread={unread} offline={echoOffline} onOpen={() => setTab("echo")} />}
            </>
          )}
        </section>
      </div>

      <Drawer open={drawerOpen} onToggle={() => setDrawerOpen((o) => !o)} tab={drawerTab} onTab={setDrawerTab} logs={logs} results={results} running={running} error={runError} />
    </div>
  );
}
