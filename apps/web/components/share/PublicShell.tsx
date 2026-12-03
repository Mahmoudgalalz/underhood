import { Wordmark } from "../shell/Wordmark";
import { buttonClass } from "../ui/Button";

/** Header for public pages (profile, badge, license, /verify): wordmark and the one call to action. */
export function PublicShell({ children, width = 880 }: { children: React.ReactNode; width?: number }) {
  return (
    <div className="min-h-dvh">
      <header className="flex h-14 items-center justify-between border-b border-border-default px-6">
        <Wordmark />
        <a href="/play/intro" className={buttonClass("primary", "sm")}>
          Play the first mission
        </a>
      </header>
      <main className="mx-auto space-y-8 px-6 py-12" style={{ maxWidth: width }}>
        {children}
      </main>
    </div>
  );
}

export const sectionLabel = "font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase";
