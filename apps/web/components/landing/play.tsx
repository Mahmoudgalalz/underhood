"use client";
/** The playable sections of the landing page. Each one pays into the warm-up shift (see shift.tsx). */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/client/analytics";
import { DistrictWaitlist, nextDistrict } from "../city/DistrictWaitlist";
import { LicenseBadge } from "../game/LicenseBadge";
import { buttonClass } from "../ui/Button";
import { EchoCore } from "../ui/Echo";
import { EnergyGauge } from "../ui/Game";
import { cx } from "../ui/cx";
import { useShift } from "./shift";

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduce";

/* ------------------------------------------------------------------ phases */

const field = "rounded-md border border-border-strong bg-bg-base px-3 py-2.5 text-[14px]";
// The spec planned a 6 s video clip per phase. There are no clips: each phase is a live mock
// built from real components, plus a one-sentence text description (`desc`) shown under it and
// tied to the panel with aria-describedby. If clips are added, give each a <track kind="captions">.
const PHASES: { name: string; line: string; desc: string; body: () => React.ReactNode }[] = [
  {
    name: "Brief",
    line: "Tell Echo what done means.",
    desc: "A brief with three fields filled in: the goal, the limits, and how you'll know it's done.",
    body: () => (
      <>
        {[
          ["Goal", "Retry the fetch when the network fails."],
          ["Constraints", "At most 3 tries. Back off between them."],
          ["Done when", "It rejects with the last error after the third failure."],
        ].map(([k, v]) => (
          <div key={k} className={field}>
            <small className="mb-0.5 block text-[12px] font-semibold text-text-subtle">{k}</small>
            {v}
          </div>
        ))}
        <p className="text-small text-text-subtle">A sharper brief gets you a better patch. Vague ones get vague code.</p>
      </>
    ),
  },
  {
    name: "Generate",
    line: "Echo writes the patch.",
    desc: "Echo, a violet core, types the patch while its energy gauge drops by one ask.",
    body: () => (
      <>
        <div className="flex gap-3 rounded-lg border border-echo-violet bg-bg-surface p-4">
          <EchoCore state="thinking" size={24} />
          <p className="font-mono text-code">
            reading your brief. writing retry.ts
            <span aria-hidden className="ml-0.5 inline-block h-[15px] w-2 bg-echo-violet align-[-2px] motion-safe:animate-[uh-blink_1s_steps(1)_infinite]" />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <EnergyGauge energy={70} />
          <span className="text-small text-text-subtle">Every ask costs energy.</span>
        </div>
      </>
    ),
  },
  {
    name: "Review",
    line: "Find what's wrong before it ships.",
    desc: "A four-line diff of retry.ts. The while (true) line is flagged as the one you wouldn't ship.",
    body: () => (
      <>
        <div className="overflow-hidden rounded-lg border border-border-default bg-bg-base font-mono text-[14px] leading-6">
          <div className="flex justify-between border-b border-border-default bg-bg-surface px-4 py-2 font-sans text-small text-text-secondary">
            <span>src/retry.ts</span>
            <span>1 flagged</span>
          </div>
          {["  let attempt = 0;", "  while (true) {", "    try { return await fetch(url); }", "    catch { await sleep(2 ** ++attempt * 100); }"].map((l, i) => (
            <div
              key={i}
              className={cx(
                "flex min-w-max gap-3.5 px-4 whitespace-pre",
                i > 0 && "bg-status-success/7",
                i === 1 && "bg-brand-amber/16 outline outline-1 -outline-offset-1 outline-brand-amber",
              )}
            >
              <span className="w-[22px] text-right text-text-muted">{i + 2}</span>
              <span className={cx("w-2.5", i ? "text-status-success" : "text-text-muted")}>{i ? "+" : " "}</span>
              <span>{l}</span>
            </div>
          ))}
        </div>
        <p className="text-small text-text-subtle">Approve or reject. No hints here: you find out after deploy, or later, as an incident.</p>
      </>
    ),
  },
  {
    name: "Deploy",
    line: "Watch your code run in the city.",
    desc: "Packets run through the city. Two checks pass; the third fails because it's still retrying at attempt 7.",
    body: () => (
      <>
        <div className="flex h-[52px] items-center gap-1.5 rounded-md border border-border-default bg-bg-base px-2">
          <Packet>fetch #1</Packet>
          <Packet>retry #2</Packet>
          <Packet incident>retry #7</Packet>
        </div>
        {(
          [
            [true, "returns the response on first success"],
            [true, "retries after a network error"],
            [false, "gives up after 3 tries · still retrying at attempt 7"],
          ] as const
        ).map(([ok, t]) => (
          <div key={t} className="flex items-center gap-2.5 font-mono text-small">
            <span aria-hidden className={cx("size-3.5 shrink-0 rounded-full", ok ? "bg-status-success" : "bg-status-incident")} />
            <span className="sr-only">{ok ? "Passed:" : "Failed:"}</span>
            <span className={ok ? "" : "text-status-incident"}>{t}</span>
          </div>
        ))}
      </>
    ),
  },
  {
    name: "Own it",
    line: "Echo goes offline. Prove you understand it.",
    desc: "Echo is offline. You answer what breaks if attempt++ is removed, with no help.",
    body: () => (
      <>
        <div className="flex items-center gap-2.5 text-text-subtle">
          <EchoCore state="offline" size={24} />
          <span className="font-mono text-small">echo is offline. this part is yours.</span>
        </div>
        <p className="font-semibold">
          What breaks if <span className="font-mono">attempt++</span> is removed?
        </p>
        {["Nothing, the loop still stops", "The backoff never grows and the loop never stops", "fetch() throws a TypeError"].map((o, i) => (
          <div key={o} className={cx(field, i === 1 && "border-brand-amber bg-brand-amber/8")}>
            {o}
          </div>
        ))}
      </>
    ),
  },
];

