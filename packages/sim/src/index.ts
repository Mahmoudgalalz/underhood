/**
 * Trace events -> a timeline the scene plays back. Building the whole timeline up front is what
 * makes replay, 0.25x slow-motion and step-through work without re-running the player's code.
 */
export type TraceType = "task.enqueue" | "task.start" | "task.end" | "promise.create" | "promise.resolve" | "promise.reject" | "log" | "error";
export type Queue = "stack" | "micro" | "macro";
export interface TraceEvent { seq: number; t: number; type: TraceType; queue: Queue; id: string; parentId?: string; label: string }

export interface Item {
  id: string;
  label: string;
  queue: Queue;
  state: "queued" | "running" | "done" | "error";
}
export interface Frame {
  /** index into the event list that produced this frame */
  index: number;
  event: TraceEvent;
  /** items waiting in each queue, oldest first */
  micro: Item[];
  macro: Item[];
  /** what the single worker arm is holding right now (call stack) */
  running: Item | null;
  logs: string[];
  errors: string[];
  /** plain-language description for screen readers (the 3D view's live text) */
  description: string;
}

/** Events that move nothing visible are dropped from playback but kept in the log. */
const VISIBLE = new Set<TraceType>(["task.enqueue", "task.start", "task.end", "promise.resolve", "promise.reject", "log", "error"]);
const queueName: Record<Queue, string> = { stack: "the call stack", micro: "the microtask conveyor", macro: "the macrotask conveyor" };

export function buildTimeline(events: TraceEvent[]): Frame[] {
  const items = new Map<string, Item>();
  let micro: Item[] = [];
  let macro: Item[] = [];
  const stack: Item[] = [];
  const logs: string[] = [];
  const errors: string[] = [];
  const frames: Frame[] = [];

  events.forEach((ev, index) => {
    let description = "";
    switch (ev.type) {
      case "task.enqueue": {
        const it: Item = { id: ev.id, label: ev.label, queue: ev.queue, state: "queued" };
        items.set(ev.id, it);
        if (ev.queue === "micro") micro = [...micro, it];
        else if (ev.queue === "macro") macro = [...macro, it];
        description = `${ev.label} queued on ${queueName[ev.queue]}.`;
        break;
      }
      case "task.start": {
        const it = items.get(ev.id) ?? { id: ev.id, label: ev.label, queue: ev.queue, state: "queued" as const };
        micro = micro.filter((x) => x.id !== ev.id);
        macro = macro.filter((x) => x.id !== ev.id);
        const running = { ...it, state: "running" as const };
        items.set(ev.id, running);
        stack.push(running);
        description = `The worker arm picks up ${ev.label} from ${queueName[ev.queue]}.`;
        break;
      }
      case "task.end": {
        const i = stack.findIndex((x) => x.id === ev.id);
        if (i >= 0) stack.splice(i, 1);
        description = `${ev.label} finished.`;
        break;
      }
      case "promise.resolve":
        description = "A promise resolved.";
        break;
      case "promise.reject":
        description = `A promise rejected: ${ev.label}.`;
        errors.push(ev.label);
        break;
      case "log":
        logs.push(ev.label);
        description = `Console: ${ev.label}`;
        break;
      case "error":
        errors.push(ev.label);
        description = `Error: ${ev.label}`;
        break;
      default:
        return;
    }
    if (!VISIBLE.has(ev.type)) return;
    frames.push({ index, event: ev, micro, macro, running: stack.at(-1) ?? null, logs: [...logs], errors: [...errors], description });
  });
  return frames;
}

/** Playback delay per frame in ms at 1x. Slow-motion multiplies it by 4. */
export const FRAME_MS = 220;

export function summarize(frames: Frame[]): string {
  const last = frames.at(-1);
  if (!last) return "Nothing ran.";
  const tasks = frames.filter((f) => f.event.type === "task.start");
  const m = tasks.filter((f) => f.event.queue === "micro").length;
  const t = tasks.filter((f) => f.event.queue === "macro").length;
  return `${tasks.length} tasks ran: ${m} microtasks and ${t} macrotasks. ${last.logs.length} log lines${last.errors.length ? `, ${last.errors.length} errors` : ""}.`;
}
