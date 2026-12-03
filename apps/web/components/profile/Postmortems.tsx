import { Check, CircleDashed } from "lucide-react";
import { publicPostmortems } from "@/lib/postmortem";
import { cx } from "../ui/cx";

/** Public profile section: the player's latest written postmortems. Renders nothing if there are none. */
export async function ProfilePostmortems({ handle }: { handle: string }) {
  const list = await publicPostmortems(handle);
  if (!list.length) return null;
  return (
    <section className="rounded-lg border border-border-default bg-bg-surface p-6" aria-labelledby="pm-heading">
      <h2 id="pm-heading" className="mb-4 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">
        postmortems
      </h2>
      <ul className="space-y-5">
        {list.map((p) => (
          <li key={p.id}>
            <p className="font-semibold">
              {p.missionTitle}
              {p.flawTitle && <span className="font-normal text-text-secondary"> · {p.flawTitle}</span>}
            </p>
            <dl className="mt-2 space-y-1.5">
              {p.lines.map((l) => (
                <div key={l.label} className="grid grid-cols-[20px_180px_minmax(0,1fr)] gap-2 text-small max-sm:grid-cols-[20px_minmax(0,1fr)]">
                  <span className={cx("mt-0.5", l.covered ? "text-status-success" : "text-text-subtle")} aria-hidden>
                    {l.covered ? <Check size={14} /> : <CircleDashed size={14} />}
                  </span>
                  <dt className="text-text-secondary max-sm:sr-only">{l.label}</dt>
                  <dd>{l.text}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}