function Packet({ children, incident }: { children: React.ReactNode; incident?: boolean }) {
  return (
    <span
      className={cx(
        "inline-flex h-7 items-center rounded-full px-2.5 font-mono text-[12px] font-medium text-text-on-amber motion-safe:animate-[uh-in_250ms_var(--ease-ui)]",
        incident ? "bg-status-incident" : "bg-data-cyan",
      )}
    >
      {children}
    </span>
  );
}

/** How it works: WAI-ARIA tabs, arrow keys and Home/End. Opening all five completes an objective. */
export function PhaseTabs() {
  const { award } = useShift();
  const [cur, setCur] = useState(0);
  const [seen, setSeen] = useState<Set<number>>(() => new Set([0]));
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  function pick(i: number, focus = false) {
    const n = (i + PHASES.length) % PHASES.length;
    setCur(n);
    setSeen((s) => (s.has(n) ? s : new Set(s).add(n)));
    if (focus) refs.current[n]?.focus();
  }
  useEffect(() => {
    if (seen.size === PHASES.length) award("phases");
  }, [seen, award]);
  function onKey(e: React.KeyboardEvent) {
    const step = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>)[e.key];
    if (step) pick(cur + step, true);
    else if (e.key === "Home") pick(0, true);
    else if (e.key === "End") pick(PHASES.length - 1, true);
    else return;
    e.preventDefault();
  }
  const p = PHASES[cur]!;
  return (
    <div className="mt-10 grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-start gap-10 max-lg:grid-cols-1">
      <div role="tablist" aria-label="Mission phases" aria-orientation="vertical" onKeyDown={onKey} className="grid gap-1.5">
        {PHASES.map((ph, i) => {
          const sel = i === cur;
          return (
            <button
              key={ph.name}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`phase-tab-${i}`}
              aria-selected={sel}
              aria-controls="phase-panel"
              tabIndex={sel ? 0 : -1}
              onClick={() => pick(i)}
              className={cx(
                "grid w-full grid-cols-[28px_minmax(0,1fr)] gap-x-3.5 gap-y-1 rounded-[12px] border px-4 py-3.5 text-left transition-colors duration-[var(--uh-duration-fast)]",
                sel ? "border-brand-amber bg-bg-surface" : "border-transparent hover:bg-bg-surface",
              )}
            >
              <span
                className={cx(
                  "row-span-2 grid size-7 place-items-center rounded-full font-mono text-[12px]",
                  sel ? "border-2 border-brand-amber text-brand-amber" : seen.has(i) ? "border-[1.5px] border-status-success text-status-success" : "border-[1.5px] border-border-strong text-text-secondary",
                )}
              >
                {i + 1}
              </span>
              <span className="font-display text-[18px] leading-[26px] font-semibold">
                {ph.name}
                {seen.has(i) && !sel && <span className="sr-only"> (seen)</span>}
              </span>
              <span className="text-[14px] text-text-secondary">{ph.line}</span>
            </button>
          );
        })}
      </div>
      <div id="phase-panel" role="tabpanel" aria-labelledby={`phase-tab-${cur}`} aria-describedby="phase-desc" className="flex min-h-[400px] flex-col overflow-hidden rounded-lg border border-border-default bg-bg-base">
        <div className="flex h-11 items-center gap-2.5 border-b border-border-default px-4 text-small text-text-secondary">
          <span className="text-text-primary">The Loop · Retry Storm</span>
          <span>{p.name}</span>
          <span className="ml-auto flex gap-1" aria-hidden>
            {PHASES.map((_, i) => (
              <i key={i} className={cx("h-1 w-[18px] rounded-[2px]", i <= cur ? "bg-brand-amber" : "bg-border-default")} />
            ))}
          </span>
        </div>
        <div key={cur} className="grid flex-1 content-start gap-3 p-5 motion-safe:animate-[uh-in_300ms_var(--ease-ui)]">
          {p.body()}
        </div>
        <p id="phase-desc" className="border-t border-border-default px-5 py-3 text-small text-text-subtle">
          {p.desc}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- spot the bug */

