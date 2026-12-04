"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Award, Check, Lock } from "lucide-react";
import { licenses } from "@underhood/content";
import type { Me } from "@/lib/client/me";
import { api } from "@/lib/client/api";
import { buttonClass } from "../ui/Button";
import { cx } from "../ui/cx";
import { BAND_LABEL, formatDate, type ExamStatus } from "./shared";

/** District view card: what the certification exam needs and when the next attempt opens. */
export function ExamCard({ me, district = "loop" }: { me: Me | null; district?: string }) {
  const [status, setStatus] = useState<ExamStatus | null>(null);
  useEffect(() => {
    if (me?.user) void api<ExamStatus>(`/api/exam/${district}`).then(setStatus).catch(() => {});
  }, [me, district]);
  const owned = new Set(me?.licenses?.map((l) => l.id) ?? []);
  const rows = status?.licenses ?? licenses.filter((l) => l.district === district).map((l) => ({ id: l.id, name: l.name, held: owned.has(l.id) }));

  let action: React.ReactNode;
  if (!me?.user) action = <p className="text-small text-text-subtle">Sign in and earn the district&apos;s licenses to sit it.</p>;
  else if (!status) action = <p className="text-small text-text-subtle">Checking eligibility…</p>;
  else if (status.certificate)
    action = (
      <Link href={`/verify/${status.certificate.id}`} className={buttonClass("secondary", "sm")}>
        <Award size={14} aria-hidden /> Certified · {BAND_LABEL[status.certificate.band]}
      </Link>
    );
  else if (status.inProgress)
    action = (
      <Link href={`/exam/${district}`} className={buttonClass("primary", "sm")}>
        Resume the exam
      </Link>
    );
  else if (!status.licensesOk) action = <p className="text-small text-text-subtle">Hold all of the district&apos;s licenses to unlock it.</p>;
  else if (status.nextAttemptAt)
    action = (
      <p className="text-small text-text-secondary">
        Next attempt opens {formatDate(status.nextAttemptAt)}.
        {status.last?.submitted && (
          <>
            {" "}
            <Link href={`/exam/${district}/result?id=${status.last.id}`} className="underline hover:text-text-primary">
              Last result
            </Link>
          </>
        )}
      </p>
    );
  else
    action = (
      <Link href={`/exam/${district}`} className={buttonClass("primary", "sm")}>
        Take the exam
      </Link>
    );

  return (
    <section className="rounded-lg border border-border-default bg-bg-surface p-5" aria-labelledby="exam-card-title">
      <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">certificate</p>
      <h2 id="exam-card-title" className="font-display text-heading font-semibold">
        Certification exam
      </h2>
      <p className="mt-1 mb-3 text-small text-text-secondary">30 minutes, Echo offline. Order drills, a review set and one incident trace, scored on the server. Pass mark 80%.</p>
      <ul className="mb-4 space-y-1" aria-label="Licenses required">
        {rows.map((l) => (
          <li key={l.id} className={cx("flex items-center gap-2 text-small", l.held ? "text-text-primary" : "text-text-subtle")}>
            {l.held ? <Check size={14} className="text-status-success" aria-hidden /> : <Lock size={14} aria-hidden />}
            {l.name}
            <span className="sr-only">{l.held ? " (held)" : " (not yet)"}</span>
          </li>
        ))}
      </ul>
      {action}
    </section>
  );
}
