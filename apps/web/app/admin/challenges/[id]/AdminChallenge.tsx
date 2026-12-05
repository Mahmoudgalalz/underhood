"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ChallengeKind } from "@/lib/challenges";
import { formatMs } from "@/lib/challenges";
import { api, ApiError } from "@/lib/client/api";
import { ChallengeEditor } from "@/components/admin/ChallengeEditor";
import { Avatar } from "@/components/ui/Avatar";
import { Button, buttonClass } from "@/components/ui/Button";
import { Cube } from "@/components/ui/Cube";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";

type Data = {
  challenge: {
    id: string;
    slug: string;
    title: string;
    summary: string;
    body: string;
    kind: ChallengeKind;
    config: Record<string, unknown>;
    startsAt: number;
    endsAt: number;
    status: "draft" | "published" | "archived";
    announcedAt: number | null;
    phase: "upcoming" | "live" | "ended";
  };
  entries: { userId: string; handle: string | null; email: string; avatarSeed: string; avatarImage: string | null; score: number; timeMs: number | null; attempts: number; updatedAt: number }[];
  emails: { sent: number; failed: number; pending: number; sentToday: number; perDay: number; perRun: number };
};

export function AdminChallenge({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState<null | "publish" | "archive" | "delete">(null);
  const [version, setVersion] = useState(0);

  const load = useCallback(
    () =>
      api<Data>(`/api/admin/challenges/${id}`).then(
        (x) => (setD(x), setVersion((v) => v + 1)),
        (e: Error) => setErr(e.message),
      ),
    [id],
  );
  useEffect(() => void load(), [load]);

  async function act(name: string, path: string, ok: (r: any) => string) {
    setBusy(name);
    try {
      const r = await api<any>(path, { method: "POST" });
      toast(ok(r), "success");
      await load();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "That didn't work.", "incident");
    } finally {
      setBusy("");
      setConfirm(null);
    }
  }

  if (err) return <p role="alert" className="mt-6 text-status-incident">{err}</p>;
  if (!d)
    return (
      <div className="flex justify-center py-20">
        <Cube size={40} pulse label="Loading" />
      </div>
    );
  const c = d.challenge;
  const state = c.status === "published" ? (c.phase === "upcoming" ? "scheduled" : c.phase) : c.status;
  const locked = c.status === "published" && c.phase !== "upcoming";

  return (
    <>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-display-sm font-semibold">{c.title}</h1>
          <p className="text-small text-text-secondary">
            <span className="rounded-full border border-border-strong px-2 py-0.5 text-[12px]">{state}</span>{" "}
            {c.status === "published" && (
              <Link href={`/challenges/${c.slug}`} className="ml-2 hover:underline">
                /challenges/{c.slug}
              </Link>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/admin/challenges/${c.id}/preview`} className={buttonClass("secondary", "md")}>
            Preview
          </Link>
          {c.status === "draft" && (
            <>
              <Button onClick={() => setConfirm("publish")} disabled={!!busy}>
                Publish
              </Button>
              <Button variant="ghost" onClick={() => setConfirm("delete")} disabled={!!busy}>
                Delete draft
              </Button>
            </>
          )}
          {c.status === "published" && (
            <Button variant="danger" onClick={() => setConfirm("archive")} disabled={!!busy}>
              Archive
            </Button>
          )}
        </div>
      </div>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)_340px] items-start gap-10 max-lg:grid-cols-1">
        <section aria-label="Edit">
          {c.status === "archived" ? (
            <p className="text-text-secondary">Archived. Players can&apos;t see it; entries are kept below.</p>
          ) : (
            <ChallengeEditor
              key={version}
              id={c.id}
              locked={locked}
              initial={{ slug: c.slug, title: c.title, summary: c.summary, body: c.body, kind: c.kind, config: c.config, startsAt: c.startsAt, endsAt: c.endsAt }}
              onSaved={() => {
                toast("Saved.", "success");
                void load();
              }}
            />
          )}
        </section>

        <aside className="space-y-4">
          <section aria-labelledby="emails-title" className="rounded-lg border border-border-default bg-bg-surface p-4">
            <h2 id="emails-title" className="font-semibold">
              Announcement email
            </h2>
            <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
              {(
                [
                  ["Sent", d.emails.sent],
                  ["Pending", d.emails.pending],
                  ["Failed", d.emails.failed],
                ] as const
              ).map(([k, n]) => (
                <div key={k} className="rounded-md bg-bg-base p-2">
                  <dt className="text-[12px] text-text-subtle">{k}</dt>
                  <dd className="font-mono text-heading tabular-nums">{n}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[12px] text-text-subtle">
              {c.status !== "published"
                ? "Goes out after you publish, once the challenge opens."
                : c.phase === "upcoming"
                  ? "The hourly job starts sending when the challenge opens."
                  : d.emails.pending
                    ? "The hourly job sends the rest."
                    : "Everyone who wants it has it."}{" "}
              Up to {d.emails.perRun} a run, {d.emails.perDay} a day ({d.emails.sentToday} sent today).
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" disabled={!!busy} onClick={() => act("test", `/api/admin/challenges/${c.id}/test-email`, (r) => `Test sent to ${r.to}.`)}>
                Send test email to me
              </Button>
              <Button
                size="sm"
                disabled={!!busy || c.status !== "published" || d.emails.pending === 0}
                onClick={() => act("send", `/api/admin/challenges/${c.id}/send`, (r) => `Sent ${r.result.sent}, failed ${r.result.failed}.`)}
              >
                Send now (one batch)
              </Button>
            </div>
            <a href={`/api/admin/challenges/${c.id}/email`} target="_blank" rel="noreferrer" className="mt-2 inline-block text-small text-text-secondary underline hover:text-text-primary">
              Open the email
            </a>
          </section>

          <section aria-labelledby="entries-title" className="rounded-lg border border-border-default bg-bg-surface p-4">
            <h2 id="entries-title" className="font-semibold">
              Entries ({d.entries.length})
            </h2>
            {d.entries.length ? (
              <ol className="mt-2 space-y-1 text-small">
                {d.entries.map((e, i) => (
                  <li key={e.userId} className="flex items-center gap-2">
                    <span className="w-6 text-right font-mono text-text-subtle">{e.timeMs === null ? "–" : i + 1}</span>
                    <Avatar seed={e.avatarSeed} image={e.avatarImage} size={20} />
                    <span className="min-w-0 flex-1 truncate" title={e.email}>
                      {e.handle ?? e.email}
                    </span>
                    <span className="font-mono tabular-nums">{e.timeMs === null ? "no score" : e.score}</span>
                    <span className="w-12 text-right font-mono text-text-secondary tabular-nums">{e.timeMs === null ? "" : formatMs(e.timeMs)}</span>
                    <span className="w-8 text-right font-mono text-text-subtle tabular-nums" title="runs">
                      ×{e.attempts}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-small text-text-subtle">Nobody yet.</p>
            )}
          </section>
        </aside>
      </div>

      <Modal open={!!confirm} onClose={() => setConfirm(null)} label="Confirm">
        <div className="w-[440px] space-y-4 rounded-lg border border-border-strong bg-bg-raised p-6">
          <h2 className="font-display text-heading font-semibold">
            {confirm === "publish" ? "Publish this challenge?" : confirm === "archive" ? "Archive this challenge?" : "Delete this draft?"}
          </h2>
          <p className="text-small text-text-secondary">
            {confirm === "publish"
              ? c.phase === "live"
                ? `It opens now, and the first ${d.emails.perRun} announcement emails go out right away.`
                : "Players see it under Coming up. Announcement emails start when it opens."
              : confirm === "archive"
                ? "Players won't see it any more and pending emails stop. Entries are kept."
                : "This can't be undone."}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button
              variant={confirm === "publish" ? "primary" : "danger"}
              disabled={!!busy}
              onClick={async () => {
                if (confirm === "publish") return act("publish", `/api/admin/challenges/${c.id}/publish`, () => "Published.");
                if (confirm === "archive") return act("archive", `/api/admin/challenges/${c.id}/archive`, () => "Archived.");
                setBusy("delete");
                try {
                  await api(`/api/admin/challenges/${c.id}`, { method: "DELETE" });
                  router.push("/admin/challenges");
                } catch (e) {
                  toast(e instanceof ApiError ? e.message : "Couldn't delete.", "incident");
                  setBusy("");
                  setConfirm(null);
                }
              }}
            >
              {confirm === "publish" ? "Publish" : confirm === "archive" ? "Archive" : "Delete"}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
