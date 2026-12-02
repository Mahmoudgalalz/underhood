import type { Metadata } from "next";
import Link from "next/link";
import { districts, missions } from "@underhood/content";
import { HeroPoster } from "@/components/landing/HeroPoster";
import { HeroArt, LandingNav, LandingViewed, PlayCta, SpotTheBug, Steps, Waitlist } from "@/components/landing/client";
import { LicenseBadge } from "@/components/game/LicenseBadge";
import { Wordmark } from "@/components/shell/Wordmark";
import { cx } from "@/components/ui/cx";

/** Prerendered at build time and served as a static asset: no Worker CPU per visit. */
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Underhood: learn to review AI code by fixing a city",
  description: "A browser game where you fix a city an AI wrote and nobody reviewed. Learn to brief, review and verify AI code, and the async fundamentals under it.",
  alternates: { canonical: "/" },
};

const STEPS = [
  { name: "Brief", line: "Tell Echo what done means." },
  { name: "Generate", line: "Echo writes the patch." },
  { name: "Review", line: "Find what's wrong before it ships." },
  { name: "Deploy", line: "Watch your code run in the city." },
  { name: "Own it", line: "Echo goes offline. Prove you understand it." },
];
const BADGES = [
  { state: "locked", label: "Locked", how: "Every skill starts here. Echo can't touch it." },
  { state: "earned", label: "Earned", how: "You solved a manual mission for it, by hand." },
  { state: "delegated", label: "Delegated", how: "Echo may now write that skill for you, and only that skill." },
] as const;

const Section = ({ id, className, children }: { id?: string; className?: string; children: React.ReactNode }) => (
  <section id={id} className={cx("mx-auto max-w-[1200px] scroll-mt-20 border-t border-border-default px-6 py-24 max-md:py-16", className)}>
    {children}
  </section>
);

