import { sql } from "drizzle-orm";
import { cf, db } from "@/lib/env";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Smoke test for deploys: confirms the Worker runs and D1 answers. */
export async function GET() {
  const started = Date.now();
  let d1 = "ok";
  try {
    await db().run(sql`select 1`);
  } catch (e) {
    d1 = `error: ${(e as Error).message}`;
  }
  return json({ ok: d1 === "ok", env: cf().APP_ENV, d1, ms: Date.now() - started });
}
