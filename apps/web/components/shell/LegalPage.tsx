import { TriangleAlert } from "lucide-react";
import { Wordmark } from "./Wordmark";

/**
 * Privacy and Terms. `draft` puts a visible line at the top until a lawyer has reviewed the text
 * (docs/LAUNCH.md); drop it when that's done.
 */
export function LegalPage({ title, updated, draft, children }: { title: string; updated?: string; draft?: boolean; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[720px] px-6 py-8">
      <Wordmark />
      <main
        className={[
          "mt-12 space-y-4 text-text-secondary",
          "[&_h2]:mt-10 [&_h2]:scroll-mt-8 [&_h2]:font-display [&_h2]:text-heading [&_h2]:font-semibold [&_h2]:text-text-primary",
          "[&_h3]:mt-6 [&_h3]:font-semibold [&_h3]:text-text-primary",
          "[&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5 [&_a]:text-text-primary [&_a]:underline [&_a:hover]:text-brand-amber [&_strong]:text-text-primary",
          "[&_table]:w-full [&_table]:text-small [&_td]:border-t [&_td]:border-border-default [&_td]:py-2 [&_td]:pr-3 [&_td]:align-top [&_th]:py-2 [&_th]:pr-3 [&_th]:text-left [&_th]:text-text-primary",
        ].join(" ")}
      >
        {draft && (
          <p role="note" className="flex items-start gap-2 rounded-md border border-status-warning bg-bg-surface p-3 text-small text-text-primary">
            <TriangleAlert size={16} className="mt-0.5 shrink-0 text-status-warning" aria-hidden />
            <span>
              <strong>Draft.</strong> This text has not been reviewed by a lawyer yet and will change before Underhood launches publicly.
            </span>
          </p>
        )}
        <h1 className="font-display text-display font-semibold text-text-primary">{title}</h1>
        {updated && <p className="font-mono text-small text-text-subtle">Last updated {updated}</p>}
        {children}
      </main>
    </div>
  );
}
