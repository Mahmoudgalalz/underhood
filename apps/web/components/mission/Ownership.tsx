"use client";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { Answer, PublicQuestion } from "@underhood/game";
import { cx } from "../ui/cx";

const KIND_LABEL: Record<string, string> = {
  "predict-order": "predict the order",
  explain: "explain it",
  "multiple-choice": "what breaks",
  requirements: "write the requirements",
  "design-note": "write a design note",
  "test-plan": "write a test plan",
  "review-comment": "write the review comment",
  "rollout-plan": "write a rollout plan",
  runbook: "write a runbook",
  postmortem: "write the postmortem",
  "commit-message": "write the commit message",
  delegated: "delegated to echo",
};

/** Phase 5 focus view: Echo is offline, no editor. Four question types, all keyboard-operable. */
export function Ownership({ questions, answers, onChange, disabled }: { questions: PublicQuestion[]; answers: Answer[]; onChange: (a: Answer[]) => void; disabled?: boolean }) {
  const get = (id: string) => answers.find((a) => a.id === id) ?? { id };
  const set = (a: Answer) => onChange([...answers.filter((x) => x.id !== a.id), a]);
  return (
    <div className="space-y-6">
      {questions.map((q, n) => (
        <fieldset key={q.id} className="rounded-lg border border-border-default bg-bg-surface p-5" disabled={disabled}>
          <legend className="sr-only">Question {n + 1}</legend>
          <p className="mb-1 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">
            question {n + 1} of {questions.length} · {KIND_LABEL[q.kind === "write" ? q.artifact : q.kind]}
          </p>
          <p className="mb-3 text-body text-text-primary">{q.prompt}</p>
          {q.kind === "delegated" && (
            <p className="mt-2 rounded-md border border-echo-violet/40 bg-echo-violet/8 px-3 py-2 text-small text-text-secondary">
              You hold the <span className="text-echo-violet">{q.skill.replace(/-/g, " ")}</span> license, so Echo answers this one. If an incident traces back to it and you miss the trace, the license drops back to earned.
            </p>
          )}
          {q.kind === "predict-order" && (
            <>
              <pre className="mb-3 overflow-auto rounded-md bg-bg-base p-3 font-mono text-code text-text-primary">{q.code}</pre>
              <Order options={get(q.id).order ?? q.options} onChange={(order) => set({ id: q.id, order })} />
            </>
          )}
          {q.kind === "multiple-choice" && (
            <div role="radiogroup" className="space-y-2">
              {q.choices.map((c, i) => {
                const on = get(q.id).choice === i;
                return (
                  <label key={i} className={cx("flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2", on ? "border-brand-amber bg-brand-amber/8" : "border-border-strong hover:bg-bg-raised")}>
                    <input type="radio" name={q.id} checked={on} onChange={() => set({ id: q.id, choice: i })} className="accent-brand-amber" />
                    <span>{c}</span>
                  </label>
                );
              })}
            </div>
          )}
          {q.kind === "explain" && (
            <textarea
              value={get(q.id).text ?? ""}
              onChange={(e) => set({ id: q.id, text: e.target.value })}
              maxLength={2000}
              rows={4}
              placeholder="In your own words. A couple of sentences is plenty."
              aria-label={q.prompt}
              className="w-full rounded-md border border-border-strong bg-bg-base p-3 text-body placeholder:text-text-subtle"
            />
          )}
          {q.kind === "write" && (
            <>
              <textarea
                value={get(q.id).text ?? ""}
                onChange={(e) => set({ id: q.id, text: e.target.value })}
                maxLength={6000}
                rows={10}
                placeholder={q.scaffold.length ? q.scaffold.map((h) => `${h}:\n`).join("\n") : "Write it the way you'd post it for your team."}
                aria-label={q.prompt}
                className="w-full rounded-md border border-border-strong bg-bg-base p-3 font-mono text-code placeholder:text-text-subtle"
              />
              <div className="mt-2 flex items-center justify-between gap-3 text-small text-text-subtle">
                <span>Any format works. It's graded on what it says, not on keywords.</span>
                {q.scaffold.length > 0 && !(get(q.id).text ?? "").trim() && (
                  <button type="button" onClick={() => set({ id: q.id, text: q.scaffold.map((h) => `${h}:\n`).join("\n") })} className="shrink-0 underline hover:text-text-primary">
                    Use the outline
                  </button>
                )}
              </div>
            </>
          )}
        </fieldset>
      ))}
    </div>
  );
}

export function Order({ options, onChange }: { options: string[]; onChange: (o: string[]) => void }) {
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= options.length) return;
    const next = [...options];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange(next);
  };
  return (
    <ol className="space-y-2" aria-label="Output order, first to last">
      {options.map((o, i) => (
        <li key={o} className="flex items-center gap-3 rounded-md border border-border-strong bg-bg-base px-3 py-2 font-mono text-code">
          <span className="w-5 text-text-subtle">{i + 1}</span>
          <span className="flex-1">{o}</span>
          <button type="button" aria-label={`Move ${o} up`} disabled={i === 0} onClick={() => move(i, -1)} className="flex size-7 items-center justify-center rounded-sm hover:bg-bg-raised disabled:opacity-30">
            <ArrowUp size={14} />
          </button>
          <button type="button" aria-label={`Move ${o} down`} disabled={i === options.length - 1} onClick={() => move(i, 1)} className="flex size-7 items-center justify-center rounded-sm hover:bg-bg-raised disabled:opacity-30">
            <ArrowDown size={14} />
          </button>
        </li>
      ))}
    </ol>
  );
}
