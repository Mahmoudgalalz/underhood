import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { districts, licenses, missions } from "@underhood/content";
import { getProfile } from "@/lib/profile";
import { licenseShareText, withRef } from "@/lib/share";
import { LicenseBadge } from "@/components/game/LicenseBadge";
import { PageViewed, ShareBar } from "@/components/share/ShareBar";
import { PublicShell, sectionLabel } from "@/components/share/PublicShell";
import { RankChip } from "@/components/ui/Game";
import { Avatar } from "@/components/ui/Avatar";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ handle: string; slug: string }> };

/** Everything comes from the cached profile: no extra D1 reads. */
const load = cache(async (handle: string, slug: string) => {
  const lic = licenses.find((l) => l.id === slug);
  if (!lic) return null;
  const p = await getProfile(handle.toLowerCase());
  const held = p?.licenses.find((l) => l.id === slug);
  if (!p || !held || held.state === "locked") return null;
  const proof = missions.find((m) => m.id === lic.proofMission);
  const district = districts.find((d) => d.id === lic.district);
  return { p, lic, state: held.state, proof, district };
});

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { handle, slug } = await params;
  const d = await load(handle, slug);
  if (!d) return { title: "Not on the map · Underhood" };
  const description = `Delegation license: ${d.lic.name}. Proved by hand on Underhood, with the AI locked.`;
  const images = [{ url: `/og/license-${d.lic.id}.png`, width: 1200, height: 630, alt: `${d.lic.name} license on Underhood` }];
  return { title: `${d.lic.name} license · ${d.p.handle} · Underhood`, description, openGraph: { title: `${d.p.handle} holds the ${d.lic.name} license`, description, images }, twitter: { card: "summary_large_image", images } };
}

export default async function LicensePage({ params }: Params) {
  const { handle, slug } = await params;
  const d = await load(handle, slug);
  if (!d) notFound();
  const { p, lic, state, proof, district } = d;
  const path = `/u/${p.handle}/license/${lic.id}`;
  return (
    <PublicShell width={720}>
      <PageViewed page="license" props={{ license: lic.id }} />
      <section className="overflow-hidden rounded-lg border border-border-default bg-bg-surface">
        <div className="flex items-center gap-6 border-b border-border-default p-8 max-sm:flex-col max-sm:text-center">
          <LicenseBadge state={state} label={lic.name} size={120} />
          <div className="space-y-2">
            <p className={sectionLabel}>delegation license{district ? ` · ${district.name}` : ""}</p>
            <h1 className="font-display text-display-sm font-semibold">{lic.name}</h1>
            <div className="flex items-center gap-3 max-sm:justify-center">
              <Link href={`/u/${p.handle}`} className="flex items-center gap-2 font-semibold underline-offset-4 hover:underline">
                <Avatar seed={p.avatarSeed} image={p.avatarImage} size={24} />
                {p.handle}
              </Link>
              <RankChip rank={p.level.rank} />
              {state === "delegated" && <span className="text-small text-echo-violet">Delegated to Echo</span>}
            </div>
          </div>
        </div>
        <dl className="grid gap-4 p-8 text-small sm:grid-cols-2">
          <div>
            <dt className={sectionLabel}>how it was earned</dt>
            <dd className="mt-1 text-text-secondary">
              Mastered {proof ? <span className="text-text-primary">{proof.title}</span> : "the proof mission"}
              {proof?.type === "hunt"
                ? ", a hunt: every false claim Echo made caught against the docs, then questions on why it works."
                : proof?.type === "outage"
                  ? ", an outage: Echo dropped out mid-shift and the rest was finished by hand, then questions on why it works."
                  : ", a manual mission with Echo locked: the code written by hand, then questions on why it works."}
            </dd>
          </div>
          <div>
            <dt className={sectionLabel}>what it allows</dt>
            <dd className="mt-1 text-text-secondary">
              In later missions Echo may do this part without a review step. A license is lost if a delegated skill causes an incident the holder can&apos;t trace.
            </dd>
          </div>
        </dl>
      </section>
      <ShareBar
        kind="license"
        id={lic.id}
        text={licenseShareText(lic.name)}
        url={withRef(path)}
        card={{
          art: { type: "license", state },
          label: `License${district ? ` · ${district.name}` : ""}`,
          labelColor: "brand-amber",
          title: lic.name,
          body: `Proved by hand with the AI locked, before delegating it. Mastered ${proof?.title ?? "the proof mission"}.`,
          handle: p.handle,
          avatarSeed: p.avatarSeed,
          avatarImage: p.avatarImage,
          date: state === "delegated" ? "Delegated to Echo" : "Earned",
          url: withRef(path),
          filename: `underhood-license-${lic.id}.png`,
        }}
      />
    </PublicShell>
  );
}
