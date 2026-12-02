"use client";
import { CheckCircle2, ChevronDown, ChevronUp, XCircle } from "lucide-react";
import type { TestResult } from "@underhood/sandbox";
import { Tabs } from "../ui/Tabs";
import { Cube } from "../ui/Cube";
import { cx } from "../ui/cx";

/** Collapsible bottom drawer (200 px): console output and test results. */
export function Drawer({
  open,
  onToggle,
  tab,
  onTab,
  logs,
  results,
  running,
  error,
}: {
  open: boolean;
  onToggle: () => void;
  tab: "console" | "tests";
  onTab: (t: "console" | "tests") => void;
  logs: string[];
  results: TestResult[];
  running: boolean;
  error?: string;
}) {
  const failed = results.filter((r) => r.status === "fail").length;
  return (
    <section className={cx("flex flex-col border-t border-border-default bg-bg-surface transition-[height] duration-[var(--uh-duration-panel)]", open ? "h-[200px]" : "h-11")} aria-label="Console and tests">
      <div className="flex items-center justify-between">
        <div className="flex-1">
          <Tabs
            label="Drawer"
            value={tab}
            onChange={(t) => (onTab(t), !open && onToggle())}
            tabs={[
              { id: "console", label: "Console", badge: logs.length ? <span className="text-text-subtle">{logs.length}</span> : null },
              {
                id: "tests",
                label: "Tests",
                badge: results.length ? <span className={failed ? "text-status-incident" : "text-status-success"}>{failed ? `${failed} failing` : "all passing"}</span> : null,
              },
            ]}
          />
        </div>
        <button className="mr-3 flex size-8 items-center justify-center rounded-sm text-text-secondary hover:bg-bg-raised" onClick={onToggle} aria-expanded={open} aria-label={open ? "Collapse drawer" : "Expand drawer"}>
          {open ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
      </div>
      {open && (
        <div className="flex-1 overflow-auto px-4 py-2 font-mono text-small" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {running && (
            <p className="flex items-center gap-2 text-text-secondary">
              <Cube size={16} pulse label="Running" /> running in the sandbox…
            </p>
          )}
          {error && <p className="text-status-incident">{error === "the loop never finished" ? "the loop never finished. the run was stopped after 5,000 events or 10 s." : error}</p>}
          {tab === "console" &&
            (logs.length ? logs.map((l, i) => <p key={i} className={l.startsWith("[") ? "text-status-warning" : "text-text-primary"}>{l}</p>) : !running && <p className="text-text-subtle">No output yet. Deploy to run your code.</p>)}
          {tab === "tests" &&
            (results.length ? (
              <ul className="space-y-1">
                {results.map((r) => (
                  <li key={r.name} className="flex items-start gap-2">
                    {r.status === "pass" ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-status-success" aria-label="passed" /> : <XCircle size={16} className="mt-0.5 shrink-0 text-status-incident" aria-label="failed" />}
                    <span>
                      <span className="text-text-primary">{r.name}</span>
                      {r.error && <span className="block text-text-secondary">{r.error}</span>}
                    </span>
                    <span className="ml-auto text-text-subtle">{r.durationMs} ms</span>
                  </li>
                ))}
              </ul>
            ) : (
              !running && <p className="text-text-subtle">Tests unlock at Deploy.</p>
            ))}
        </div>
      )}
    </section>
  );
}
