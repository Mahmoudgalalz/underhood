import type { Metadata } from "next";
import Link from "next/link";
import { LandingNav, LandingViewed, PlayCta, Waitlist } from "@/components/landing/client";
import { WeeklyBoard, WeeklyCard } from "@/components/landing/live";
import { MegaPreview } from "@/components/landing/mega";
import { Eyebrow } from "@/components/landing/Eyebrow";
import { BriefEcho, IncidentPatrol, SpotTheBug, WarmupHud, WarmupProvider } from "@/components/landing/warmups";
import { LicenseBadge } from "@/components/game/LicenseBadge";
import { Wordmark } from "@/components/shell/Wordmark";
import { buttonClass } from "@/components/ui/Button";
import { RankChip } from "@/components/ui/Game";
import { cx } from "@/components/ui/cx";

/** Prerendered at build time and served as a static asset: no Worker CPU per visit. Live data loads on the client. */
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Underhood: learn to review AI code by fixing a city",
  description: "A browser game where you fix a city an AI wrote and nobody reviewed. Learn to brief, review and verify AI code, and the async fundamentals under it.",
  alternates: { canonical: "/" },
};

const wrap = "mx-auto w-full max-w-[1200px] px-10 max-md:px-5";
const section = cx(wrap, "flex scroll-mt-20 flex-col gap-10 pt-24 max-md:pt-16");
const h2 = "font-display text-[40px] leading-[48px] font-semibold tracking-[-0.01em] text-balance max-md:text-[28px] max-md:leading-9";
const lede = "text-[18px] leading-7 text-text-secondary";

function SectionHead({ eyebrow, title, children, wide }: { eyebrow: React.ReactNode; title: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cx("flex flex-col gap-3", wide ? "max-w-[760px]" : "max-w-[720px]")}>
      {typeof eyebrow === "string" ? <Eyebrow>{eyebrow}</Eyebrow> : eyebrow}
      <h2 className={h2}>{title}</h2>
      <p className={lede}>{children}</p>
    </div>
  );
}

/** The hero's skyline: flat blocks with a few lit windows. Decorative. */
function Skyline() {
  const blocks = [
    [0, 120, 90, 100], [100, 70, 70, 150], [180, 140, 110, 80], [300, 40, 60, 180], [370, 110, 120, 110], [500, 90, 80, 130], [590, 150, 140, 70],
    [740, 60, 70, 160], [820, 130, 100, 90], [930, 30, 80, 190], [1020, 100, 130, 120], [1160, 70, 70, 150], [1240, 140, 90, 80], [1340, 90, 100, 130],
  ];
  const amber = [[118, 90], [140, 120], [318, 70], [334, 110], [520, 110], [760, 90], [780, 140], [950, 60], [980, 100], [1180, 100], [1360, 120]];
  const cyan = [[400, 140], [1050, 130], [850, 160]];
  return (
    <svg aria-hidden viewBox="0 0 1440 220" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-[220px] w-full opacity-55">
      <g className="fill-bg-surface stroke-border-default">
        {blocks.map(([x, y, w, h]) => (
          <rect key={x} x={x} y={y} width={w} height={h} />
        ))}
      </g>
      <g className="fill-brand-amber">
        {amber.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="6" height="6" />
        ))}
      </g>
      <g className="fill-data-cyan">
        {cyan.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="6" height="6" />
        ))}
      </g>
    </svg>
  );
}

const JUDGED = [
  { t: "Structure", d: "Commits, folders, naming, the ADR. Could a teammate pick this up tomorrow?" },
  { t: "Correctness", d: "A hidden test suite will run on your final push, including the edge cases the brief hints at." },
  { t: "Judgment", d: "What you approved, rejected and questioned in Echo’s pull requests." },
  { t: "Ownership", d: "The AI-free check. Explain your own code, Echo offline." },
];

