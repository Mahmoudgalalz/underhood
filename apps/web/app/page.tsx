// DESIGN-GAP: placeholder landing built from the spec's hero copy and tokens. The final landing
// (all 10 sections, 4 widths) is D5 / M6.
import { districts, missions } from "@underhood/content";

export const dynamic = "force-static";

export default function Home() {
  const open = districts.filter((d) => d.isOpen);
  return (
    <main className="mx-auto flex min-h-dvh max-w-[1200px] flex-col justify-center gap-6 px-6">
      <p className="font-mono text-small text-brand-amber">night shift · district 01: the loop</p>
      <h1 className="max-w-[720px] font-display text-display-xl font-semibold tracking-tight max-md:text-display">
        Your AI built the city. Can you keep it running?
      </h1>
      <p className="max-w-[540px] text-[18px] leading-[28px] text-text-secondary">
        Underhood is a game where you fix a city that an AI wrote and nobody reviewed. Learn to brief, review and verify AI
        code, and the fundamentals underneath it.
      </p>
      <div>
        <a
          href="/play/intro"
          className="inline-flex h-[52px] items-center rounded-md bg-brand-amber px-6 font-semibold text-text-on-amber transition-opacity duration-[var(--duration-fast)] hover:opacity-90"
        >
          Play the first mission
        </a>
        <p className="mt-3 text-small text-text-muted">No signup. About 5 minutes. Runs in your browser.</p>
      </div>
      <p className="font-mono text-small text-text-muted">
        {open.map((d) => d.name).join(", ")} open · {missions.length} mission(s) compiled
      </p>
    </main>
  );
}
