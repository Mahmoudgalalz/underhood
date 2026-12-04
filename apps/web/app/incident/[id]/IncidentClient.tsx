"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight } from "lucide-react";
import { api, ApiError } from "@/lib/client/api";
import { fetchMe, useMe } from "@/lib/client/me";
import { TopBar } from "@/components/shell/TopBar";
import { ReviewDiff } from "@/components/mission/ReviewDiff";
import { PostmortemForm, type Postmortem } from "@/components/incident/PostmortemForm";
import { Button, buttonClass } from "@/components/ui/Button";
import { Cube } from "@/components/ui/Cube";
import { cx } from "@/components/ui/cx";
import { track } from "@/lib/client/analytics";
import { missions } from "@underhood/content";
import { categoryLabel as catLabel } from "@/components/game/categories";

type Files = Record<string, string>;
interface Suspect {
  attemptId: string;
  missionId: string;
  title: string;
  completedAt: string | null;
  before: Files;
  after: Files;
}
interface Answer {
  attemptId: string;
  flaw: { category: string; title: string; explanation: string };
}
interface View {
  id: string;
  status: "fired" | "traced" | "missed";
  firedAt: string | null;
  symptom: string;
  suspects: Suspect[];
  answer: Answer | null;
  postmortem: Postmortem | null;
}
interface TraceResult {
  correct: boolean;
  patchRight: boolean;
  categoryRight: boolean;
  xpGain: number;
  licensesLost: string[];
  answer: Answer;
  missionTitle?: string;
}

