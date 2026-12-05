import type { Metadata } from "next";
import Link from "next/link";
import { districts, licenses, missions } from "@underhood/content";
import { HeroStreet, Skyline } from "@/components/landing/HeroStreet";
import { ChallengeFriend, LandingNav, LandingViewed, PlayCta, Waitlist } from "@/components/landing/client";
import { CityScout, Licenses, PhaseTabs, PredictOrder, SpotTheBug } from "@/components/landing/play";
import { RankUpToast, ShiftObjectives, ShiftProvider, XpChip } from "@/components/landing/shift";
import { Wordmark } from "@/components/shell/Wordmark";
import { buttonClass } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";

/** Prerendered at build time and served as a static asset: no Worker CPU per visit. */
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Underhood: learn to review AI code by fixing a city",
  description: "A browser game where you fix a city an AI wrote and nobody reviewed. Learn to brief, review and verify AI code, and the async fundamentals under it.",
  alternates: { canonical: "/" },
};

const wrap = "mx-auto w-full max-w-[1200px] px-6 max-sm:px-4";
const lede = "mt-3.5 max-w-[60ch] text-[18px] leading-7 text-text-secondary";
const h2 = "font-display text-[clamp(30px,4vw,44px)] leading-[1.05] font-semibold tracking-[-0.02em] text-balance";

const Band = ({ id, alt, label, className, children }: { id?: string; alt?: boolean; label?: string; className?: string; children: React.ReactNode }) => (
  <section id={id} aria-label={label} className={cx("scroll-mt-20 py-24 max-lg:py-16", alt && "border-y border-border-default bg-bg-surface", className)}>
    <div className={wrap}>{children}</div>
  </section>
);

const Head = ({ title, sub, xp }: { title: string; sub: string; xp?: number }) => (
  <div className="flex flex-wrap items-end justify-between gap-4">
    <div>
      <h2 className={h2}>{title}</h2>
      <p className={lede}>{sub}</p>
    </div>
    {xp && <XpChip xp={xp} />}
  </div>
);

