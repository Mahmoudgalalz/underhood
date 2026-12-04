import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminPage } from "@/lib/admin";
import { adminStats } from "@/lib/admin-stats";
import { AppShell } from "@/components/challenges/AppShell";
import { AdminNav } from "@/components/admin/AdminNav";
import { ColumnChart, Meter, Stat } from "@/components/admin/ColumnChart";
import { DAILY_CAP } from "@/lib/grader";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin · Underhood", robots: { index: false } };

const h2 = "font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase";
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
const when = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");

/** Analytics from D1 (gameplay data). PostHog holds the funnel events (docs/ANALYTICS.md). */
export default async function AdminPage() {
  await requireAdminPage();
  const s = await adminStats();
  return (
    <AppShell wide>
      <AdminNav current="/admin" />
      <h1 className="mt-4 font-display text-display-sm font-semibold">Dashboard</h1>
      <p className="mt-1 text-small text-text-subtle">From D1, as of {when(Date.parse(s.generatedAt))} UTC. Days are UTC. Reload for fresh numbers.</p>

      <section aria-label="Headline numbers" className="mt-6 grid grid-cols-6 gap-3 max-xl:grid-cols-3 max-sm:grid-cols-2">
        <Stat label="Players" value={s.players.total} note={`${s.players.verified} verified email`} />
        <Stat label="New this week" value={s.players.new7} note="signed up, last 7 days" />
        <Stat label="Active today" value={s.active.today} note="played anything" />
        <Stat label="Weekly active" value={s.active.wau} note={`${s.active.mau} in 30 days`} />
        <Stat label="Echo calls today" value={s.ai.calls} note={`${s.ai.users} players · cap ${DAILY_CAP} each`} />
        <Stat label="Reports" value={s.reports.length >= 50 ? "50+" : s.reports.length} note="newest below" />
      </section>

      <section aria-label="Trends" className="mt-6 grid grid-cols-2 gap-4 max-lg:grid-cols-1">
        <ColumnChart title="Signups per day, last 30 days" data={s.signups} unit="signups" />
        <ColumnChart title="Active players per day, last 30 days" data={s.dau} unit="players" />
      </section>

      <section aria-labelledby="funnel-title" className="mt-10">
        <h2 id="funnel-title" className={h2}>
          Mission funnel, in city order
        </h2>
        <p className="mt-1 text-small text-text-subtle">Distinct players per mission. Median is of each player&apos;s best finished total.</p>
        <div className="mt-3 space-y-6">
          {s.funnel.map((d) => (
            <div key={d.id} className="overflow-x-auto rounded-lg border border-border-default">
              <table className="w-full table-fixed text-small">
                <caption className="bg-bg-surface px-4 py-2 text-left font-semibold">{d.name}</caption>
                <thead className="text-left text-text-subtle">
                  <tr className="border-t border-border-default">
                    <th scope="col" className="w-[34%] px-4 py-2 font-medium">
                      Mission
                    </th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">
                      Started
                    </th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">
                      Passed
                    </th>
                    <th scope="col" className="px-4 py-2 font-medium">
                      Pass rate
                    </th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">
                      Mastered
                    </th>
                    <th scope="col" className="px-4 py-2 text-right font-medium">
                      Median score
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {d.missions.length ? (
                    d.missions.map((m) => (
                      <tr key={m.id} className="border-t border-border-default">
                        <th scope="row" className="px-4 py-1.5 text-left font-normal">
                          <span className="font-mono text-text-subtle">{m.order}</span> {m.title}
                        </th>
                        <td className="px-4 py-1.5 text-right font-mono tabular-nums">{m.started}</td>
                        <td className="px-4 py-1.5 text-right font-mono tabular-nums">{m.passed}</td>
                        <td className="px-4 py-1.5">
                          <span className="flex items-center gap-2">
                            <Meter value={m.passed} max={m.started} label={`${pct(m.passed, m.started)} of starters passed`} />
                            <span className="font-mono tabular-nums text-text-secondary">{pct(m.passed, m.started)}</span>
                          </span>
                        </td>
                        <td className="px-4 py-1.5 text-right font-mono tabular-nums">{m.mastered}</td>
                        <td className="px-4 py-1.5 text-right font-mono tabular-nums">{m.median ?? "–"}</td>
                      </tr>
                    ))
                  ) : (
                    <tr className="border-t border-border-default">
                      <td colSpan={6} className="px-4 py-2 text-text-subtle">
                        No missions in this district yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </section>

      <section aria-label="Modes and incidents" className="mt-10 grid grid-cols-3 gap-4 max-lg:grid-cols-1">
        <Panel title="Incidents">
          <Row k="Fired, all time" v={s.incidents.fired} />
          <Row k="Traced" v={`${s.incidents.traced} (${pct(s.incidents.traced, s.incidents.fired)})`} />
          <Row k="Waiting to be traced" v={s.incidents.waiting} />
          <Row k="Missed" v={s.incidents.missed} />
          <Row k="Scheduled, not fired yet" v={s.incidents.scheduled} />
          <Row k="Traced this week" v={s.incidents.tracedWeek} />
        </Panel>
        <Panel title="Daily Diff">
          <Row k="Played today" v={s.daily.today} />
          <Row k="Plays, last 7 days" v={s.daily.week} />
          <Row k="Players, last 7 days" v={s.daily.players} />
          <Row k="Line found" v={pct(s.daily.correct, s.daily.week)} />
        </Panel>
        <Panel title={`Gauntlet, ISO week ${s.gauntlet.week}`}>
          <Row k="Runs started" v={s.gauntlet.runs} />
          <Row k="Runs finished" v={s.gauntlet.finished} />
          <Row k="Players" v={s.gauntlet.players} />
          <Row k="Best score" v={s.gauntlet.best === null ? "–" : `${s.gauntlet.best}/10`} />
        </Panel>
      </section>

      <section aria-labelledby="ch-title" className="mt-10">
        <div className="flex items-baseline justify-between">
          <h2 id="ch-title" className={h2}>
            Weekly challenges
          </h2>
          <Link href="/admin/challenges" className="text-small text-text-secondary hover:text-text-primary hover:underline">
            Manage challenges
          </Link>
        </div>
        {s.challenges.length ? (
          <table className="mt-3 w-full text-small">
            <thead className="text-left text-text-subtle">
              <tr>
                <th scope="col" className="py-2 font-medium">
                  Challenge
                </th>
                <th scope="col" className="py-2 font-medium">
                  Status
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Players scored
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Runs
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Emails sent
                </th>
              </tr>
            </thead>
            <tbody>
              {s.challenges.map((c) => (
                <tr key={c.id} className="border-t border-border-default">
                  <th scope="row" className="py-1.5 text-left font-normal">
                    <Link href={`/admin/challenges/${c.id}`} className="hover:underline">
                      {c.title}
                    </Link>{" "}
                    <span className="text-text-subtle">· {c.kind}</span>
                  </th>
                  <td className="py-1.5">{c.status === "published" ? (Date.now() < c.starts_at ? "scheduled" : Date.now() > c.ends_at ? "ended" : "live") : c.status}</td>
                  <td className="py-1.5 text-right font-mono tabular-nums">{c.entries}</td>
                  <td className="py-1.5 text-right font-mono tabular-nums">{c.runs}</td>
                  <td className="py-1.5 text-right font-mono tabular-nums">{c.emails}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-3 text-small text-text-subtle">None published yet.</p>
        )}
      </section>

      <section aria-label="Waitlists" className="mt-10 grid grid-cols-2 gap-4 max-lg:grid-cols-1">
        <Panel title="Teams waitlist">
          {s.waitlist.length ? s.waitlist.map((w) => <Row key={w.team_size ?? "none"} k={w.team_size ? `Team of ${w.team_size}` : "Size not given"} v={w.n} />) : <Empty />}
        </Panel>
        <Panel title="District waitlist">{s.districtWaitlist.length ? s.districtWaitlist.map((w) => <Row key={w.district_id} k={w.name} v={w.n} />) : <Empty />}</Panel>
      </section>

      <section aria-labelledby="reports-title" className="mt-10">
        <h2 id="reports-title" className={h2}>
          Reports, newest first
        </h2>
        {s.reports.length ? (
          <ul className="mt-3 space-y-2">
            {s.reports.map((r) => (
              <li key={r.id} className="rounded-lg border border-border-default p-3">
                <p className="flex flex-wrap gap-x-3 text-[12px] text-text-subtle">
                  <span className="font-mono">{when(r.created_at)}</span>
                  <span className="font-mono">{r.page}</span>
                  <span>{r.handle ?? "guest"}</span>
                  {r.attempt_id && <span className="font-mono">attempt {r.attempt_id.slice(0, 8)}</span>}
                </p>
                <p className="mt-1 text-small whitespace-pre-wrap">{r.text}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-small text-text-subtle">No reports.</p>
        )}
      </section>
    </AppShell>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border-default bg-bg-surface p-4">
      <h2 className="font-semibold">{title}</h2>
      <dl className="mt-2 space-y-1 text-small">{children}</dl>
    </section>
  );
}
function Row({ k, v }: { k: string; v: string | number }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-text-secondary">{k}</dt>
      <dd className="font-mono tabular-nums">{v}</dd>
    </div>
  );
}
const Empty = () => <p className="text-small text-text-subtle">Nobody yet.</p>;