export default function Home() {
  const sorted = [...districts].sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || a.sortOrder - b.sortOrder);
  return (
    <>
      <LandingViewed />
      <LandingNav />
      <div className="relative">
        {/* Hero */}
        <section className="relative flex min-h-[max(640px,100dvh)] items-center overflow-hidden">
          <div className="absolute inset-y-0 right-0 w-[62%] max-md:inset-x-0 max-md:w-full max-md:opacity-40">
            <HeroArt poster={<HeroPoster />} />
            <div className="absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-bg-base to-transparent max-md:hidden" />
          </div>
          <div className="relative mx-auto w-full max-w-[1200px] px-6 pt-16">
            <div className="max-w-[560px]">
              <p className="font-mono text-small text-brand-amber">night shift · district 01: the loop</p>
              <h1 className="mt-4 font-display text-display-xl font-semibold tracking-[-0.02em] max-md:text-[40px] max-md:leading-[48px]">
                Your AI built the city. Can you keep it running?
              </h1>
              <p className="mt-5 text-[18px] leading-[28px] text-text-secondary">
                Underhood is a game where you fix a city that an AI wrote and nobody reviewed. Learn to brief, review and verify AI code, and the fundamentals
                underneath it.
              </p>
              <div className="mt-8">
                <PlayCta location="hero" />
                <p className="mt-3 text-small text-text-muted">No signup. About 5 minutes. Runs in your browser.</p>
              </div>
            </div>
          </div>
        </section>
      </div>

      <main>
        {/* The problem */}
        <Section>
          <ul className="grid grid-cols-3 gap-6 max-sm:grid-cols-1">
            {["You ship code you didn't write.", "Your reviewer is also an AI.", "At 2 a.m., it's still yours."].map((l) => (
              <li key={l} className="border-t-2 border-brand-amber pt-4 font-mono text-[15px]">
                {l}
              </li>
            ))}
          </ul>
        </Section>

        {/* How it works */}
        <Section id="how">
          <h2 className="font-display text-display font-semibold">Every mission is a real shift.</h2>
          <p className="mt-2 mb-8 text-text-secondary">Five phases, the same loop every time. The city shows you what your code really does.</p>
          <Steps steps={STEPS} />
        </Section>

        {/* Spot the bug */}
        <Section className="grid grid-cols-12 gap-6 max-md:grid-cols-1">
          <div className="col-span-5">
            <h2 className="font-display text-display font-semibold">Echo says this is fine.</h2>
            <p className="mt-2 text-text-secondary">Echo is fast, helpful and sometimes confidently wrong. Your job is to notice.</p>
            <p className="mt-6 font-semibold">Click the line you wouldn&apos;t ship.</p>
          </div>
          <div className="col-span-7">
            <SpotTheBug />
          </div>
        </Section>

        {/* Licenses */}
        <Section>
          <h2 className="font-display text-display font-semibold">Your AI can only do what you&apos;ve proven you can do.</h2>
          <p className="mt-2 max-w-[640px] text-text-secondary">
            Every skill starts manual. Prove it without Echo and you earn a delegation license. From then on, Echo handles that skill for you, and only that
            skill.
          </p>
          <ul className="mt-8 flex gap-8">
            {BADGES.map((b) => (
              <li key={b.state} className="group relative flex flex-col items-center gap-2" tabIndex={0} aria-describedby={`badge-${b.state}`}>
                <LicenseBadge state={b.state} size={56} label={b.label} />
                <span className="text-small text-text-secondary">{b.label}</span>
                <span
                  id={`badge-${b.state}`}
                  role="tooltip"
                  className="pointer-events-none absolute top-full z-10 mt-2 w-52 rounded-md border border-border-default bg-bg-raised p-2 text-small text-text-secondary opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  {b.how}
                </span>
              </li>
            ))}
          </ul>
        </Section>

        {/* The city */}
        <Section id="city">
          <h2 className="mb-8 font-display text-display font-semibold">Six districts. One is open.</h2>
          <ul className="grid grid-cols-6 gap-4 max-md:grid-cols-3 max-sm:grid-cols-2">
            {sorted.map((d) => {
              const card = (
                <>
                  <p className={cx("font-mono text-[11px] tracking-[0.08em] uppercase", d.isOpen ? "text-brand-amber" : "text-text-muted")}>
                    {d.isOpen ? `open · ${missions.length} missions` : "coming soon"}
                  </p>
                  <p className="mt-8 font-semibold">{d.name}</p>
                  <p className="mt-1 text-small text-text-secondary">{d.subject}</p>
                </>
              );
              return (
                <li key={d.id}>
                  {d.isOpen ? (
                    <Link
                      href="/play/intro"
                      className="block h-full rounded-lg border border-brand-amber bg-gradient-to-b from-brand-amber/10 to-bg-surface p-4 transition-colors hover:bg-bg-raised"
                    >
                      {card}
                    </Link>
                  ) : (
                    <div className="h-full rounded-lg border border-border-default bg-bg-surface p-4 opacity-60">{card}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </Section>

        {/* For teams */}
        <Section id="teams">
          <div className="flex items-center justify-between gap-8 rounded-lg border border-border-default bg-bg-surface p-8 max-md:flex-col max-md:items-start">
            <div>
              <h2 className="font-display text-heading font-semibold">Onboarding juniors who grew up with AI?</h2>
              <p className="mt-1 text-small text-text-secondary">Join the teams waitlist. We&apos;ll write when team accounts open.</p>
            </div>
            <Waitlist />
          </div>
        </Section>

        {/* Final CTA */}
        <Section className="relative overflow-hidden text-center">
          <Skyline />
          <div className="relative">
            <h2 className="font-display text-display font-semibold">The city&apos;s still running. For now.</h2>
            <div className="mt-8 flex justify-center">
              <PlayCta location="final" />
            </div>
          </div>
        </Section>
      </main>

      <footer className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 border-t border-border-default px-6 py-8 text-small text-text-secondary">
        <Wordmark size={18} />
        <nav className="flex gap-3" aria-label="Footer">
          <Link href="/privacy" className="hover:text-text-primary">
            Privacy
          </Link>
          ·
          <Link href="/terms" className="hover:text-text-primary">
            Terms
          </Link>
          ·
          <a href="mailto:hello@kroking.dev" className="hover:text-text-primary">
            Contact
          </a>
        </nav>
        <p>Made for engineers who want to know what&apos;s under the hood.</p>
      </footer>
    </>
  );
}

/** A dark skyline strip with a few lit windows, behind the final CTA. */
function Skyline() {
  const rnd = (n: number) => {
    const x = Math.sin(n * 91.7 + 13.1) * 43758.5453;
    return x - Math.floor(x);
  };
  const towers = Array.from({ length: 40 }, (_, i) => ({ x: i * 30, w: 22 + rnd(i) * 8, h: 30 + rnd(i + 50) * 90 }));
  return (
    <svg viewBox="0 0 1200 140" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-[140px] w-full" aria-hidden>
      {towers.map((t, i) => (
        <g key={i}>
          <rect x={t.x} y={140 - t.h} width={t.w} height={t.h} className="fill-bg-surface" />
          {rnd(i + 99) < 0.45 && <rect x={t.x + 6} y={140 - t.h + 10} width={3} height={3} className={rnd(i + 7) < 0.7 ? "fill-brand-amber" : "fill-data-cyan"} />}
          {rnd(i + 199) < 0.3 && <rect x={t.x + 13} y={140 - t.h + 24} width={3} height={3} className="fill-brand-amber" />}
        </g>
      ))}
    </svg>
  );
}
