/**
 * Order drills: event-loop snippets built from templates, seeded and deterministic. The player
 * predicts the order of the console lines. The expected order comes from a small model of the event
 * loop below; packages/sandbox/test/drills-check.ts runs hundreds of drills through the real sandbox
 * and asserts the model agrees with it, so the browser's output is the answer key.
 *
 * Templates stay inside what the model and every runtime agree on:
 * - no `await` of a hand-made promise (`await Promise.resolve()`, `await new Promise(...)`): the
 *   sandbox's traced Promise subclass makes those adopt like a thenable (2 extra ticks);
 *   only `await null` and `await` of an async function's own promise are used;
 * - timers must fire well apart (TIMER_GAP_MS), unless they share a delay and were created in the
 *   same turn of the loop (then creation order decides, everywhere). Same-delay timers made in
 *   different turns, or near-equal fire times, are rejected and the generator rolls again.
 */

export type DrillDifficulty = 1 | 2 | 3;
export const DRILL_DIFFICULTIES: { id: DrillDifficulty; label: string; lines: [number, number] }[] = [
  { id: 1, label: "Warm-up", lines: [3, 4] },
  { id: 2, label: "Standard", lines: [4, 5] },
  { id: 3, label: "Tricky", lines: [5, 6] },
];

export interface Drill {
  seed: number;
  difficulty: DrillDifficulty;
  code: string;
  /** The log lines in a shuffled order (never the answer itself). */
  options: string[];
  /** The order the lines print in. */
  answer: string[];
  /** One line on why. */
  why: string;
}
export type PublicDrill = Pick<Drill, "seed" | "difficulty" | "code" | "options">;

/** Timers closer than this (model ms) are too close to call on a real, jittery clock. */
export const TIMER_GAP_MS = 8;
/** Every timer fires before the sandbox stops waiting (entry mode waits ~110 ms after main). */
export const TIMER_MAX_MS = 70;

// ---- IR ----
type Log = { k: "log"; label: string };
type Stmt =
  | Log
  | { k: "timeout"; delay: number; body: Stmt[] }
  | { k: "micro"; body: Stmt[] }
  | { k: "then"; chain: Stmt[][] }
  | { k: "executor"; body: Log[]; then: Stmt[] }
  | { k: "call"; fn: string };
type Await = { k: "null" } | { k: "call"; fn: string };
interface AsyncFn {
  name: string;
  /** segments.length === awaits.length + 1 */
  segments: Stmt[][];
  awaits: Await[];
}
interface Program {
  main: Stmt[];
  fns: AsyncFn[];
}

