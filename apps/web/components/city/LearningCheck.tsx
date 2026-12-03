"use client";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { learningCheck } from "@underhood/content/learning-check";
import type { LearningCheckQuestion } from "@underhood/content/schema";
import { api } from "@/lib/client/api";
import { learningCheckAnswered } from "@/lib/client/analytics";
import { GUEST_INTRO_KEY, loadGuest } from "@/lib/client/guest";
import { ordered } from "@/lib/client/progress";
import type { Me } from "@/lib/client/me";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { cx } from "../ui/cx";

type When = "pre" | "post";
type Result = { score: number; at: number };
type Store = { pre?: Result; post?: Result };
const LOCAL = "underhood.learningCheck";
const DISMISSED = (w: When) => `underhood.learningCheck.dismissed.${w}`;
const Q = learningCheck.questions;
const preMission = ordered.find((m) => m.sortOrder === learningCheck.preAfterMission);
const nextMission = ordered.find((m) => m.sortOrder === learningCheck.preAfterMission + 1);
const postMission = ordered.find((m) => m.sortOrder === learningCheck.postAfterMission);

const readLocal = (): Store => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL) ?? "{}") as Store;
  } catch {
    return {};
  }
};
const cleared = (me: Me, id?: string) => !!id && ["passed", "mastered"].includes(me.progress?.[id]?.status ?? "");

/**
 * The learning check card for the city hub and the district view: "Quick check before mission 1"
 * once mission 0 is done and mission 1 isn't started, and "See how far you've come" once mission 8
 * passes. Dismissible. Results go to localStorage for guests and to settings.learningCheck for
 * signed-in players (a guest's earlier result is carried over on the first signed-in view).
 */
export function LearningCheckCard({ me, className }: { me: Me | null; className?: string }) {
  const [when, setWhen] = useState<When | null>(null);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<Store>({});

  useEffect(() => {
    if (!me) return;
    let live = true;
    void (async () => {
      const local = readLocal();
      const account = me.user?.settings.learningCheck ?? {};
      // Carry a guest's pre-check into the account once.
      if (me.user && local.pre && !account.pre) void api("/api/me", { method: "PATCH", json: { settings: { learningCheck: { pre: local.pre } } } }).catch(() => {});
      const store: Store = me.user ? { pre: account.pre ?? local.pre, post: account.post } : local;
      const introDone = me.user ? cleared(me, preMission?.id) : (await loadGuest<{ phase: string }>(GUEST_INTRO_KEY))?.phase === "done";
      const nextStarted = !!nextMission && !!me.progress?.[nextMission.id];
      let w: When | null = null;
      if (me.user && cleared(me, postMission?.id) && !store.post) w = "post";
      else if (introDone && !nextStarted && !store.pre) w = "pre";
      if (w && localStorage.getItem(DISMISSED(w))) w = null;
      if (live) (setSaved(store), setWhen(w));
    })();
    return () => {
      live = false;
    };
  }, [me]);

  if (!when) return null;
  const dismiss = () => (localStorage.setItem(DISMISSED(when), "1"), setWhen(null));
  return (
    <div role="note" className={cx("relative rounded-lg border border-data-cyan/60 bg-bg-surface p-5", className)}>
      <button onClick={dismiss} aria-label="Dismiss" className="absolute top-3 right-3 text-text-subtle hover:text-text-primary">
        <X size={16} />
      </button>
      <p className="font-mono text-[11px] tracking-[0.08em] text-data-cyan uppercase">{when === "pre" ? "before mission 1" : "after mission 8"}</p>
      <p className="mt-1 pr-6 font-semibold">{when === "pre" ? `Quick check before mission 1 (${Q.length} questions, 2 minutes)` : "See how far you've come"}</p>
      <p className="mt-1 text-small text-text-secondary">
        {when === "pre" ? "No score, no XP. We ask the same questions after mission 8 so you can see what changed." : `The same ${Q.length} questions you answered before mission 1.`}
      </p>
      <Button size="sm" variant="secondary" className="mt-3" onClick={() => setOpen(true)}>
        {when === "pre" ? "Take the check" : "Take it again"}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} label={learningCheck.title}>
        <Quiz
          when={when}
          before={saved.pre}
          signedIn={!!me?.user}
          onDone={(r) => {
            const next = { ...saved, [when]: r };
            setSaved(next);
            localStorage.setItem(LOCAL, JSON.stringify({ ...readLocal(), [when]: r }));
            if (me?.user) void api("/api/me", { method: "PATCH", json: { settings: { learningCheck: { [when]: r } } } }).catch(() => {});
            learningCheckAnswered(when, r.score);
          }}
          onClose={() => (setOpen(false), setWhen(null))}
        />
      </Modal>
    </div>
  );
}

type Answer = number | string[] | undefined;
const isRight = (q: LearningCheckQuestion, a: Answer) =>
  q.kind === "multiple-choice" ? a === q.answer : Array.isArray(a) && a.length === q.answer.length && a.every((x, i) => x === q.answer[i]);

