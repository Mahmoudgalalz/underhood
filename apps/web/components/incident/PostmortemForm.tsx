"use client";
import { useState } from "react";
import { Check, CircleDashed } from "lucide-react";
import { api, ApiError } from "@/lib/client/api";
import { track } from "@/lib/client/analytics";
import { Button } from "../ui/Button";
import { cx } from "../ui/cx";

export interface Postmortem {
  text: string;
  score: number;
  items: { label: string; covered: boolean; note?: string }[];
}

const LINES = [
  { label: "What broke", placeholder: "The badge printer showed [object Promise] because the name was used before the fetch settled." },
  { label: "Why review missed it", placeholder: "The diff looked complete and no test rendered a slow response." },
  { label: "What check would catch it", placeholder: "A test with a delayed fetch, and the no-floating-promises lint rule." },
];
const MAX = 280;

/**
 * Three lines after the trace, graded by rubric. Blameless: the questions are about the patch and
 * the review, never the person. Shows the per-line notes once graded.
 */
export function PostmortemForm({ incidentId, initial }: { incidentId: string; initial: Postmortem | null }) {
  const [lines, setLines] = useState(["", "", ""]);
  const [pm, setPm] = useState<Postmortem | null>(initial);
  const [feedback, setFeedback] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ postmortem: Postmortem; feedback?: string }>(`/api/incidents/${incidentId}/postmortem`, { json: { lines } });
      setPm(r.postmortem);
      setFeedback(r.feedback);
      track("postmortem_written", { score: r.postmortem.score });
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : "Couldn't save the postmortem.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="pm-title" className="space-y-4 rounded-lg border border-border-default bg-bg-surface p-6">
      <div>
        <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">blameless postmortem</p>
        <h2 id="pm-title" className="mt-1 font-display text-heading font-semibold">
          {pm ? "Your postmortem" : "Write it down in three lines"}
        </h2>
        {!pm && <p className="mt-1 text-small text-text-secondary">About the patch and the review, not about you. It goes on your public profile.</p>}
      </div>

      {pm ? (
        <div aria-live="polite" className="space-y-3">
          <ul className="space-y-3">
            {pm.items.map((it, i) => (
              <li key={it.label} className="flex gap-3">
                <span className={cx("mt-0.5 shrink-0", it.covered ? "text-status-success" : "text-status-warning")} aria-hidden>
                  {it.covered ? <Check size={16} /> : <CircleDashed size={16} />}
                </span>
                <div>
                  <p className="text-small font-semibold">
                    {it.label} <span className="sr-only">{it.covered ? "(covered)" : "(not yet covered)"}</span>
                  </p>
                  <p>{pm.text.split("\n")[i]}</p>
                  {it.note && <p className="text-small text-text-secondary">{it.note}</p>}
                </div>
              </li>
            ))}
          </ul>
          {feedback && <p className="text-small text-text-secondary">{feedback}</p>}
          <p className="font-mono text-small text-text-secondary">{pm.items.filter((i) => i.covered).length} of {pm.items.length} covered</p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {LINES.map((l, i) => (
            <label key={l.label} className="block">
              <span className="mb-1 flex justify-between text-small font-semibold">
                {l.label}
                <span className="font-mono font-normal text-text-subtle">
                  {lines[i]!.length}/{MAX}
                </span>
              </span>
              <input
                value={lines[i]}
                maxLength={MAX}
                required
                onChange={(e) => setLines((xs) => xs.map((x, n) => (n === i ? e.target.value : x)))}
                placeholder={l.placeholder}
                className="h-11 w-full rounded-md border border-border-strong bg-bg-base px-3 placeholder:text-text-subtle focus:border-brand-amber focus:outline-none"
              />
            </label>
          ))}
          {err && (
            <p role="alert" className="text-small text-status-incident">
              {err}
            </p>
          )}
          <Button type="submit" disabled={busy || lines.some((l) => l.trim().length < 3)}>
            {busy ? "Grading…" : "Submit postmortem"}
          </Button>
        </form>
      )}
    </section>
  );
}
