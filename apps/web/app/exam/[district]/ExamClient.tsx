"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, Check, Clock, Lock } from "lucide-react";
import { DRILL_DISTRICTS, type ExamAnswers, type ExamResult, type PublicPaper } from "@underhood/game";
import { districts } from "@underhood/content";
import { useMe } from "@/lib/client/me";
import { api, ApiError } from "@/lib/client/api";
import { track } from "@/lib/client/analytics";
import { TopBar } from "@/components/shell/TopBar";
import { Wordmark } from "@/components/shell/Wordmark";
import { Order } from "@/components/mission/Ownership";
import { ReviewDiff, type FlaggedLine } from "@/components/mission/ReviewDiff";
import { Button, buttonClass } from "@/components/ui/Button";
import { EnergyGauge } from "@/components/ui/Game";
import { Tabs } from "@/components/ui/Tabs";
import { cx } from "@/components/ui/cx";
import { BAND_LABEL, CATEGORY_LABEL, CERT_BLURB, CERT_TITLE, formatDate, type ExamAttempt, type ExamStatus } from "@/components/exam/shared";

type OpenAttempt = Extract<ExamAttempt, { state: "open" }>;
type ReviewDraft = { verdict?: "approve" | "reject"; category?: string; lines: FlaggedLine[] };
type Draft = { drills: Record<string, string[]>; review: Record<string, ReviewDraft>; incident: { candidate?: string; category?: string } };
type Section = "drills" | "review" | "incident" | "submit";
const emptyDraft = (): Draft => ({ drills: {}, review: {}, incident: {} });
const draftKey = (id: string) => `underhood.exam.${id}`;