// ---- seeded randomness ----
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rng = () => number;
const int = (r: Rng, n: number) => Math.floor(r() * n);
const pick = <T>(r: Rng, xs: readonly T[]): T => xs[int(r, xs.length)]!;
const chance = (r: Rng, p: number) => r() < p;
export function shuffleWith<T>(r: Rng, xs: readonly T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = int(r, i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

// ---- generation ----
const log = (): Log => ({ k: "log", label: "" });
const FN_NAMES = ["load", "step"] as const;

interface Gen {
  r: Rng;
  d: DrillDifficulty;
  fns: AsyncFn[];
}

/** A callback body. Level 3 may nest one more async step inside it. */
function body(g: Gen, depth: number): Stmt[] {
  const out: Stmt[] = [log()];
  if (g.d === 3 && depth < 2 && chance(g.r, 0.45)) {
    const nested = pick(g.r, ["micro", "then", "timeout", "timeout"] as const);
    if (nested === "micro") out.push({ k: "micro", body: [log()] });
    else if (nested === "then") out.push({ k: "then", chain: [[log()]] });
    else out.push({ k: "timeout", delay: pick(g.r, [0, 0, 10]), body: [log()] });
    if (chance(g.r, 0.3)) out.reverse();
  }
  return out;
}

function asyncFn(g: Gen): AsyncFn | null {
  const name = FN_NAMES.find((n) => !g.fns.some((f) => f.name === n));
  if (!name) return null;
  const fn: AsyncFn = { name, segments: [[log()]], awaits: [] };
  g.fns.push(fn);
  const awaits = g.d === 3 ? 1 + int(g.r, 2) : 1;
  for (let i = 0; i < awaits; i++) {
    // `await step()`: the callee runs synchronously up to its own first await.
    if (g.d === 3 && name === "load" && !g.fns.some((f) => f.name === "step") && chance(g.r, 0.5)) {
      const callee = asyncFn(g)!;
      // the callee never awaits back into the caller
      fn.awaits.push({ k: "call", fn: callee.name });
    } else fn.awaits.push({ k: "null" });
    // An empty segment between two awaits is a two-tick pause (level 3 only).
    fn.segments.push(g.d === 3 && i < awaits - 1 && chance(g.r, 0.35) ? [] : [log()]);
  }
  return fn;
}

function item(g: Gen): Stmt {
  const kinds =
    g.d === 1
      ? (["log", "timeout", "then", "micro"] as const)
      : (["log", "timeout", "timeout", "then", "micro", "executor", "call", "call"] as const);
  const k = pick(g.r, kinds);
  const delays = g.d === 1 ? [0] : g.d === 2 ? [0, 0, 10] : [0, 0, 10, 20];
  switch (k) {
    case "log":
      return log();
    case "timeout":
      return { k: "timeout", delay: pick(g.r, delays), body: body(g, 1) };
    case "micro":
      return { k: "micro", body: body(g, 1) };
    case "then": {
      const len = g.d === 1 ? 1 : 1 + int(g.r, 2);
      return { k: "then", chain: Array.from({ length: len }, () => body(g, 1)) };
    }
    case "executor":
      return { k: "executor", body: [log()], then: body(g, 1) };
    case "call": {
      const fn = asyncFn(g);
      return fn ? { k: "call", fn: fn.name } : log();
    }
  }
}

function generateProgram(r: Rng, d: DrillDifficulty): Program {
  const g: Gen = { r, d, fns: [] };
  const items = d === 1 ? 3 + int(r, 2) : d === 2 ? 3 + int(r, 2) : 3 + int(r, 3);
  const main = Array.from({ length: items }, () => item(g));
  // an async function the player sees but nobody calls would print nothing: call each from main
  const called = new Set<string>();
  const walk = (ss: Stmt[]) => ss.forEach((s) => (s.k === "call" ? called.add(s.fn) : s.k === "timeout" || s.k === "micro" ? walk(s.body) : s.k === "then" ? s.chain.forEach(walk) : null));
  walk(main);
  for (const f of g.fns) for (const a of f.awaits) if (a.k === "call") called.add(a.fn);
  for (const f of g.fns) if (!called.has(f.name)) main.push({ k: "call", fn: f.name });
  return { main, fns: g.fns };
}

/** Every log, in the order it appears in the source (main first, then each function). */
function logsInSourceOrder(p: Program): Log[] {
  const out: Log[] = [];
  const walk = (ss: Stmt[]) => {
    for (const s of ss) {
      if (s.k === "log") out.push(s);
      else if (s.k === "timeout" || s.k === "micro") walk(s.body);
      else if (s.k === "then") s.chain.forEach(walk);
      else if (s.k === "executor") {
        walk(s.body);
        walk(s.then);
      }
    }
  };
  walk(p.main);
  for (const f of p.fns) f.segments.forEach(walk);
  return out;
}

// ---- the event-loop model ----
interface MPromise {
  done: boolean;
  reactions: (() => void)[];
}
interface Printed {
  label: string;
  /** 0 = the main script's turn; n = the n-th timer to fire. */
  turn: number;
  micro: boolean;
}
interface FiredTimer {
  at: number;
  /** Sum of the delays along the way (what the player would add up). */
  nominal: number;
  delay: number;
  createdInTurn: number;
}

/** Runs the program on a model loop: one macrotask at a time, then every microtask. */
function simulate(p: Program): { printed: Printed[]; timers: FiredTimer[] } {
  const printed: Printed[] = [];
  const microq: (() => void)[] = [];
  const pending: (FiredTimer & { seq: number; run: () => void })[] = [];
  const fired: FiredTimer[] = [];
  let now = 0;
  let nominal = 0;
  let turn = 0;
  let inMicro = false;
  let seq = 0;
  const fns = new Map(p.fns.map((f) => [f.name, f]));

  const resolved = (): MPromise => ({ done: true, reactions: [] });
  const settle = (pr: MPromise) => {
    pr.done = true;
    microq.push(...pr.reactions);
    pr.reactions = [];
  };
  const then = (pr: MPromise, cb: () => void): MPromise => {
    const next: MPromise = { done: false, reactions: [] };
    const job = () => {
      cb();
      settle(next);
    };
    if (pr.done) microq.push(job);
    else pr.reactions.push(job);
    return next;
  };
  const callAsync = (name: string): MPromise => {
    const f = fns.get(name)!;
    const result: MPromise = { done: false, reactions: [] };
    const run = (i: number) => {
      exec(f.segments[i]!);
      const a = f.awaits[i];
      if (!a) return settle(result);
      // `await x` resumes in a microtask once x has settled (one tick for null or a native promise)
      then(a.k === "null" ? resolved() : callAsync(a.fn), () => run(i + 1));
    };
    run(0);
    return result;
  };
  const exec = (ss: Stmt[]) => {
    for (const s of ss) {
      switch (s.k) {
        case "log":
          printed.push({ label: s.label, turn, micro: inMicro });
          break;
        case "timeout": {
          const b = s.body;
          // Node clamps 0 to 1 ms; browsers fire 0 immediately. TIMER_GAP_MS absorbs the difference.
          pending.push({ at: now + Math.max(1, s.delay), nominal: nominal + s.delay, seq: ++seq, delay: s.delay, createdInTurn: turn, run: () => exec(b) });
          break;
        }
        case "micro": {
          const b = s.body;
          microq.push(() => exec(b));
          break;
        }
        case "then": {
          let pr = resolved();
          for (const b of s.chain) pr = then(pr, () => exec(b));
          break;
        }
        case "executor": {
          exec(s.body); // the executor runs synchronously
          const b = s.then;
          then(resolved(), () => exec(b));
          break;
        }
        case "call":
          callAsync(s.fn);
          break;
      }
    }
  };
  const drain = () => {
    inMicro = true;
    while (microq.length) microq.shift()!();
    inMicro = false;
  };

  exec(p.main);
  drain();
  while (pending.length) {
    pending.sort((a, b) => a.at - b.at || a.seq - b.seq);
    const t = pending.shift()!;
    now = t.at;
    nominal = t.nominal;
    turn++;
    fired.push({ at: t.at, nominal: t.nominal, delay: t.delay, createdInTurn: t.createdInTurn });
    t.run();
    drain();
  }
  return { printed, timers: fired };
}

/** Timer orders every runtime agrees on (see the header). */
function timersUnambiguous(timers: FiredTimer[]): boolean {
  for (let i = 0; i < timers.length; i++)
    for (let j = i + 1; j < timers.length; j++) {
      const a = timers[i]!;
      const b = timers[j]!;
      if (a.at === b.at && a.delay === b.delay && a.createdInTurn === b.createdInTurn) continue;
      if (Math.abs(a.at - b.at) < TIMER_GAP_MS) return false;
    }
  return timers.every((t) => t.at <= TIMER_MAX_MS);
}

// ---- rendering ----
const q = (label: string) => JSON.stringify(label);
function renderBlock(ss: Stmt[], ind: string): string[] {
  const out: string[] = [];
  for (const s of ss) {
    switch (s.k) {
      case "log":
        out.push(`${ind}console.log(${q(s.label)});`);
        break;
      case "timeout":
        out.push(...wrapCallback(`${ind}setTimeout(`, s.body, ind, `, ${s.delay});`));
        break;
      case "micro":
        out.push(...wrapCallback(`${ind}queueMicrotask(`, s.body, ind, `);`));
        break;
      case "then":
        out.push(`${ind}Promise.resolve()`);
        s.chain.forEach((b, i) => out.push(...wrapCallback(`${ind}  .then(`, b, `${ind}  `, i === s.chain.length - 1 ? ");" : ")")));
        break;
      case "executor":
        out.push(`${ind}new Promise((resolve) => {`, ...renderBlock(s.body, ind + "  "), `${ind}  resolve();`);
        out.push(...wrapCallback(`${ind}}).then(`, s.then, ind, `);`));
        break;
      case "call":
        out.push(`${ind}${s.fn}();`);
        break;
    }
  }
  return out;
}
function wrapCallback(head: string, b: Stmt[], ind: string, tail: string): string[] {
  if (b.length === 1 && b[0]!.k === "log") return [`${head}() => console.log(${q(b[0]!.label)})${tail}`];
  return [`${head}() => {`, ...renderBlock(b, ind + "  "), `${ind}}${tail}`];
}
function render(p: Program): string {
  const lines = ["export function main() {", ...renderBlock(p.main, "  "), "}"];
  for (const f of p.fns) {
    lines.push("", `async function ${f.name}() {`);
    f.segments.forEach((seg, i) => {
      lines.push(...renderBlock(seg, "  "));
      const a = f.awaits[i];
      if (a) lines.push(a.k === "null" ? "  await null;" : `  await ${a.fn}();`);
    });
    lines.push("}");
  }
  return lines.join("\n") + "\n";
}

// ---- the one-line why ----
function explain(printed: Printed[], timers: FiredTimer[], p: Program): string {
  const parts: string[] = [];
  const sync = printed.filter((x) => x.turn === 0 && !x.micro).map((x) => x.label);
  const micro = printed.filter((x) => x.turn === 0 && x.micro).map((x) => x.label);
  if (sync.length) parts.push(`Synchronous code runs first: ${sync.join(", ")}.`);
  if (micro.length) parts.push(`Then the microtask queue drains before any timer: ${micro.join(", ")}.`);
  const turns = timers.map((t, i) => {
    const own = printed.filter((x) => x.turn === i + 1);
    const head = own.filter((x) => !x.micro).map((x) => x.label);
    const tail = own.filter((x) => x.micro).map((x) => x.label);
    return `${head.join(", ") || "(nothing)"} at ${t.nominal} ms${tail.length ? `, then its microtasks ${tail.join(", ")}` : ""}`;
  });
  if (turns.length) parts.push(`Timers fire last, one task at a time: ${turns.join("; ")}.`);
  if (p.fns.length) parts.push("An async function runs synchronously until its first await; the rest resumes as a microtask.");
  return parts.join(" ");
}

// ---- public API ----
const SEED_MAX = 0xffffffff;
export const isDrillSeed = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= SEED_MAX;
export const randomDrillSeed = () => Math.floor(Math.random() * SEED_MAX);

/**
 * The same seed and difficulty always give the same drill, so the server can re-generate it to
 * check an answer. Rejection-sampled: rolls again until the drill has the right number of lines,
 * isn't just "top to bottom", and its timers are unambiguous.
 */
export function generateDrill(seed: number, difficulty: DrillDifficulty): Drill {
  const r = mulberry32((seed ^ Math.imul(difficulty, 0x9e3779b1)) >>> 0);
  const [min, max] = DRILL_DIFFICULTIES.find((d) => d.id === difficulty)!.lines;
  for (let tries = 0; ; tries++) {
    const p = tries < 400 ? generateProgram(r, difficulty) : fallback(difficulty);
    const logs = logsInSourceOrder(p);
    if (tries < 400 && (logs.length < min || logs.length > max)) continue;
    logs.forEach((l, i) => (l.label = String.fromCharCode(65 + i)));
    const { printed, timers } = simulate(p);
    const answer = printed.map((x) => x.label);
    const source = logs.map((l) => l.label);
    if (tries < 400 && (answer.join() === source.join() || !timersUnambiguous(timers))) continue;
    let options = shuffleWith(r, answer);
    if (options.join() === answer.join()) options = [...options.slice(1), options[0]!];
    return { seed, difficulty, code: render(p), options, answer, why: explain(printed, timers, p) };
  }
}

/** A known-good drill per level, in case rejection sampling ever runs dry (it hasn't in tests). */
function fallback(d: DrillDifficulty): Program {
  if (d === 1) return { main: [log(), { k: "timeout", delay: 0, body: [log()] }, { k: "then", chain: [[log()]] }, log()], fns: [] };
  if (d === 2)
    return {
      main: [log(), { k: "timeout", delay: 0, body: [log()] }, { k: "call", fn: "load" }, log()],
      fns: [{ name: "load", segments: [[log()], [log()]], awaits: [{ k: "null" }] }],
    };
  return {
    main: [{ k: "timeout", delay: 0, body: [log(), { k: "micro", body: [log()] }] }, { k: "then", chain: [[log()], [log()]] }, { k: "call", fn: "load" }, log()],
    fns: [{ name: "load", segments: [[log()], []], awaits: [{ k: "null" }] }],
  };
}

export const publicDrill = (d: Drill): PublicDrill => ({ seed: d.seed, difficulty: d.difficulty, code: d.code, options: d.options });

/** Exact order only: a drill is right or it isn't. */
export function checkDrillOrder(answer: readonly string[], order: readonly string[]): boolean {
  return answer.length === order.length && answer.every((x, i) => x === order[i]);
}
