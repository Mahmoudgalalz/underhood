import { cf } from "@/lib/env";
import { error, json } from "@/lib/http";
import { JOBS, type Job } from "@/lib/cron";

export const dynamic = "force-dynamic";

declare global {
  // Set by custom-worker.ts for the life of the isolate; never leaves the Worker.
  var __UH_CRON_TOKEN: string | undefined;
}

/**
 * Runs a scheduled job. Only callable from inside the Worker: custom-worker.ts's `scheduled`
 * handler mints a random per-isolate token, stores it on globalThis and sends it in a header on an
 * in-process call to this route. A request from the internet can't know it. Local dev (`pnpm dev`
 * has no cron) may call it directly: curl -X POST localhost:3000/api/cron/incidents
 */
export async function POST(req: Request, { params }: { params: Promise<{ job: string }> }) {
  const token = globalThis.__UH_CRON_TOKEN;
  const local = cf().APP_ENV === "local";
  if (!local && (!token || req.headers.get("x-uh-cron") !== token)) return error(404, "not_found");
  const job = (await params).job;
  if (!(job in JOBS)) return error(404, "not_found");
  const result = await JOBS[job as Job]();
  console.log(`[cron] ${job}`, JSON.stringify(result));
  return json({ ok: true, job, ...result });
}