const DIFF: [sign: " " | "+", code: string][] = [
  [" ", "export async function fetchWithRetry(url) {"],
  ["+", "  let attempt = 0;"],
  ["+", "  while (true) {"],
  [" ", "    try {"],
  [" ", "      return await fetch(url);"],
  [" ", "    } catch (err) {"],
  ["+", "      attempt++;"],
  ["+", "      log.warn(`retry ${attempt}`, err);"],
  [" ", "      await sleep(2 ** attempt * 100);"],
  [" ", "    }"],
  [" ", "  }"],
  [" ", "}"],
];
const FLAW = 3;
const TRIES = 2;

function Why() {
  return (
    <p className="mt-1.5 text-small text-text-secondary">
      <span className="font-mono">while (true)</span> has no cap. If the server stays down, this retries forever and the backoff grows without limit: 2<sup>30</sup> × 100 ms
      is about three years.
    </p>
  );
}

/** One diff, one flaw. Two tries, then the reveal. */
export function SpotTheBug() {
  const { award } = useShift();
  const [left, setLeft] = useState(TRIES);
  const [misses, setMisses] = useState<number[]>([]);
  const [shake, setShake] = useState<number | null>(null);
  const [state, setState] = useState<"open" | "right" | "revealed">("open");
  const done = state !== "open";

  function pick(n: number) {
    if (done) return;
    const tries = TRIES - left + 1;
    if (n === FLAW) {
      setState("right");
      award("bug");
      track("spot_the_bug_answered", { correct: true, tries });
      return;
    }
    setMisses((m) => [...m, n]);
    setShake(n);
    setTimeout(() => setShake(null), 320);
    if (left - 1 <= 0) {
      setLeft(0);
      setState("revealed");
      track("spot_the_bug_answered", { correct: false, tries });
    } else setLeft(left - 1);
  }
  const last = misses[misses.length - 1];

  return (
    <>
      <div className="mt-8 flex max-w-[760px] gap-3 rounded-lg border border-echo-violet bg-bg-surface px-4 py-3.5">
        <EchoCore state="confident" size={28} />
        <p className="font-mono text-code">done. patched the retry loop. ship it?</p>
      </div>
      <div className="mt-4 grid grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-6 max-lg:grid-cols-1">
        <div className="overflow-hidden rounded-lg border border-border-default bg-bg-base font-mono text-[14px] leading-6">
          <div className="flex justify-between border-b border-border-default bg-bg-surface px-4 py-2 font-sans text-small font-medium text-text-secondary">
            <span>src/retry.ts</span>
            <span className="font-mono">{state === "right" ? "found" : `${left} ${left === 1 ? "try" : "tries"} left`}</span>
          </div>
          <div role="group" aria-label="Echo's patch. Select the line you would not ship." className="overflow-x-auto">
            {DIFF.map(([sign, code], i) => {
              const n = i + 1;
              const hit = done && n === FLAW;
              const miss = misses.includes(n);
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => pick(n)}
                  disabled={done || miss}
                  aria-pressed={hit || miss}
                  aria-label={`Line ${n}: ${code.trim()}${miss ? " (not this one)" : ""}`}
                  className={cx(
                    "flex w-full min-w-max gap-3.5 px-4 text-left focus-visible:-outline-offset-2",
                    !done && !miss && "cursor-pointer hover:bg-bg-raised",
                    sign === "+" && "bg-status-success/7",
                    hit && "bg-brand-amber/16 outline outline-1 -outline-offset-1 outline-brand-amber",
                    miss && "bg-status-incident/8",
                    shake === n && "motion-safe:animate-[uh-shake_300ms]",
                  )}
                >
                  <span className="w-[22px] shrink-0 text-right text-text-muted">{n}</span>
                  <span className={cx("w-2.5 shrink-0", sign === "+" ? "text-status-success" : "text-text-muted")}>{sign}</span>
                  <span className={cx("whitespace-pre", hit && "text-brand-amber")}>{code}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div aria-live="polite" className={cx("min-h-24 rounded-lg border bg-bg-surface p-4", state === "right" ? "border-brand-amber" : "border-border-default")}>
          {state === "right" ? (
            <>
              <p className="font-semibold text-brand-amber">Good catch: line 3 never stops.</p>
              <Why />
              <a href="#order" className={buttonClass("primary", "sm", "mt-3.5")}>
                Next: own it
              </a>
              <p className="mt-3 text-small text-text-subtle">
                There are 9 more like this in The Loop.{" "}
                <Link href="/play/intro" onClick={() => track("cta_clicked", { location: "spot_the_bug" })} className="text-brand-amber hover:underline max-md:hidden">
                  Play the first mission
                </Link>
              </p>
            </>
          ) : state === "revealed" ? (
            <>
              <p className="font-semibold">It was line 3.</p>
              <Why />
              <p className="mt-2 text-small text-text-subtle">No XP this time. In the game, a missed flaw comes back later as an incident.</p>
            </>
          ) : last ? (
            <>
              <p className="font-semibold">
                <span className="text-status-incident" aria-hidden>
                  ×{" "}
                </span>
                Not that one. Try again.
              </p>
              <p className="mt-1.5 text-small text-text-subtle">Line {last} does what it says. Ask what stops the loop.</p>
            </>
          ) : (
            <>
              <p className="font-semibold">Read it like it&apos;s going to production tonight.</p>
              <p className="mt-1.5 text-small text-text-subtle">Look at what stops the loop, and what happens when the server never comes back.</p>
            </>
          )}
        </div>
      </div>
    </>
  );
}

/* -------------------------------------------------------- predict the order */

type Log = "timeout" | "microtask" | "sync";
const LOGS: Log[] = ["timeout", "microtask", "sync"];
const RIGHT: Log[] = ["sync", "microtask", "timeout"];
type Lanes = { stack: string | null; micro: string | null; task: string | null };
const EMPTY: Lanes = { stack: null, micro: null, task: null };

/** The ownership check in miniature: order three logs, then watch the event loop run them. */
export function PredictOrder() {
  const { award } = useShift();
  const [ans, setAns] = useState<Log[]>([]);
  const [running, setRunning] = useState(false);
  const [lanes, setLanes] = useState<Lanes>(EMPTY);
  const [out, setOut] = useState<Log[]>([]);
  const [verdict, setVerdict] = useState<null | boolean>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  function run() {
    setRunning(true);
    setOut([]);
    setVerdict(null);
    const gap = reduced() ? 0 : 650;
    const steps: (() => void)[] = [
      () => setLanes({ stack: "main script", micro: null, task: null }),
      () => setLanes((l) => ({ ...l, task: "timeout cb" })),
      () => setLanes((l) => ({ ...l, micro: "then cb" })),
      () => {
        setLanes((l) => ({ ...l, stack: "log('sync')" }));
        setOut(["sync"]);
      },
      () => {
        setLanes((l) => ({ ...l, stack: "then cb", micro: null }));
        setOut(["sync", "microtask"]);
      },
      () => {
        setLanes((l) => ({ ...l, stack: "timeout cb", task: null }));
        setOut(RIGHT);
      },
      () => {
        setLanes(EMPTY);
        const ok = ans.join() === RIGHT.join();
        setVerdict(ok);
        if (ok) award("order");
        setRunning(false);
      },
    ];
    timers.current = steps.map((f, i) => setTimeout(f, i * gap));
  }
  function clear() {
    if (running) return;
    setAns([]);
    setOut([]);
    setLanes(EMPTY);
    setVerdict(null);
  }

  return (
    <div className="mt-10 grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6 max-lg:grid-cols-1">
      <div>
        <pre className="overflow-x-auto rounded-[12px] border border-border-default bg-bg-base p-4 font-mono text-code">
          <span className="text-text-subtle">{"// mission 1 · The Order of Things"}</span>
          {"\n"}setTimeout(() =&gt; log(<span className="text-brand-amber">&apos;timeout&apos;</span>), 0);
          {"\n"}Promise.resolve().then(() =&gt; log(<span className="text-brand-amber">&apos;microtask&apos;</span>));
          {"\n"}log(<span className="text-brand-amber">&apos;sync&apos;</span>);
        </pre>
        <div className="my-3.5 flex flex-wrap gap-2" role="group" aria-label="Logs to place in order">
          {LOGS.map((l) => (
            <button
              key={l}
              type="button"
              disabled={ans.includes(l) || running}
              onClick={() => setAns((a) => [...a, l])}
              className="h-10 rounded-full border border-border-strong px-3.5 font-mono text-[14px] font-medium transition-colors duration-[var(--uh-duration-fast)] hover:bg-bg-raised disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent"
            >
              log(&apos;{l}&apos;)
            </button>
          ))}
        </div>
        <ol className="flex min-h-10 flex-wrap items-center gap-2" aria-label="Your prediction">
          {[0, 1, 2].map((i) => (
            <li
              key={i}
              className={cx(
                "grid h-9 min-w-24 place-items-center rounded-[8px] border px-2 font-mono text-small",
                ans[i] ? "border-brand-amber text-text-primary" : "border-dashed border-border-strong text-text-subtle",
              )}
            >
              {i + 1}. {ans[i] ?? <span className="sr-only">empty</span>}
            </li>
          ))}
        </ol>
        <div className="mt-3.5 flex gap-2.5">
          <button type="button" onClick={run} disabled={ans.length < 3 || running} className={buttonClass("primary", "md")}>
            Run it
          </button>
          <button type="button" onClick={clear} disabled={running} className={buttonClass("ghost", "md")}>
            Clear
          </button>
        </div>
      </div>
      <div className="rounded-lg border border-border-default bg-bg-base p-5">
        <div className="grid gap-2.5" aria-label="Event loop" role="group">
          {(
            [
              ["call stack", lanes.stack],
              ["microtask queue", lanes.micro],
              ["task queue", lanes.task],
            ] as const
          ).map(([name, v]) => (
            <div key={name} className="grid grid-cols-[120px_minmax(0,1fr)] items-center gap-3 max-sm:grid-cols-1">
              <b className="font-mono text-[12px] leading-4 font-medium text-text-secondary">{name}</b>
              <div className="flex h-11 items-center gap-1.5 overflow-hidden rounded-md border border-border-default bg-bg-base px-2">{v && <Packet key={v}>{v}</Packet>}</div>
            </div>
          ))}
        </div>
        <div aria-live="polite" className="mt-1.5 min-h-[92px] rounded-md border border-border-default bg-bg-base px-3.5 py-3 font-mono text-small leading-[22px]">
          {out.length === 0 && verdict === null ? (
            <span className="text-text-subtle">console is empty</span>
          ) : (
            out.map((o, i) => (
              <div key={o}>
                <span className="text-text-subtle">{i + 1}</span>&nbsp; {o}
              </div>
            ))
          )}
          {verdict === true && <div className="mt-2 text-status-success">✓ Your prediction matches. The microtask queue drains before the next task, even a 0 ms timeout.</div>}
          {verdict === false && (
            <div className="mt-2 text-status-warning">
              You predicted {ans.join(", ")}. Microtasks run as soon as the stack is empty, before any timer. Clear and try again.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- licenses */

const LICENSE_COPY: Record<string, string> = {
  "event-loop-order": "predict what runs when, by hand.",
  "promise-combinators": "Promise.all, allSettled and race without Echo.",
  "bounded-concurrency": "cap parallel work so the city doesn't fall over.",
};

/**
 * The three licenses of The Loop. The first turns Earned when the visitor predicts the event
 * loop on this page; the last shows the end state (Delegated) as an example.
 */
export function Licenses({ licenses }: { licenses: { id: string; name: string; proof: string }[] }) {
  const { done } = useShift();
  return (
    <ul className="mt-10 grid grid-cols-3 gap-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
      {licenses.map((l, i) => {
        const st = i === 0 && done.order ? "earned" : i === licenses.length - 1 ? "delegated" : "locked";
        const note = { locked: "Locked · prove it by hand first", earned: "Earned on this page · preview", delegated: "Delegated · example of the end state" }[st];
        return (
          <li key={l.id} className="grid grid-cols-[64px_minmax(0,1fr)] items-start gap-4 rounded-lg border border-border-default bg-bg-surface p-6">
            <LicenseBadge state={st} size={64} label={l.name} />
            <div>
              <h3 className="mb-1.5 font-display text-[19px] leading-6 font-semibold">{l.name}</h3>
              <p className="text-small text-text-secondary">
                Proven in {l.proof}: {LICENSE_COPY[l.id] ?? "solve it by hand, without Echo."}
              </p>
              <span
                className={cx(
                  "mt-2.5 inline-block font-mono text-[11px] leading-4 font-medium tracking-[0.08em] uppercase",
                  { locked: "text-text-subtle", earned: "text-brand-amber", delegated: "text-echo-violet" }[st],
                )}
              >
                {note}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* -------------------------------------------------------------------- city */

type District = { id: string; name: string; subject: string; isOpen: boolean; sortOrder: number };
type MissionRow = { id: string; title: string; type: string; district: string; sortOrder: number };

/** Six districts; picking any one scouts it. The open district lists its missions. */
export function CityScout({ districts, missions }: { districts: District[]; missions: MissionRow[] }) {
  const { award } = useShift();
  const open = districts.find((d) => d.isOpen) ?? districts[0]!;
  const lastOpen = [...districts].filter((d) => d.isOpen).pop() ?? open;
  const [picked, setPicked] = useState(open.id);
  const sel = districts.find((d) => d.id === picked) ?? open;
  const here = missions.filter((m) => m.district === sel.id);
  const count = (id: string) => missions.filter((m) => m.district === id).length;
  return (
    <>
      <div className="mt-10 grid grid-cols-3 gap-3 max-lg:grid-cols-2 max-sm:grid-cols-1">
        {districts.map((d) => {
          const on = d.id === picked;
          return (
            <button
              key={d.id}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setPicked(d.id);
                award("scout");
              }}
              className={cx(
                "grid min-h-[132px] content-start gap-1.5 rounded-[12px] border p-[18px] text-left transition-[border-color,opacity] duration-[var(--uh-duration-fast)]",
                d.isOpen ? "border-brand-amber bg-brand-amber/6" : on ? "border-border-strong bg-bg-surface" : "border-border-default bg-bg-surface opacity-60 hover:border-border-strong",
              )}
            >
              <span className={cx("font-mono text-[12px] leading-4 font-medium", d.isOpen ? "text-brand-amber" : "text-text-subtle")}>
                District {String(d.sortOrder + 1).padStart(2, "0")}
              </span>
              <b className="font-display text-[20px] leading-7 font-semibold">{d.name}</b>
              <span className="text-small text-text-secondary">{d.subject}</span>
              <span className={cx("font-mono text-[12px] leading-4 font-medium", d.isOpen ? "text-brand-amber" : "text-text-subtle")}>
                {d.isOpen ? `Open · ${count(d.id)} missions` : d.id === nextDistrict?.id ? "Next district opens" : "Coming soon"}
              </span>
            </button>
          );
        })}
      </div>
      <div aria-live="polite" aria-label={`Missions in ${sel.name}`} className="mt-4 rounded-lg border border-border-default bg-bg-surface px-6 py-5">
        {sel.isOpen ? (
          <ol className="grid grid-cols-3 gap-x-6 gap-y-2.5 max-lg:grid-cols-2 max-sm:grid-cols-1">
            {here.map((m) => {
              const i = m.sortOrder;
              // Only the very first mission of the city is playable without an account.
              const first = sel.id === open.id && i === 0;
              return (
              <li key={m.id} className="flex items-center gap-3 text-[14px]">
                <span
                  aria-hidden
                  className={cx(
                    "grid size-7 shrink-0 place-items-center rounded-full border-2 font-mono text-[11px] font-medium",
                    first ? "border-brand-amber text-brand-amber" : "border-text-muted text-text-muted",
                  )}
                >
                  {first ? "▶" : i}
                </span>
                <span>
                  {first ? (
                    <Link href="/play/intro" onClick={() => track("cta_clicked", { location: "city" })} className="hover:text-brand-amber max-md:pointer-events-none">
                      {m.title}
                    </Link>
                  ) : (
                    m.title
                  )}
                  <small className="block font-mono text-[11px] leading-[14px] font-medium text-text-subtle lowercase">
                    m{i} · {m.type}
                    {first ? " · playable now" : " · locked"}
                  </small>
                </span>
              </li>
              );
            })}
          </ol>
        ) : (
          <div className="space-y-4">
            <p className="text-text-secondary">
              <b className="text-text-primary">{sel.name}</b> is still in fog. Its missions open after {lastOpen.name}. {sel.subject}
            </p>
            {sel.id === nextDistrict?.id && (
              <div className="max-w-[440px]">
                <DistrictWaitlist districtId={sel.id} location="landing" />
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
