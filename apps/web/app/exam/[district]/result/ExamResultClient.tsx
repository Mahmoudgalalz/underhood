"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Award, Check, X } from "lucide-react";
import { EXAM } from "@underhood/game";
import { useMe } from "@/lib/client/me";
import { api } from "@/lib/client/api";
import { TopBar } from "@/components/shell/TopBar";
import { buttonClass } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { BAND_LABEL, CERT_TITLE, formatDate, type ExamAttempt } from "@/components/exam/shared";
import { districts } from "@underhood/content";

type Submitted = Extract<ExamAttempt, { state: "submitted" }>;

/** Score, band, per-section breakdown, the certificate link on a pass, and the next attempt date. */
export function ExamResultClient({ district }: { district: string }) {
  const name = districts.find((d) => d.id === district)?.name ?? district;
  const { me } = useMe();
  const id = useSearchParams().get("id");
  const router = useRouter();
  const [res, setRes] = useState<Submitted | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!me?.user || !id) return;
    api<ExamAttempt>(`/api/exam/attempts/${encodeURIComponent(id)}`)
      .then((a) => (a.state === "open" ? router.replace(`/exam/${district}`) : setRes(a)))
      .catch((e) => setProblem((e as Error).message));
  }, [me, id, router]);

  const r = res?.result;
  const rows = r
    ? [
        ...(r.sections.drills.total
          ? [{ label: "Order drills", points: r.sections.drills.points, max: r.sections.drills.max, detail: `${r.sections.drills.correct} of ${r.sections.drills.total} in the exact order` }]
          : []),
        {
          label: "Review set",
          points: r.sections.review.points,
          max: r.sections.review.max,
          detail: `${r.sections.review.verdictsCorrect} of ${r.sections.review.total} verdicts right · ${r.sections.review.categoriesCorrect} categories · ${r.sections.review.linesCorrect} lines`,
        },
        {
          label: "Incident trace",
          points: r.sections.incident.points,
          max: r.sections.incident.max,
          detail: `${r.sections.incident.patchRight ? "Right patch" : "Wrong patch"} · ${r.sections.incident.categoryRight ? "right category" : "wrong category"}`,
        },
      ]
    : [];

  return (
    <div className="min-h-dvh">
      <TopBar me={me} />
      <main className="mx-auto max-w-[760px] px-6 py-10">
        <Link href={`/city/${district}`} className="mb-4 inline-flex items-center gap-1 text-small text-text-secondary hover:text-text-primary">
          <ArrowLeft size={14} /> {name}
        </Link>
        <p className="font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">certification exam · {name.toLowerCase()}</p>
        {problem && (
          <p role="alert" className="my-4 rounded-md border border-status-incident px-3 py-2 text-small text-status-incident">
            {problem}
          </p>
        )}
        {!id ? (
          <p className="text-text-secondary">No exam selected.</p>
        ) : me && !me.user ? (
          <Link href="/signin" className={buttonClass("primary", "md")}>
            Sign in to see your result
          </Link>
        ) : !r || !res ? (
          !problem && <p className="text-text-secondary">Loading your result…</p>
        ) : (
          <>
            <h1 className="mb-1 flex items-center gap-3 font-display text-display-sm font-semibold">
              {r.passed ? <Check className="text-status-success" aria-hidden /> : <X className="text-status-incident" aria-hidden />}
              {r.passed ? `Passed: ${BAND_LABEL[r.band!]}` : res.late ? "Time ran out" : "Not this time"}
            </h1>
            <p className="mb-6 text-text-secondary">
              {r.score}% overall. The pass mark is {EXAM.passAt}%, merit {EXAM.meritAt}%, distinction {EXAM.distinctionAt}%.
              {!r.passed && !res.late && " Every section counts; the breakdown shows where the points went."}
              {res.late && " No answers reached the server before the deadline."}
            </p>

            {r.passed && res.certificateId && (
              <div className="mb-6 flex items-center gap-4 rounded-lg border border-brand-amber bg-brand-amber/8 p-5">
                <Award size={32} className="shrink-0 text-brand-amber" aria-hidden />
                <div className="flex-1">
                  <p className="font-semibold">Underhood certificate: {CERT_TITLE[district] ?? name}</p>
                  <p className="font-mono text-small text-text-secondary">{res.certificateId}</p>
                </div>
                <Link href={`/verify/${res.certificateId}`} className={buttonClass("primary", "md")}>
                  View certificate
                </Link>
              </div>
            )}

            <table className="mb-6 w-full text-left">
              <caption className="sr-only">Score by section</caption>
              <thead>
                <tr className="border-b border-border-default font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">
                  <th scope="col" className="py-2 font-normal">section</th>
                  <th scope="col" className="py-2 font-normal">points</th>
                  <th scope="col" className="py-2 font-normal">what counted</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.label} className="border-b border-border-default">
                    <th scope="row" className="py-3 pr-4 font-semibold">
                      {x.label}
                    </th>
                    <td className={cx("py-3 pr-4 font-mono tabular-nums", x.points >= x.max * 0.8 ? "text-status-success" : "text-text-primary")}>
                      {Math.round(x.points)}/{x.max}
                    </td>
                    <td className="py-3 text-small text-text-secondary">{x.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <p className="mb-6 text-small text-text-secondary">
              {r.passed ? "You can't retake a passed exam." : `Your next attempt opens ${formatDate(res.nextAttemptAt)}, with a fresh set.`} Individual answers aren&apos;t shown, so the
              question pool stays useful for everyone.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href="/drills" className={buttonClass("secondary", "md")}>
                Practice order drills
              </Link>
              <Link href={`/city/${district}`} className={buttonClass("ghost", "md")}>
                Back to the district
              </Link>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
