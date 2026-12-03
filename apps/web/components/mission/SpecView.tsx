import type { Spec } from "@underhood/content/schema";

const STAGE_LABEL: Record<Spec["stages"][number], string> = {
  requirements: "requirements",
  design: "design",
  implementation: "build",
  testing: "test",
  review: "review",
  release: "release",
  operations: "operate",
};

const Label = ({ children }: { children: React.ReactNode }) => <p className="mb-1 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">{children}</p>;

/**
 * The mission's declarative problem statement: what must be true, never how. Requirements are
 * Given / When / Then facts, tagged with the life-cycle stage they belong to.
 */
export function SpecView({ objective, spec }: { objective: string; spec: Spec }) {
  return (
    <div className="space-y-4">
      <div>
        <Label>objective</Label>
        <p className="text-body">{objective}</p>
      </div>
      <div>
        <Label>context</Label>
        <p className="text-small text-text-secondary">{spec.context}</p>
      </div>
      <div>
        <Label>life-cycle</Label>
        <ol className="flex flex-wrap items-center gap-1.5" aria-label="Life-cycle stages in this mission">
          {spec.stages.map((s, i) => (
            <li key={s} className="flex items-center gap-1.5">
              {i > 0 && <span aria-hidden className="text-text-muted">→</span>}
              <span className="rounded-full border border-border-strong px-2 py-0.5 font-mono text-[11px] text-text-secondary">{STAGE_LABEL[s]}</span>
            </li>
          ))}
        </ol>
      </div>
      <div>
        <Label>requirements</Label>
        <ul className="space-y-2">
          {spec.requirements.map((r) => (
            <li key={r.id} className="rounded-md border border-border-default bg-bg-surface px-3 py-2 text-small">
              <p className="mb-1 font-mono text-[11px] text-text-subtle">
                {r.id} · {STAGE_LABEL[r.stage]}
              </p>
              <dl className="grid grid-cols-[3rem_1fr] gap-x-2 gap-y-0.5">
                {r.given && (
                  <>
                    <dt className="font-mono text-text-subtle">given</dt>
                    <dd className="text-text-secondary">{r.given}</dd>
                  </>
                )}
                <dt className="font-mono text-text-subtle">when</dt>
                <dd className="text-text-secondary">{r.when}</dd>
                <dt className="font-mono text-brand-amber">then</dt>
                <dd className="text-text-primary">{r.then}</dd>
              </dl>
            </li>
          ))}
        </ul>
      </div>
      {spec.constraints.length > 0 && (
        <div>
          <Label>constraints</Label>
          <ul className="list-disc space-y-1 pl-5 text-small text-text-secondary">
            {spec.constraints.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      )}
      {spec.nonGoals.length > 0 && (
        <div>
          <Label>out of scope</Label>
          <ul className="list-disc space-y-1 pl-5 text-small text-text-subtle">
            {spec.nonGoals.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
