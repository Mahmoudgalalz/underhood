import type { Metadata } from "next";
import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { schema } from "@underhood/db";
import { KIND_LABEL, phaseOf } from "@/lib/challenges";
import { requireAdminPage } from "@/lib/admin";
import { db } from "@/lib/env";
import { AppShell } from "@/components/challenges/AppShell";
import { AdminNav } from "@/components/admin/AdminNav";
import { fmtWhen } from "@/components/challenges/ChallengeBrief";
import { buttonClass } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Weekly challenges · Admin · Underhood", robots: { index: false } };
const W = schema.weeklyChallenges;

function statusLabel(c: { status: string; startsAt: Date | number; endsAt: Date | number }) {
  if (c.status !== "published") return c.status;
  const p = phaseOf(c);
  return p === "upcoming" ? "scheduled" : p;
}
const TONE: Record<string, string> = {
  draft: "border-border-strong text-text-secondary",
  scheduled: "border-data-cyan-dark text-text-primary",
  live: "border-status-success text-text-primary",
  ended: "border-border-default text-text-subtle",
  archived: "border-border-default text-text-subtle",
};

export default async function AdminChallengesPage() {
  await requireAdminPage();
  const rows = await db()
    .select({
      id: W.id,
      slug: W.slug,
      title: W.title,
      kind: W.kind,
      status: W.status,
      startsAt: W.startsAt,
      endsAt: W.endsAt,
      entries: sql<number>`(select count(*) from challenge_entries e where e.challenge_id = ${W.id} and e.time_ms is not null)`,
      emails: sql<number>`(select count(*) from email_sends s where s.kind = 'challenge-announce' and s.ref_id = ${W.id} and s.status = 'sent')`,
    })
    .from(W)
    .orderBy(desc(W.startsAt))
    .limit(200);
  return (
    <AppShell wide>
      <AdminNav current="/admin/challenges" />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-display-sm font-semibold">Weekly challenges</h1>
        <Link href="/admin/challenges/new" className={buttonClass("primary", "md")}>
          New challenge
        </Link>
      </div>
      {rows.length ? (
        <table className="mt-6 w-full text-small">
          <thead className="text-left text-text-subtle">
            <tr>
              <th scope="col" className="py-2 font-medium">
                Title
              </th>
              <th scope="col" className="py-2 font-medium">
                Kind
              </th>
              <th scope="col" className="py-2 font-medium">
                Status
              </th>
              <th scope="col" className="py-2 font-medium">
                Window (UTC)
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Players
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Emails
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const s = statusLabel(r);
              return (
                <tr key={r.id} className="border-t border-border-default">
                  <th scope="row" className="py-2 pr-3 text-left font-normal">
                    <Link href={`/admin/challenges/${r.id}`} className="font-semibold hover:underline">
                      {r.title}
                    </Link>
                    <span className="block font-mono text-[12px] text-text-subtle">{r.slug}</span>
                  </th>
                  <td className="py-2">{KIND_LABEL[r.kind]}</td>
                  <td className="py-2">
                    <span className={cx("rounded-full border px-2 py-0.5 text-[12px]", TONE[s])}>{s}</span>
                  </td>
                  <td className="py-2 text-text-secondary">
                    {fmtWhen(+r.startsAt)} – {fmtWhen(+r.endsAt)}
                  </td>
                  <td className="py-2 text-right font-mono tabular-nums">{r.entries}</td>
                  <td className="py-2 text-right font-mono tabular-nums">{r.emails}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="mt-6 text-text-secondary">No challenges yet. Make the first one: it saves as a draft until you publish it.</p>
      )}
    </AppShell>
  );
}