export default function Home() {
  return (
    <WarmupProvider>
      <LandingViewed />
      <LandingNav />

      <header id="top" className="relative">
        <Skyline />
        <div className={cx(wrap, "relative flex flex-wrap items-start gap-12 pt-[88px] pb-[140px] max-md:pt-12 max-md:pb-24")}>
          <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-6 pt-6 max-md:pt-0">
            <Eyebrow>night shift · season 01</Eyebrow>
            <h1 className="font-display text-[64px] leading-[68px] font-semibold tracking-[-0.02em] text-balance max-md:text-[40px] max-md:leading-[48px]">
              Play the shift. Leave as the Architect.
            </h1>
            <p className={lede}>
              Underhood is a game for engineers who work with AI. Fix a city an AI wrote, compete in a weekly challenge, and soon take on mega missions where you pull a
              real repo and show how you build.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="#arcade" className={buttonClass("primary", "lg")}>
                Play the warm-ups
              </a>
              <a href="#mega" className={buttonClass("secondary", "lg")}>
                See the mega mission preview
              </a>
            </div>
            <p className="text-small text-text-subtle">No signup. Three warm-ups on this page, about 2 minutes. They&apos;re practice: nothing here is saved or ranked.</p>
          </div>
          <SpotTheBug />
        </div>
      </header>

      <main>
        <div className={wrap}>
          <WarmupHud />
        </div>

        <section id="arcade" aria-labelledby="arcade-title" className={section}>
          <div className="flex max-w-[720px] flex-col gap-3">
            <Eyebrow>warm-ups · see it · direct it</Eyebrow>
            <h2 id="arcade-title" className={h2}>
              Two more before your first shift.
            </h2>
            <p className={lede}>Each one is a small piece of the real game: keep the city up, and brief Echo well enough that it can&apos;t guess wrong.</p>
          </div>
          <div className="flex flex-wrap items-stretch gap-6">
            <IncidentPatrol />
            <BriefEcho />
          </div>
        </section>

        <section id="weekly" aria-label="Weekly challenge" className={section}>
          <SectionHead eyebrow="weekly challenge · competition" title="A new challenge most weeks. Same one for everyone.">
            Each weekly challenge is a review set, a best score on one mission, or a speedrun. Everyone plays the same one, it has its own standings, and ties go to the
            faster time.
          </SectionHead>
          <div className="flex flex-wrap items-stretch gap-6">
            <WeeklyCard />
            <WeeklyBoard />
          </div>
        </section>

        <section id="mega" aria-label="Mega missions (preview)" className={section}>
          <SectionHead
            wide
            title="One repo. Five tasks. One Software Architect."
            eyebrow={
              <div className="flex flex-wrap items-center gap-3">
                <Eyebrow>mega mission 01 · the architect seat</Eyebrow>
                <span className="rounded-sm border border-status-warning px-2 font-mono text-[11px] leading-[22px] tracking-[0.08em] text-status-warning uppercase">
                  preview · coming
                </span>
              </div>
            }
          >
            Mega missions aren&apos;t open yet. Here&apos;s the plan: you pull a real repository, work through the brief, and push. We read how you organised it as
            closely as whether it runs, and the best submission takes the Architect seat for the season.
          </SectionHead>
          <div className="flex flex-wrap items-stretch gap-6">
            <MegaPreview />
            <aside className="flex min-w-0 flex-[2_1_340px] flex-col gap-4">
              <div className="flex flex-col gap-4 rounded-2xl border border-border-default bg-bg-surface p-6 max-sm:p-4">
                <Eyebrow>how you&apos;ll be judged</Eyebrow>
                {JUDGED.map((j) => (
                  <div key={j.t} className="flex flex-col gap-1 border-b border-border-default pb-3">
                    <span className="font-display text-[20px] leading-7 font-semibold">{j.t}</span>
                    <span className="text-small text-text-secondary">{j.d}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-4 rounded-2xl border border-echo-violet bg-bg-raised p-6 max-sm:p-4">
                <Eyebrow>planned for the winner</Eyebrow>
                <div className="flex items-center gap-5">
                  <LicenseBadge state="delegated" label="Software Architect" size={72} />
                  <div className="flex flex-col items-start gap-2">
                    <RankChip rank="architect" />
                    <span className="font-display text-[20px] leading-7 font-semibold">The Architect seat, season 01</span>
                  </div>
                </div>
                <p className="text-[15px] leading-6 text-text-secondary">The seat on your profile for the season, and your repo shown as the reference solution. Details when it opens.</p>
                <Waitlist
                  id="mega"
                  source="mega"
                  label="Tell me when mega missions open"
                  button="Notify me"
                  hint="One email when the first mega mission opens. Nothing else."
                  done="You're on the list. We'll write when the first mega mission opens."
                />
              </div>
            </aside>
          </div>
        </section>

        <section aria-labelledby="final-title" className={cx(wrap, "py-24 max-md:py-16")}>
          <div className="flex flex-wrap items-end justify-between gap-8 border-t border-brand-amber pt-12">
            <div className="flex max-w-[640px] flex-col gap-3">
              <h2 id="final-title" className={h2}>
                Your shift starts when you do.
              </h2>
              <p className={lede}>The warm-ups were practice. The first mission is the real game: sign in when you want your progress saved and a place on the weekly board.</p>
            </div>
            <div className="flex flex-col items-start gap-2">
              <span className="flex flex-wrap gap-3">
                <PlayCta location="final" />
              </span>
              <span className="text-small text-text-subtle">No signup. About 5 minutes. Runs in your browser.</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border-default">
        <div className={cx(wrap, "flex flex-wrap items-center justify-between gap-4 py-6")}>
          <Wordmark size={18} />
          <nav aria-label="Footer" className="flex flex-wrap gap-6 text-small text-text-secondary">
            <a href="#weekly" className="hover:text-text-primary">
              Weekly challenge
            </a>
            <a href="#mega" className="hover:text-text-primary">
              Mega missions
            </a>
            <Link href="/leaderboard" className="hover:text-text-primary">
              Leaderboard
            </Link>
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
        </div>
      </footer>
    </WarmupProvider>
  );
}