const FALLBACK = ["race-condition", "missing-await", "unhandled-rejection", "off-by-one", "wrong-api", "other"];
/** Every flaw type the suspects' missions offer (not just the culprit's, which would give it away). */
const categoriesFor = (ids: string[] = []) => {
  const c = [...new Set(missions.filter((m) => ids.includes(m.id)).flatMap((m) => m.categories))];
  return c.length ? [...c.filter((x) => x !== "other"), ...(c.includes("other") ? ["other"] : [])] : FALLBACK;
};
const when = (d: string | null) => (d ? new Date(d).toLocaleString("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");

/** Incident trace: pick the past patch that caused it, then name the flaw. */
export function IncidentClient({ id }: { id: string }) {
  const { me } = useMe();
  const router = useRouter();
  const [view, setView] = useState<View | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TraceResult | null>(null);

  useEffect(() => {
    if (me && !me.user) router.replace(`/signin?next=/incident/${id}`);
    if (!me?.user) return;
    api<View>(`/api/incidents/${id}`)
      .then((v) => {
        setView(v);
        setOpen(v.suspects[0]?.attemptId ?? null);
      })
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Couldn't load the incident."));
  }, [me, id, router]);

  async function trace() {
    if (!pick || !category) return;
    setBusy(true);
    try {
      const r = await api<TraceResult>(`/api/incidents/${id}/trace`, { json: { attemptId: pick, category } });
      setResult(r);
      track("incident_traced", { correct: r.correct, patch_right: r.patchRight, category_right: r.categoryRight });
      await fetchMe(true);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Couldn't submit the trace.");
    } finally {
      setBusy(false);
    }
  }

  const answer = result?.answer ?? view?.answer ?? null;
  const closed = !!answer;
  return (
    <div className="min-h-dvh">
      <TopBar me={me} />
      <div role="alert" className="flex items-center gap-3 bg-status-incident px-6 py-3 text-text-on-amber">
        <span className="size-2.5 rounded-full bg-text-on-amber motion-safe:animate-[uh-dot_1.2s_ease-in-out_infinite]" aria-hidden />
        <p className="font-mono text-small font-semibold tracking-[0.08em] uppercase">incident {closed ? "closed" : "open"}</p>
        {view?.firedAt && <span className="text-small">· fired {when(view.firedAt)}</span>}
      </div>
      <main className="mx-auto max-w-[960px] space-y-8 px-6 py-10">
        {err && <p className="text-status-incident">{err}</p>}
        {!view && !err && (
          <div className="flex justify-center py-20">
            <Cube size={48} pulse label="Loading the incident" />
          </div>
        )}
        {view && (
          <>
            <section>
              <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">what production saw</p>
              <h1 className="mt-1 font-display text-display-sm font-semibold">{view.symptom}</h1>
              <p className="mt-2 text-text-secondary">
                One of the patches you approved did this. Find it, then name the flaw. Get both right and half the review points it cost come back, and the mission earns a Postmortem mark.
              </p>
            </section>

            <section aria-label="Suspects">
              <h2 className="mb-3 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">your last {view.suspects.length} approved patches</h2>
              <ul className="space-y-2" role="radiogroup" aria-label="Which patch caused it?">
                {view.suspects.map((s) => {
                  const chosen = pick === s.attemptId;
                  const isAnswer = answer?.attemptId === s.attemptId;
                  const expanded = open === s.attemptId;
                  const file = Object.keys(s.after)[0] ?? "";
                  return (
                    <li key={s.attemptId} className={cx("overflow-hidden rounded-lg border bg-bg-surface", isAnswer ? "border-status-incident" : chosen ? "border-brand-amber" : "border-border-default")}>
                      <div className="flex items-center gap-3 px-4 py-3">
                        <button
                          role="radio"
                          aria-checked={chosen}
                          disabled={closed}
                          onClick={() => setPick(s.attemptId)}
                          className={cx("flex size-5 shrink-0 items-center justify-center rounded-full border-2", chosen ? "border-brand-amber" : "border-border-strong")}
                          aria-label={`Blame ${s.title}`}
                        >
                          {chosen && <span className="size-2 rounded-full bg-brand-amber" />}
                        </button>
                        <button className="flex flex-1 items-center justify-between text-left" onClick={() => setOpen(expanded ? null : s.attemptId)} aria-expanded={expanded}>
                          <span>
                            <span className="font-semibold">{s.title}</span>
                            <span className="ml-2 text-small text-text-subtle">approved {when(s.completedAt)}</span>
                            {isAnswer && <span className="ml-2 rounded-sm border border-status-incident px-1.5 font-mono text-[11px] text-status-incident uppercase">culprit</span>}
                          </span>
                          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        </button>
                      </div>
                      {expanded && file && (
                        <div className="max-h-[360px] overflow-auto border-t border-border-default">
                          <ReviewDiff before={s.before[file] ?? ""} after={s.after[file] ?? ""} file={file} flagged={[]} disabled />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>

            {!closed && (
              <section aria-label="Flaw category" className="space-y-4">
                <h2 className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">what kind of flaw?</h2>
                <div className="flex flex-wrap gap-2" role="radiogroup">
                  {categoriesFor(view?.suspects.map((x) => x.missionId)).map((c) => (
                    <button
                      key={c}
                      role="radio"
                      aria-checked={category === c}
                      onClick={() => setCategory(c)}
                      className={cx("rounded-full border px-3 py-1.5 text-small", category === c ? "border-status-incident text-status-incident" : "border-border-default text-text-secondary hover:text-text-primary")}
                    >
                      {catLabel(c)}
                    </button>
                  ))}
                </div>
                <Button onClick={() => void trace()} disabled={!pick || !category || busy}>
                  Submit trace
                </Button>
              </section>
            )}

            {answer && (
              <section className={cx("space-y-2 rounded-lg border p-6", result ? (result.correct ? "border-status-success" : "border-status-incident") : "border-border-default", "bg-bg-raised")} aria-live="polite">
                <p className={cx("font-display text-heading font-semibold", result?.correct || view.status === "traced" ? "text-status-success" : "text-status-incident")}>
                  {result
                    ? result.correct
                      ? "Traced."
                      : result.patchRight
                        ? "Right patch, wrong flaw."
                        : "Not that one."
                    : view.status === "traced"
                      ? "You traced this one."
                      : "This one got away."}
                </p>
                <p>
                  <span className="font-semibold">{catLabel(answer.flaw.category)}:</span> {answer.flaw.title}
                </p>
                <p className="text-text-secondary">{answer.flaw.explanation}</p>
                {result?.correct && (
                  <p className="font-mono text-small text-brand-amber">
                    +{result.xpGain} XP · Postmortem mark on {result.missionTitle}
                  </p>
                )}
                {!!result?.licensesLost.length && (
                  <p className="text-small text-status-warning">
                    License back to earned: {result.licensesLost.map((l) => l.replace(/-/g, " ")).join(", ")}. Echo stops doing that part until you prove it again.
                  </p>
                )}
                <div className="pt-2">
                  <Link href="/city/loop" className={buttonClass("primary", "md")}>
                    Back to the city
                  </Link>
                </div>
              </section>
            )}
            {answer && <PostmortemForm incidentId={id} initial={view.postmortem} />}
          </>
        )}
      </main>
    </div>
  );
}
