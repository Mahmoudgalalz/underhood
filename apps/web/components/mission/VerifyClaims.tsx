"use client";
import { cx } from "../ui/cx";

export type ClaimCall = { id: string; real: boolean };

/**
 * Hunt missions, the Verify step: Echo's factual claims about APIs, one row each, marked "Exists"
 * or "Made up" after checking the docs. Radio groups, so it works by keyboard and screen reader.
 */
export function VerifyClaims({
  claims,
  calls,
  onChange,
  disabled,
}: {
  claims: { id: string; text: string }[];
  calls: ClaimCall[];
  onChange: (c: ClaimCall[]) => void;
  disabled?: boolean;
}) {
  const set = (id: string, real: boolean) => onChange([...calls.filter((c) => c.id !== id), { id, real }]);
  return (
    <ol className="space-y-3">
      {claims.map((c, i) => {
        const call = calls.find((x) => x.id === c.id);
        return (
          <li key={c.id} className="rounded-md border border-border-default bg-bg-base p-3">
            <p className="mb-2 text-small">
              <span className="font-mono text-text-subtle">claim {i + 1} · </span>
              <span className="text-echo-violet">{c.text}</span>
            </p>
            <div className="flex gap-2" role="radiogroup" aria-label={`Claim ${i + 1}`}>
              {[
                { real: true, label: "Exists" },
                { real: false, label: "Made up" },
              ].map((o) => (
                <button
                  key={o.label}
                  type="button"
                  role="radio"
                  aria-checked={call?.real === o.real}
                  disabled={disabled}
                  onClick={() => set(c.id, o.real)}
                  className={cx(
                    "rounded-full border px-3 py-1 text-small",
                    call?.real === o.real ? (o.real ? "border-status-success text-status-success" : "border-status-incident text-status-incident") : "border-border-default text-text-secondary hover:text-text-primary",
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
