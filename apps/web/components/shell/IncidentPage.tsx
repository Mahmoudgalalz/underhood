import Link from "next/link";
import { buttonClass } from "../ui/Button";
import { Wordmark } from "./Wordmark";

/** Errors framed as incidents: red status bar, the code, one way back, and an id in mono for support. */
export function IncidentPage({ code, line, id }: { code: 404 | 500; line: string; id?: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="h-1 bg-status-incident" aria-hidden />
      <header className="mx-auto w-full max-w-[1200px] px-6 py-4">
        <Wordmark />
      </header>
      <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col justify-center gap-6 px-6 pb-24">
        <p className="flex items-center gap-2 font-mono text-small text-status-incident">
          <span className="size-2 rounded-full bg-status-incident motion-safe:animate-[uh-dot_1.2s_ease-in-out_infinite]" aria-hidden />
          incident {code}
        </p>
        <h1 className="font-display text-display font-semibold">
          Incident {code}: {line}
        </h1>
        <div>
          <Link href="/city" className={buttonClass("primary", "lg")}>
            Back to the city
          </Link>
        </div>
        {id && <p className="font-mono text-small text-text-muted">{id}</p>}
      </main>
    </div>
  );
}