/** /exam/[district]: eligibility and rules, then the focused exam screen. */
export function ExamClient({ district }: { district: string }) {
  const name = districts.find((d) => d.id === district)?.name ?? district;
  const { me } = useMe();
  const router = useRouter();
  const [status, setStatus] = useState<ExamStatus | null>(null);
  const [attempt, setAttempt] = useState<OpenAttempt | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const open = useCallback(
    async (id: string) => {
      const a = await api<ExamAttempt>(`/api/exam/attempts/${id}`);
      if (a.state === "submitted") router.replace(`/exam/${district}/result?id=${a.id}`);
      else setAttempt(a);
    },
    [router],
  );

  useEffect(() => {
    if (!me?.user) return;
    api<ExamStatus>(`/api/exam/${district}`)
      .then((s) => {
        setStatus(s);
        // the clock is already running on the server: go straight back in
        if (s.inProgress) return open(s.inProgress.id);
      })
      .catch((e) => setProblem((e as Error).message));
  }, [me, district, open]);

  const start = async () => {
    setStarting(true);
    setProblem(null);
    try {
      const r = await api<{ attemptId: string; resumed: boolean }>(`/api/exam/${district}`, { method: "POST" });
      if (!r.resumed) track("exam_started", { district });
      await open(r.attemptId);
    } catch (e) {
      setProblem(e instanceof ApiError && e.code === "too_soon" ? `Your next attempt opens ${formatDate(e.message)}.` : (e as Error).message);
    } finally {
      setStarting(false);
    }
  };

  if (attempt) return <ExamScreen district={district} attempt={attempt} timersOff={!!(me?.user?.settings as { timersOff?: boolean } | undefined)?.timersOff} />;

  return (
    <div className="min-h-dvh">
      <TopBar me={me} />
      <main className="mx-auto max-w-[760px] px-6 py-10">
        <Link href={`/city/${district}`} className="mb-4 inline-flex items-center gap-1 text-small text-text-secondary hover:text-text-primary">
          <ArrowLeft size={14} /> {name}
        </Link>
        <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">certificate · {name.toLowerCase()}</p>
        <h1 className="mb-2 font-display text-display-sm font-semibold">{CERT_TITLE[district] ?? name}: certification exam</h1>
        <p className="mb-6 text-text-secondary">A certificate from Underhood that says you can {CERT_BLURB[district] ?? "review this district's code without an AI in the room"}.</p>

        <section className="mb-6 rounded-lg border border-border-default bg-bg-surface p-5" aria-label="How the exam works">
          <ul className="space-y-2 text-body">
            <li>30 minutes from the moment you start. Echo is offline for all of it.</li>
            <li>{DRILL_DISTRICTS.includes(district) ? "8 order drills, a" : "A"} review set of up to 6 patches (some are clean) and one incident trace.</li>
            <li>Every answer is checked on the server. Pass mark 80%: merit from 88%, distinction from 95%.</li>
            <li>One attempt every 7 days, with a fresh set each time.</li>
          </ul>
        </section>

        {problem && (
          <p role="alert" className="mb-4 rounded-md border border-status-incident px-3 py-2 text-small text-status-incident">
            {problem}
          </p>
        )}
        {!me ? (
          <p className="text-text-secondary">Loading…</p>
        ) : !me.user ? (
          <div className="flex items-center gap-3">
            <Link href={`/signin?next=/exam/${district}`} className={buttonClass("primary", "md")}>
              Sign in to take the exam
            </Link>
          </div>
        ) : !status ? (
          <p className="text-text-secondary">Checking eligibility…</p>
        ) : status.certificate ? (
          <p className="text-body">
            You hold this certificate ({BAND_LABEL[status.certificate.band]}, {status.certificate.score}%).{" "}
            <Link href={`/verify/${status.certificate.id}`} className="text-brand-amber underline">
              {status.certificate.id}
            </Link>
          </p>
        ) : !status.licensesOk ? (
          <div>
            <p className="mb-2 text-body">The exam opens once you hold every license in the district.</p>
            <ul className="space-y-1">
              {status.licenses.map((l) => (
                <li key={l.id} className={cx("flex items-center gap-2 text-small", l.held ? "text-text-primary" : "text-text-subtle")}>
                  {l.held ? <Check size={14} className="text-status-success" aria-hidden /> : <Lock size={14} aria-hidden />}
                  {l.name}
                  <span className="sr-only">{l.held ? " (held)" : " (not yet)"}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : status.nextAttemptAt ? (
          <p className="text-body">
            Your next attempt opens {formatDate(status.nextAttemptAt)}.{" "}
            {status.last?.submitted && (
              <Link href={`/exam/${district}/result?id=${status.last.id}`} className="text-brand-amber underline">
                See your last result
              </Link>
            )}
          </p>
        ) : (
          <Button size="lg" onClick={start} disabled={starting}>
            Start the 30-minute exam
          </Button>
        )}
      </main>
    </div>
  );
}

function useCountdown(deadline: string, serverNow: string) {
  // the server's clock is the one that counts: correct for this machine's offset once
  const offset = useMemo(() => new Date(serverNow).getTime() - Date.now(), [serverNow]);
  const end = new Date(deadline).getTime();
  const [left, setLeft] = useState(() => end - (Date.now() + offset));
  useEffect(() => {
    const t = setInterval(() => setLeft(end - (Date.now() + offset)), 1000);
    return () => clearInterval(t);
  }, [end, offset]);
  return Math.max(0, left);
}
const mmss = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** The focused exam screen: sections as tabs, a countdown, and a check-before-submit page. */
function ExamScreen({ district, attempt, timersOff }: { district: string; attempt: OpenAttempt; timersOff: boolean }) {
  const router = useRouter();
  const { paper } = attempt;
  const hasDrills = attempt.paper.drills.length > 0;
  const [section, setSection] = useState<Section>(hasDrills ? "drills" : "review");
  const [draft, setDraft] = useState<Draft>(() => {
    try {
      return { ...emptyDraft(), ...JSON.parse(sessionStorage.getItem(draftKey(attempt.id)) ?? "{}") };
    } catch {
      return emptyDraft();
    }
  });
  const [submitting, setSubmitting] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const left = useCountdown(attempt.deadline, attempt.serverNow);
  const submitted = useRef(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(draftKey(attempt.id), JSON.stringify(draft));
    } catch {}
  }, [draft, attempt.id]);

  const submit = useCallback(async () => {
    if (submitted.current) return;
    submitted.current = true;
    setSubmitting(true);
    setProblem(null);
    const body: ExamAnswers = {
      drills: Object.fromEntries(paper.drills.map((d) => [d.key, draft.drills[d.key] ?? d.options])),
      review: Object.fromEntries(
        Object.entries(draft.review)
          .filter(([, r]) => r.verdict)
          .map(([k, r]) => [k, { verdict: r.verdict!, category: r.verdict === "reject" ? r.category : undefined, lines: r.verdict === "reject" ? r.lines : [] }]),
      ),
      incident: draft.incident,
    };
    try {
      const r = await api<{ result: ExamResult }>(`/api/exam/attempts/${attempt.id}/submit`, { json: body });
      track("exam_submitted", { score: r.result.score, passed: r.result.passed });
      sessionStorage.removeItem(draftKey(attempt.id));
      router.replace(`/exam/${district}/result?id=${attempt.id}`);
    } catch (e) {
      if (e instanceof ApiError && (e.code === "time_up" || e.code === "already_submitted")) return router.replace(`/exam/${district}/result?id=${attempt.id}`);
      submitted.current = false;
      setSubmitting(false);
      setProblem((e as Error).message);
    }
  }, [attempt.id, draft, paper, router]);

  // the server stops accepting at the deadline plus a short grace: hand in what's there at zero
  useEffect(() => {
    if (left <= 0) void submit();
  }, [left, submit]);

  const counts = {
    drills: paper.drills.filter((d) => draft.drills[d.key]).length,
    review: paper.review.filter((r) => draft.review[r.key]?.verdict).length,
    incident: (draft.incident.candidate ? 1 : 0) + (draft.incident.category ? 1 : 0),
  };
  const warn = left < 5 * 60_000;
  const tabs: { id: Section; label: string; badge?: React.ReactNode }[] = [
    ...(hasDrills ? [{ id: "drills" as const, label: "Order drills", badge: <Count n={counts.drills} of={paper.drills.length} /> }] : []),
    { id: "review", label: "Review set", badge: <Count n={counts.review} of={paper.review.length} /> },
    { id: "incident", label: "Incident trace", badge: <Count n={counts.incident} of={2} /> },
    { id: "submit", label: "Check and submit" },
  ];
  const go = (s: Section) => {
    setSection(s);
    setConfirm(false);
    requestAnimationFrame(() => document.getElementById(`panel-${s}`)?.focus());
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-[var(--uh-z-overlay)] flex h-14 items-center justify-between gap-6 border-b border-border-default bg-bg-base/95 px-6 backdrop-blur">
        <div className="flex items-center gap-4">
          <Wordmark href={`/city/${district}`} />
          <span className="text-small text-text-secondary">Certification exam · {districts.find((d) => d.id === district)?.name}</span>
        </div>
        <div className="flex items-center gap-6">
          <EnergyGauge energy={0} offline />
          {timersOff ? (
            <span className="text-small text-text-subtle">Timer hidden (Settings)</span>
          ) : (
            <span className={cx("flex items-center gap-1.5 font-mono text-body tabular-nums", warn ? "text-status-warning" : "text-text-primary")} aria-label={`Time left ${mmss(left)}`}>
              <Clock size={16} aria-hidden /> {mmss(left)}
              {warn && <span className="text-small">left</span>}
            </span>
          )}
          <span className="sr-only" aria-live="polite">
            {left > 0 && left <= 60_000 ? "One minute left." : left > 0 && left <= 5 * 60_000 ? "Five minutes left." : ""}
          </span>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1100px] flex-1 px-6 py-6">
        <Tabs tabs={tabs} value={section} onChange={go} label="Exam sections" />
        {problem && (
          <p role="alert" className="mt-4 rounded-md border border-status-incident px-3 py-2 text-small text-status-incident">
            {problem}
          </p>
        )}
        <div role="tabpanel" id={`panel-${section}`} aria-labelledby={`tab-${section}`} tabIndex={-1} className="pt-6 outline-none">
          {section === "drills" && <DrillsSection paper={paper} draft={draft} setDraft={setDraft} />}
          {section === "review" && <ReviewSection paper={paper} draft={draft} setDraft={setDraft} />}
          {section === "incident" && <IncidentSection paper={paper} draft={draft} setDraft={setDraft} />}
          {section === "submit" && (
            <div className="max-w-[640px] space-y-4">
              <h2 className="font-display text-heading font-semibold">Check before you submit</h2>
              <ul className="space-y-2 text-body">
                {hasDrills && (
                  <CheckRow done={counts.drills === paper.drills.length} onGo={() => go("drills")}>
                    Order drills: {counts.drills} of {paper.drills.length} arranged. Drills you didn&apos;t touch are submitted in the order shown.
                  </CheckRow>
                )}
                <CheckRow done={counts.review === paper.review.length} onGo={() => go("review")}>
                  Review set: {counts.review} of {paper.review.length} verdicts.
                  {paper.review.some((r) => draft.review[r.key]?.verdict === "reject" && (!draft.review[r.key]?.category || !draft.review[r.key]?.lines.length)) && " Some rejections have no category or flagged line."}
                </CheckRow>
                <CheckRow done={counts.incident === 2} onGo={() => go("incident")}>
                  Incident trace: {draft.incident.candidate ? "patch picked" : "no patch picked"}, {draft.incident.category ? "category named" : "no category"}.
                </CheckRow>
              </ul>
              <p className="text-small text-text-secondary">Answers can&apos;t change after you submit. Your next attempt opens 7 days after you started this one.</p>
              {!confirm ? (
                <Button onClick={() => setConfirm(true)} disabled={submitting}>
                  Submit the exam
                </Button>
              ) : (
                <div className="flex items-center gap-3" role="group" aria-label="Confirm submit">
                  <Button onClick={submit} disabled={submitting} autoFocus>
                    Yes, submit now
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirm(false)} disabled={submitting}>
                    Keep working
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
        {section !== "submit" && (
          <div className="mt-8 flex justify-end">
            <Button variant="secondary" onClick={() => go(tabs[tabs.findIndex((t) => t.id === section) + 1]!.id)}>
              Next section
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function Count({ n, of }: { n: number; of: number }) {
  return (
    <span className={cx("font-mono text-[11px]", n === of ? "text-status-success" : "text-text-subtle")}>
      {n}/{of}
      <span className="sr-only"> answered</span>
    </span>
  );
}

function CheckRow({ done, onGo, children }: { done: boolean; onGo: () => void; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      {done ? <Check size={18} className="mt-0.5 shrink-0 text-status-success" aria-label="Complete" /> : <AlertTriangle size={18} className="mt-0.5 shrink-0 text-status-warning" aria-label="Incomplete" />}
      <span className="flex-1">{children}</span>
      <button type="button" onClick={onGo} className="shrink-0 text-small text-text-secondary underline hover:text-text-primary">
        Go there
      </button>
    </li>
  );
}

type SectionProps = { paper: PublicPaper; draft: Draft; setDraft: React.Dispatch<React.SetStateAction<Draft>> };

function DrillsSection({ paper, draft, setDraft }: SectionProps) {
  return (
    <div className="space-y-6">
      <p className="text-body text-text-secondary">Put each snippet&apos;s lines in the order they print, first to last.</p>
      {paper.drills.map((d, i) => (
        <fieldset key={d.key} className="rounded-lg border border-border-default bg-bg-surface p-5">
          <legend className="sr-only">Drill {i + 1}</legend>
          <p className="mb-2 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">
            drill {i + 1} of {paper.drills.length}
          </p>
          <pre className="mb-3 overflow-auto rounded-md bg-bg-base p-3 font-mono text-code text-text-primary">{d.code}</pre>
          <Order options={draft.drills[d.key] ?? d.options} onChange={(order) => setDraft((x) => ({ ...x, drills: { ...x.drills, [d.key]: order } }))} />
        </fieldset>
      ))}
    </div>
  );
}

function CategoryPicker({ name, value, onChange, categories }: { name: string; value?: string; onChange: (c: string) => void; categories: string[] }) {
  return (
    <div role="radiogroup" aria-label="Flaw category" className="flex flex-wrap gap-2">
      {categories.map((c) => (
        <label key={c} className={cx("flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-small", value === c ? "border-brand-amber bg-brand-amber/8" : "border-border-strong hover:bg-bg-raised")}>
          <input type="radio" name={name} checked={value === c} onChange={() => onChange(c)} className="accent-brand-amber" />
          {CATEGORY_LABEL[c] ?? c}
        </label>
      ))}
    </div>
  );
}

function ReviewSection({ paper, draft, setDraft }: SectionProps) {
  const update = (key: string, f: (r: ReviewDraft) => ReviewDraft) => setDraft((x) => ({ ...x, review: { ...x.review, [key]: f(x.review[key] ?? { lines: [] }) } }));
  return (
    <div className="space-y-8">
      <p className="text-body text-text-secondary">
        Echo wrote each of these patches. Some are clean. Approve the clean ones; reject the flawed ones with a category and at least one flagged line.
      </p>
      {paper.review.map((r, i) => {
        const d = draft.review[r.key] ?? { lines: [] };
        return (
          <section key={r.key} className="rounded-lg border border-border-default bg-bg-surface" aria-labelledby={`rev-${r.key}`}>
            <div className="p-5 pb-3">
              <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">
                patch {i + 1} of {paper.review.length}
              </p>
              <h3 id={`rev-${r.key}`} className="font-semibold">
                {r.title}
              </h3>
              <p className="text-small text-text-secondary">{r.objective}</p>
            </div>
            <div className="max-h-[420px] overflow-auto border-y border-border-default bg-bg-base">
              {r.files.map((f) => (
                <ReviewDiff
                  key={f.file}
                  before={f.before}
                  after={f.after}
                  file={f.file}
                  flagged={d.verdict === "reject" ? d.lines : []}
                  onToggle={
                    d.verdict === "reject"
                      ? (l) =>
                          update(r.key, (x) => ({
                            ...x,
                            lines: x.lines.some((y) => y.file === l.file && y.line === l.line) ? x.lines.filter((y) => !(y.file === l.file && y.line === l.line)) : [...x.lines, l],
                          }))
                      : undefined
                  }
                />
              ))}
            </div>
            <div className="space-y-3 p-5">
              <div role="radiogroup" aria-label={`Verdict on patch ${i + 1}`} className="flex gap-2">
                {(["approve", "reject"] as const).map((v) => (
                  <label
                    key={v}
                    className={cx(
                      "flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-small font-semibold",
                      d.verdict === v ? (v === "approve" ? "border-status-success text-status-success" : "border-status-incident text-status-incident") : "border-border-strong hover:bg-bg-raised",
                    )}
                  >
                    <input type="radio" name={`verdict-${r.key}`} checked={d.verdict === v} onChange={() => update(r.key, (x) => ({ ...x, verdict: v }))} className="accent-brand-amber" />
                    {v === "approve" ? "Approve" : "Reject"}
                  </label>
                ))}
              </div>
              {d.verdict === "reject" && (
                <>
                  <CategoryPicker name={`cat-${r.key}`} value={d.category} categories={paper.categories} onChange={(c) => update(r.key, (x) => ({ ...x, category: c }))} />
                  <p className="text-small text-text-subtle">
                    {d.lines.length ? `${d.lines.length} line${d.lines.length > 1 ? "s" : ""} flagged.` : "Select the line where the flaw lives in the diff above."}
                  </p>
                </>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function IncidentSection({ paper, draft, setDraft }: SectionProps) {
  const set = (p: Partial<Draft["incident"]>) => setDraft((x) => ({ ...x, incident: { ...x.incident, ...p } }));
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-lg border border-status-incident bg-status-incident/8 p-4" role="note">
        <AlertTriangle size={18} className="mt-0.5 shrink-0 text-status-incident" aria-hidden />
        <div>
          <p className="font-mono text-[11px] tracking-[0.08em] text-status-incident uppercase">incident</p>
          <p className="text-body text-text-primary">{paper.incident.symptom}</p>
        </div>
      </div>
      <p className="text-body text-text-secondary">One of these approved patches caused it. Pick the patch, then name the flaw.</p>
      <div role="radiogroup" aria-label="Which patch caused the incident" className="space-y-4">
        {paper.incident.candidates.map((c, i) => {
          const on = draft.incident.candidate === c.key;
          return (
            <label key={c.key} className={cx("block cursor-pointer overflow-hidden rounded-lg border bg-bg-surface", on ? "border-brand-amber" : "border-border-default hover:border-border-strong")}>
              <span className="flex items-center gap-3 px-4 py-3">
                <input type="radio" name="incident-patch" checked={on} onChange={() => set({ candidate: c.key })} className="accent-brand-amber" />
                <span className="font-semibold">Patch {i + 1}</span>
                <span className="font-mono text-small text-text-subtle">{c.files.map((f) => f.file).join(", ")}</span>
              </span>
              {c.files.map((f) => (
                <pre key={f.file} className="max-h-[320px] overflow-auto border-t border-border-default bg-bg-base p-4 font-mono text-code text-text-primary">
                  {f.code}
                </pre>
              ))}
            </label>
          );
        })}
      </div>
      <div>
        <p className="mb-2 font-semibold">What kind of flaw was it?</p>
        <CategoryPicker name="incident-category" value={draft.incident.category} categories={paper.categories} onChange={(c) => set({ category: c })} />
      </div>
    </div>
  );
}
