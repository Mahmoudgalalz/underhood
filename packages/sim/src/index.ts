// M3: trace events -> timeline for the scene. The event shape is fixed by the spec (Sandbox and the trace protocol).
export type TraceType = "task.enqueue" | "task.start" | "task.end" | "promise.create" | "promise.resolve" | "promise.reject" | "log" | "error";
export type Queue = "stack" | "micro" | "macro";
export interface TraceEvent { seq: number; t: number; type: TraceType; queue: Queue; id: string; parentId?: string; label: string }
