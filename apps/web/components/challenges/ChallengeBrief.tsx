import { missions } from "@underhood/content";
import { KIND_LABEL, type ChallengeKind } from "@/lib/challenges";

export const fmtWhen = (ms: number) =>
  `${new Date(ms).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC", hour12: false })} UTC`;

/** Plain text with blank-line paragraphs and "- " bullets. No HTML from the body is rendered. */
export function BodyText({ text }: { text: string }) {
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="space-y-3 text-text-secondary">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*[-*] /.test(l)))
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {lines.map((l, j) => (
                <li key={j}>{l.replace(/^\s*[-*] /, "")}</li>
              ))}
            </ul>
          );
        return (
          <p key={i} className="max-w-[68ch] whitespace-pre-line">
            {b}
          </p>
        );
      })}
    </div>
  );
}

export function kindLine(c: { kind: ChallengeKind; missionId?: string | null; parMinutes?: number | null; review?: { count: number; timeLimitSec: number; maxAttempts: number } | null }) {
  const mission = c.missionId ? missions.find((m) => m.id === c.missionId) : null;
  if (c.kind === "review" && c.review)
    return `${c.review.count} snippets · ${Math.round(c.review.timeLimitSec / 60)} minutes · ${c.review.maxAttempts} ${c.review.maxAttempts === 1 ? "run" : "runs"}`;
  if (c.kind === "speedrun") return `Mission ${mission?.order ?? ""}: ${mission?.title ?? c.missionId} · par ${c.parMinutes} min`;
  return `Mission ${mission?.order ?? ""}: ${mission?.title ?? c.missionId}`;
}

/** The brief: kind, title, summary, dates and body. Shared by the challenge page and the admin preview. */
export function ChallengeBrief({
  c,
  headingId,
}: {
  c: { title: string; summary: string; body: string; kind: ChallengeKind; startsAt: number; endsAt: number; missionId?: string | null; parMinutes?: number | null; review?: { count: number; timeLimitSec: number; maxAttempts: number } | null };
  headingId?: string;
}) {
  return (
    <section aria-labelledby={headingId}>
      <p className="font-mono text-small text-brand-amber">
        Weekly challenge · {KIND_LABEL[c.kind]}
      </p>
      <h1 id={headingId} className="mt-2 font-display text-display-sm font-semibold">
        {c.title}
      </h1>
      <p className="mt-2 max-w-[60ch] text-body">{c.summary}</p>
      <dl className="mt-4 grid max-w-[640px] grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-small">
        <dt className="text-text-subtle">Format</dt>
        <dd>{kindLine(c)}</dd>
        <dt className="text-text-subtle">Opens</dt>
        <dd>{fmtWhen(c.startsAt)}</dd>
        <dt className="text-text-subtle">Closes</dt>
        <dd>{fmtWhen(c.endsAt)}</dd>
      </dl>
      {c.body.trim() && (
        <div className="mt-6">
          <BodyText text={c.body} />
        </div>
      )}
    </section>
  );
}
