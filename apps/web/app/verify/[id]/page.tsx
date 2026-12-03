import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { CircleCheck, CircleX } from "lucide-react";
import { certificateName, getCertificate } from "@/lib/certificates";
import { certificateShareText, linkedinAddCertUrl, SITE_URL, withRef } from "@/lib/share";
import { PageViewed, ShareBar } from "@/components/share/ShareBar";
import { PublicShell, sectionLabel } from "@/components/share/PublicShell";
import { cx } from "@/components/ui/cx";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };
const load = cache((id: string) => getCertificate(id));

const BAND: Record<string, string> = { pass: "Pass", merit: "Merit", distinction: "Distinction" };

/** What the exam tests, stated exactly (the page must never overclaim). */
const TESTED = [
  "30 minutes, timed on the server.",
  "Echo, the AI assistant, is offline for the whole exam.",
  "Randomized order drills: predict the order in which async code runs.",
  "A review set built from flaw mutations: approve or reject patches, name the flaw and the line.",
  "One incident trace: find the patch that caused a production incident and name the flaw.",
  "Scored only on the server, from answers the server can check. Pass mark 80%.",
];

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const c = await load((await params).id);
  if (!c) return { title: "Certificate not found · Underhood", robots: { index: false } };
  const name = certificateName(c.districtName);
  const description = `${c.revokedAt ? "Revoked" : "Valid"}. ${name}, held by ${c.handle ?? "an Underhood player"}. Credential ${c.id}.`;
  const images = [{ url: `/og/certificate-${c.districtId}.png`, width: 1200, height: 630, alt: name }];
  return { title: `${c.id} · ${name}`, description, openGraph: { title: name, description, images }, twitter: { card: "summary_large_image", images } };
}

export default async function VerifyPage({ params }: Params) {
  const c = await load((await params).id);
  if (!c) notFound();
  const name = certificateName(c.districtName);
  const valid = !c.revokedAt;
  const issued = new Date(c.issuedAt);
  const fmt = (d: Date) => d.toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const path = `/verify/${c.id}`;
  return (
    <PublicShell width={760}>
      <PageViewed page="verify" event="verify_page_viewed" props={{ valid, district: c.districtId }} />
      <section className="overflow-hidden rounded-lg border border-border-default bg-bg-surface">
        <div className={cx("flex items-center gap-3 border-b px-8 py-4", valid ? "border-status-success" : "border-status-incident")}>
          {valid ? <CircleCheck className="text-status-success" size={22} aria-hidden /> : <CircleX className="text-status-incident" size={22} aria-hidden />}
          <p className={cx("font-semibold", valid ? "text-status-success" : "text-status-incident")}>
            {valid ? "Valid certificate" : `Revoked on ${fmt(new Date(c.revokedAt!))}`}
          </p>
          <span className="ml-auto font-mono text-small text-text-secondary">{c.id}</span>
        </div>
        <div className="space-y-6 p-8">
          <div>
            <p className={sectionLabel}>certificate from underhood</p>
            <h1 className="mt-1 font-display text-display-sm font-semibold">{name}</h1>
            <p className="text-text-secondary">{c.districtSubject}</p>
          </div>
          {!valid && c.revokedReason && (
            <p className="rounded-md border border-status-incident bg-bg-raised p-3 text-small">
              <span className="font-semibold">Reason: </span>
              {c.revokedReason}
            </p>
          )}
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Field label="holder">
              {c.handle ? (
                <Link href={`/u/${c.handle}`} className="underline-offset-4 hover:underline">
                  {c.handle}
                </Link>
              ) : (
                "Account deleted"
              )}
            </Field>
            <Field label="issued">{fmt(issued)}</Field>
            <Field label="district">{c.districtName}</Field>
            <Field label="score band">{BAND[c.scoreBand] ?? c.scoreBand}</Field>
          </dl>
          <div>
            <p className={sectionLabel}>what was tested</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-small text-text-secondary">
              {TESTED.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
          <p className="text-small text-text-subtle">
            This is a certificate from Underhood, a game that trains code review of AI-written code. It records that the holder passed the exam above. It is not
            an accreditation or a qualification from any other body.
          </p>
        </div>
      </section>
      {valid && (
        <div className="space-y-2">
          <p className="text-small text-text-secondary">Is this yours? Add it to your profile or share it.</p>
          <ShareBar
            kind="certificate"
            id={c.id}
            text={certificateShareText(name)}
            url={withRef(path)}
            addToProfile={linkedinAddCertUrl({ name, issuedAt: c.issuedAt, certUrl: `${SITE_URL}${path}`, certId: c.id })}
            card={{
              art: { type: "certificate" },
              label: `Certificate · ${BAND[c.scoreBand] ?? c.scoreBand}`,
              labelColor: "brand-amber",
              title: name,
              body: "30-minute exam, Echo offline, scored on the server. Pass mark 80%.",
              handle: c.handle ?? "underhood",
              date: `${c.id} · ${fmt(issued)}`,
              url: `${SITE_URL}${path}`,
              filename: `underhood-${c.id}.png`,
            }}
          />
        </div>
      )}
    </PublicShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className={sectionLabel}>{label}</dt>
      <dd className="mt-1 font-semibold">{children}</dd>
    </div>
  );
}
