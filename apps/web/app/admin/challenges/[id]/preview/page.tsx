import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { requireAdminPage } from "@/lib/admin";
import { configOf, publicChallenge, publicReviewItems, reviewItems } from "@/lib/challenges-server";
import { db } from "@/lib/env";
import { AppShell } from "@/components/challenges/AppShell";
import { AdminNav } from "@/components/admin/AdminNav";
import { ChallengeBrief } from "@/components/challenges/ChallengeBrief";
import { CodeLines } from "@/components/review/CodeLines";
import { buttonClass } from "@/components/ui/Button";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Preview · Admin · Underhood", robots: { index: false } };

/** What players will see (the brief), the review set it picks, and the announcement email. */
export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const row = await db().query.weeklyChallenges.findFirst({ where: eq(schema.weeklyChallenges.id, (await params).id) });
  if (!row) notFound();
  const c = publicChallenge(row);
  const cfg = configOf(row);
  const items = cfg?.kind === "review" ? publicReviewItems(reviewItems(cfg.config)) : [];
  return (
    <AppShell wide>
      <AdminNav current="/admin/challenges" />
      <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-echo-violet/60 bg-bg-surface px-4 py-2 text-small">
        <span>Preview of a {row.status} challenge. Players see the brief, the time left and the standings.</span>
        <Link href={`/admin/challenges/${row.id}`} className={buttonClass("secondary", "sm")}>
          Back to editing
        </Link>
      </div>
      <div className="mt-8 grid grid-cols-[minmax(0,1fr)_500px] items-start gap-10 max-xl:grid-cols-1">
        <div className="min-w-0 space-y-8">
          <ChallengeBrief c={c} headingId="preview-title" />
          {!cfg && <p className="text-status-incident">The stored config is invalid for this kind. Fix it before publishing.</p>}
          {items.length > 0 && (
            <section aria-labelledby="set-title">
              <h2 id="set-title" className="font-display text-heading font-semibold">
                The review set ({items.length} snippets)
              </h2>
              <p className="mt-1 text-small text-text-subtle">Picked by the seed. Same for every player, in this order.</p>
              <ol className="mt-3 space-y-3">
                {items.map((it, i) => (
                  <li key={i}>
                    <details>
                      <summary className="cursor-pointer text-small">
                        {i + 1}. {it.file}
                      </summary>
                      <div className="mt-2">
                        <CodeLines file={it.file} code={it.code} selected={null} />
                      </div>
                    </details>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
        <section aria-labelledby="email-title">
          <h2 id="email-title" className="font-display text-heading font-semibold">
            Announcement email
          </h2>
          <iframe title="Announcement email preview" src={`/api/admin/challenges/${row.id}/email`} className="mt-3 h-[620px] w-full rounded-lg border border-border-default" />
        </section>
      </div>
    </AppShell>
  );
}