function Quiz({ when, before, onDone, onClose }: { when: When; before?: Result; signedIn: boolean; onDone: (r: Result) => void; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>(() => Q.map(() => undefined));
  const [result, setResult] = useState<Result | null>(null);
  const q = Q[i]!;
  const a = answers[i];
  const set = (v: Answer) => setAnswers((xs) => xs.map((x, n) => (n === i ? v : x)));
  const complete = q.kind === "multiple-choice" ? a !== undefined : Array.isArray(a) && a.length === q.options.length;

  function finish() {
    const r = { score: Q.filter((qq, n) => isRight(qq, answers[n])).length, at: Date.now() };
    setResult(r);
    onDone(r);
  }

  if (result)
    return (
      <div className="w-[min(560px,calc(100vw-32px))] space-y-4 rounded-lg border border-border-default bg-bg-raised p-8" aria-live="polite">
        <h2 className="font-display text-heading font-semibold">
          {result.score} of {Q.length}
        </h2>
        {when === "pre" ? (
          <p className="text-text-secondary">Saved. The answers stay hidden for now: you&apos;ll see them after mission 8, when you take the same check again.</p>
        ) : (
          <>
            {before && (
              <p className="text-text-secondary">
                Before mission 1: {before.score} of {Q.length}. Now: {result.score} of {Q.length}.
                {result.score > before.score ? " That's the loop, under your hands." : result.score === before.score ? " Same score. The answers below show where to look." : " Lower than before. Check the answers below."}
              </p>
            )}
            <ol className="space-y-2">
              {Q.map((qq, n) => {
                const ok = isRight(qq, answers[n]);
                return (
                  <li key={qq.id} className="flex gap-2 text-small">
                    <span className={ok ? "text-status-success" : "text-status-incident"}>{ok ? "✓ Right:" : "✗ Missed:"}</span>
                    <span>
                      <span className="font-semibold">{qq.topic}.</span>{" "}
                      {qq.kind === "multiple-choice" ? qq.choices[qq.answer] : <span className="font-mono">{qq.answer.join(" → ")}</span>}
                    </span>
                  </li>
                );
              })}
            </ol>
          </>
        )}
        <div className="flex justify-end">
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    );

  return (
    <div className="w-[min(620px,calc(100vw-32px))] space-y-4 rounded-lg border border-border-default bg-bg-raised p-8">
      <div className="flex items-center justify-between">
        <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">
          {learningCheck.title} · {i + 1} of {Q.length} · {q.topic}
        </p>
        <button onClick={onClose} aria-label="Close" className="text-text-subtle hover:text-text-primary">
          <X size={16} />
        </button>
      </div>
      {i === 0 && <p className="text-small text-text-secondary">{learningCheck.intro}</p>}
      <h2 className="font-semibold">{q.prompt}</h2>
      {q.code && <pre className="overflow-auto rounded-md border border-border-default bg-bg-base p-4 font-mono text-code">{q.code}</pre>}
      {q.kind === "multiple-choice" ? (
        <div role="radiogroup" aria-label={q.prompt} className="space-y-2">
          {q.choices.map((c, n) => (
            <button
              key={n}
              role="radio"
              aria-checked={a === n}
              onClick={() => set(n)}
              className={cx("block w-full rounded-md border px-3 py-2.5 text-left text-small", a === n ? "border-brand-amber bg-brand-amber/8" : "border-border-strong hover:bg-bg-surface")}
            >
              {c}
            </button>
          ))}
        </div>
      ) : (
        <Order options={q.options} value={(a as string[] | undefined) ?? []} onChange={set} />
      )}
      <div className="flex justify-between">
        <Button variant="ghost" disabled={i === 0} onClick={() => setI(i - 1)}>
          Back
        </Button>
        {i < Q.length - 1 ? (
          <Button disabled={!complete} onClick={() => setI(i + 1)}>
            Next
          </Button>
        ) : (
          <Button disabled={!complete} onClick={finish}>
            Finish
          </Button>
        )}
      </div>
    </div>
  );
}

/** Tap the lines in the order they print. Keyboard: Tab to a line, Enter to add it. */
function Order({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" aria-label="Lines to place">
        {options.map((o) => {
          const used = value.includes(o);
          return (
            <button
              key={o}
              disabled={used}
              onClick={() => onChange([...value, o])}
              className="rounded-sm border border-data-cyan px-3 py-1.5 font-mono text-small text-data-cyan disabled:opacity-30"
            >
              {o}
            </button>
          );
        })}
      </div>
      <div className="flex min-h-10 flex-wrap items-center gap-2 rounded-md border border-dashed border-border-strong p-2" aria-live="polite" aria-label="Your order">
        {value.length ? (
          value.map((o, n) => (
            <span key={o} className="font-mono text-small">
              {n + 1}. {o}
            </span>
          ))
        ) : (
          <span className="text-small text-text-subtle">Your order appears here.</span>
        )}
        {value.length > 0 && (
          <button onClick={() => onChange([])} className="ml-auto text-small text-text-secondary underline hover:text-text-primary">
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
