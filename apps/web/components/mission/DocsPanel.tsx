"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { docEntries } from "@underhood/content/docs";

/**
 * The docs terminal: a small reference of the APIs that exist (JavaScript and the mission's api
 * module). Hunt missions send the player here to check what Echo cites. Anything not listed
 * doesn't exist.
 */
export function DocsPanel({ initialQuery = "" }: { initialQuery?: string }) {
  const [q, setQ] = useState(initialQuery);
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase().replace(/\(.*$/, "");
    if (!t) return docEntries;
    return docEntries.filter((e) => e.name.toLowerCase().includes(t) || e.signature.toLowerCase().includes(t) || e.summary.toLowerCase().includes(t));
  }, [q]);
  return (
    <div className="flex h-full flex-col">
      <label className="flex items-center gap-2 border-b border-border-default bg-bg-surface px-4 py-3">
        <Search size={16} className="text-text-secondary" aria-hidden />
        <span className="sr-only">Search the docs</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search, e.g. Promise.race or api.sleep"
          className="w-full bg-transparent font-mono text-code placeholder:text-text-muted focus:outline-none"
        />
      </label>
      <div className="flex-1 overflow-auto p-4" aria-live="polite">
        {hits.length ? (
          <ul className="space-y-4">
            {hits.map((e) => (
              <li key={e.id} className="rounded-md border border-border-default bg-bg-surface p-3">
                <p className="font-mono text-small text-data-cyan">{e.name}</p>
                <p className="mt-1 font-mono text-[12px] leading-5 break-words text-text-secondary">{e.signature}</p>
                <p className="mt-2 text-small text-text-primary">{e.summary}</p>
                {e.example && <pre className="mt-2 overflow-x-auto rounded-sm bg-bg-base px-2 py-1 font-mono text-[12px] text-text-secondary">{e.example}</pre>}
                <p className="mt-2 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">{e.group}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-small text-text-secondary">
            No entry for <span className="font-mono text-text-primary">{q}</span>. This reference lists every API that exists here. If it isn&apos;t listed, it doesn&apos;t exist.
          </p>
        )}
      </div>
    </div>
  );
}