export default function Home() {
  const openCount = districts.filter((d) => d.isOpen).length;
  const title = (id: string) => missions.find((m) => m.id === id)?.title ?? id;
  return (
    <ShiftProvider>
      <LandingViewed />
      <LandingNav />

      {/* Hero: the city full-bleed, the title in the dark on the left, tonight's shift bottom-right. */}
      <header id="top" className="relative overflow-hidden border-b border-border-default max-sm:flex max-sm:flex-col">
        <div className="absolute inset-0 max-sm:relative max-sm:order-2 max-sm:h-[300px]">
          <HeroStreet />
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,var(--uh-color-bg-base)_0%,color-mix(in_srgb,var(--uh-color-bg-base)_92%,transparent)_34%,transparent_62%)] max-lg:bg-[linear-gradient(90deg,var(--uh-color-bg-base)_0%,color-mix(in_srgb,var(--uh-color-bg-base)_85%,transparent)_60%,transparent_100%)] max-sm:hidden"
        />
        <div
          className={cx(
            wrap,
            "relative grid min-h-[min(92svh,860px)] grid-cols-[minmax(0,600px)_minmax(0,1fr)] items-end gap-10 pt-[clamp(56px,9vw,112px)] pb-12",
            "max-lg:grid-cols-1 max-lg:items-start max-sm:contents",
          )}
        >
          <div className="max-sm:order-1 max-sm:px-4 max-sm:pt-10 max-sm:pb-2">
            <p className="font-mono text-small font-medium text-brand-amber">Night shift · District 02: The Loop</p>
            <h1 className="mt-[18px] mb-5 font-display text-[clamp(40px,6vw,68px)] leading-[1.05] font-semibold tracking-[-0.02em] text-balance">
              Your AI built the city. Can you keep it running?
            </h1>
            <p className="max-w-[60ch] text-[18px] leading-7 text-text-secondary">
              Underhood is a game where you fix a city that an AI wrote and nobody reviewed. Learn to brief, review and verify AI code, and the fundamentals underneath
              it.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <PlayCta location="hero" />
              <a href="#how" className={buttonClass("secondary", "lg", "max-md:hidden")}>
                See how a shift works
              </a>
            </div>
            <p className="mt-3.5 text-small text-text-subtle">No signup. About 5 minutes. Runs in your browser.</p>
          </div>
          <ShiftObjectives className="w-[min(100%,380px)] justify-self-end max-lg:justify-self-start max-sm:order-3 max-sm:mx-4 max-sm:mb-8 max-sm:w-auto" />
        </div>
      </header>

      <main>
        <Band label="The problem" className="py-16">
          <ul className="grid grid-cols-3 gap-6 max-sm:grid-cols-1">
            {["You ship code you didn't write.", "Your reviewer is also an AI.", "At 2 a.m., it's still yours."].map((l) => (
              <li key={l} className="border-t border-brand-amber pt-4 font-mono text-[15px] leading-6">
                {l}
              </li>
            ))}
          </ul>
        </Band>

        <Band id="how" alt>
          <h2 className={h2}>Every mission is a real shift.</h2>
          <p className={lede}>Five phases, one screen. Echo, your AI, does the typing. You decide what ships, and then prove you understand it with Echo switched off.</p>
          <PhaseTabs />
        </Band>

        <Band id="bug">
          <Head title="Echo says this is fine." sub="Click the line you wouldn't ship. Two tries." xp={40} />
          <SpotTheBug />
          <ChallengeFriend />
        </Band>

        <Band id="order" alt>
          <Head title="Now predict it. No Echo." sub="This is the ownership check: in what order does the console print? Tap the three logs in order, then run it." xp={30} />
          <PredictOrder />
        </Band>

        <Band id="licenses">
          <h2 className={h2}>Your AI can only do what you&apos;ve proven you can do.</h2>
          <p className={lede}>Prove a skill by hand and you earn its license. Earn it and you can delegate it: Echo takes that kind of work from then on, and you review it.</p>
          <Licenses licenses={licenses.map((l) => ({ id: l.id, name: l.name, proof: title(l.proofMission) }))} />
        </Band>

        <Band id="city" alt>
          <Head title={`Six districts. ${openCount === 1 ? "One is" : `${["Zero", "One", "Two", "Three", "Four", "Five", "Six"][openCount]} are`} open.`} sub={`Each district is one fundamental, played in order: ${districts.filter((d) => d.isOpen).sort((a, b) => a.sortOrder - b.sortOrder).map((d) => d.name).join(", ")}. The rest are still in fog. Scout one.`} xp={10} />
          <CityScout
            districts={[...districts].sort((a, b) => a.sortOrder - b.sortOrder)}
            missions={[...missions].sort((a, b) => a.order - b.order).filter((m) => districts.some((d) => d.isOpen && d.id === m.district)).map((m) => ({ id: m.id, title: m.title, type: m.type, district: m.district, sortOrder: m.sortOrder }))}
          />
        </Band>

        <Band id="teams">
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,440px)] items-center gap-10 max-lg:grid-cols-1">
            <div>
              <h2 className={h2}>Onboarding juniors who grew up with AI?</h2>
              <p className={lede}>
                Team accounts are coming: shared districts, review accuracy per person, and incidents you can run as drills. Join the waitlist and we&apos;ll write when
                they open.
              </p>
            </div>
            <div className="rounded-lg border border-border-default bg-bg-surface p-6">
              <Waitlist />
            </div>
          </div>
        </Band>

        <section className="relative overflow-hidden border-t border-border-default">
          <Skyline />
          <div className={cx(wrap, "relative pt-24 pb-[180px]")}>
            <h2 className="max-w-[14ch] font-display text-[clamp(34px,5vw,56px)] leading-[1.05] font-semibold tracking-[-0.02em]">The city&apos;s still running. For now.</h2>
            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <PlayCta location="final" />
              <span className="text-small text-text-subtle">Free. No signup until you want to save.</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border-default py-7 text-small text-text-secondary">
        <div className={cx(wrap, "flex flex-wrap items-center gap-x-6 gap-y-4")}>
          <Wordmark size={18} />
          <nav className="flex gap-6" aria-label="Footer">
            <Link href="/privacy" className="hover:text-text-primary">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-text-primary">
              Terms
            </Link>
            <a href="mailto:hello@kroking.dev" className="hover:text-text-primary">
              Contact
            </a>
          </nav>
          <p className="ml-auto max-sm:ml-0">Made for engineers who want to know what&apos;s under the hood.</p>
        </div>
      </footer>

      <RankUpToast />
    </ShiftProvider>
  );
}
