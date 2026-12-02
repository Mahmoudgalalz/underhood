// M1: module Web Worker runner, sucrase transform, Vitest-compatible test runner and trace shim.
export type { TraceEvent } from "@underhood/sim";
export interface TestResult { name: string; status: "pass" | "fail"; error?: string; durationMs: number }
