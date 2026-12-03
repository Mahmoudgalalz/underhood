import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Check, Star } from "lucide-react";
import { getProfile } from "@/lib/profile";
import { RankChip } from "@/components/ui/Game";
import { LicenseBadge } from "@/components/game/LicenseBadge";
import { Wordmark } from "@/components/shell/Wordmark";
import { buttonClass } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { ProfilePostmortems } from "@/components/profile/Postmortems";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const { handle } = await params;
  const p = await getProfile(handle.toLowerCase());
  if (!p) return { title: "Not on the map · Underhood" };
  const earned = p.licenses.filter((l) => l.state !== "locked").length;
  const description = `${p.rank[0]!.toUpperCase()}${p.rank.slice(1)} · ${p.xp} XP · ${earned} license${earned === 1 ? "" : "s"} on Underhood.`;
  return { title: `${p.handle} · Underhood`, description, openGraph: { title: `${p.handle} on Underhood`, description, images: [{ url: "/og.png", width: 1200, height: 630 }] } };
}

export default async function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const p = await getProfile(handle.toLowerCase());
  if (!p) notFound();
  const accuracy = p.reviews.total ? Math.round((p.reviews.correct / p.reviews.total) * 100) : null;
  const done = p.missions.filter((m) => m.status === "passed" || m.status === "mastered").length;
  return (
    <div className="min-h-dvh">
      <header className="flex h-14 items-center justify-between border-b border-border-default px-6">
        <Wordmark />
        <a href="/play/intro" className={buttonClass("primary", "sm")}>
          Play the first mission
        </a>
      </header>
      <main className="mx-auto max-w-[880px] space-y-8 px-6 py-12">
        <section className="flex items-center gap-6">
          <div className="flex size-20 items-center justify-center overflow-hidden rounded-full border border-border-strong bg-bg-raised">
            {p.image ? <img src={p.image} alt="" className="size-full object-cover" /> : <span className="font-display text-display-sm uppercase">{p.handle[0]}</span>}
          </div>
          <div>
            <h1 className="font-display text-display-sm font-semibold">{p.handle}</h1>
            <div className="mt-2 flex items-center gap-3">
              <RankChip rank={p.rank} />
              <span className="font-mono text-small text-text-secondary">{p.xp} XP</span>
              <span className="text-small text-text-subtle">on shift since {new Date(p.joined).toLocaleDateString("en", { month: "short", year: "numeric" })}</span>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-3 gap-4" aria-label="Stats">
          <Stat label="Review accuracy" value={accuracy === null ? "–" : `${accuracy}%`} hint={`${p.reviews.correct} of ${p.reviews.total} verdicts right`} />
          <Stat label="Missions repaired" value={`${done}`} hint={`of ${p.missions.length} in The Loop`} />
          <Stat label="Licenses" value={`${p.licenses.filter((l) => l.state !== "locked").length}`} hint={`of ${p.licenses.length}`} />
        </section>

        <section className="rounded-lg border border-border-default bg-bg-surface p-6">
          <h2 className="mb-4 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">licenses</h2>
          <ul className="grid grid-cols-3 gap-4">
            {p.licenses.map((l) => (
              <li key={l.id} className="flex items-center gap-3">
                <LicenseBadge state={l.state} label={l.name} size={48} />
                <div>
                  <p className={cx("font-semibold", l.state === "locked" && "text-text-subtle")}>{l.name}</p>
                  <p className="text-small text-text-secondary">{l.state === "locked" ? "Not yet proven" : l.state === "delegated" ? "Delegated to Echo" : "Earned"}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-lg border border-border-default bg-bg-surface p-6">
          <h2 className="mb-4 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">the loop</h2>
          <ol className="divide-y divide-border-default">
            {p.missions.map((m) => (
              <li key={m.id} className="flex items-center justify-between py-2.5">
                <span className={cx(!m.status && "text-text-subtle")}>{m.title}</span>
                <span className="flex items-center gap-2 text-small">
                  {m.postmortem && <span className="rounded-sm border border-data-cyan px-1.5 font-mono text-[11px] text-data-cyan uppercase">postmortem</span>}
                  {m.status === "mastered" ? (
                    <span className="flex items-center gap-1 text-brand-amber">
                      <Star size={14} fill="currentColor" /> Mastered
                    </span>
                  ) : m.status === "passed" ? (
                    <span className="flex items-center gap-1 text-status-success">
                      <Check size={14} /> Passed
                    </span>
                  ) : (
                    <span className="text-text-subtle">{m.status === "failed" ? "Attempted" : "Not yet"}</span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <ProfilePostmortems handle={p.handle} />
      </main>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-lg border border-border-default bg-bg-surface p-5">
      <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">{label}</p>
      <p className="mt-1 font-display text-display-sm font-semibold tabular-nums">{value}</p>
      <p className="text-small text-text-secondary">{hint}</p>
    </div>
  );
}
