import { desc, eq, sql } from "drizzle-orm";
import { schema, uuidv7 } from "@underhood/db";
import { challengeInput, parseConfig } from "@/lib/challenges";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/env";
import { error, json } from "@/lib/http";

export const dynamic = "force-dynamic";
const W = schema.weeklyChallenges;

/** Every challenge, newest start first, with entry counts. */
export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const rows = await db()
    .select({
      id: W.id,
      slug: W.slug,
      title: W.title,
      kind: W.kind,
      status: W.status,
      startsAt: W.startsAt,
      endsAt: W.endsAt,
      announcedAt: W.announcedAt,
      entries: sql<number>`(select count(*) from challenge_entries e where e.challenge_id = ${W.id} and e.time_ms is not null)`,
    })
    .from(W)
    .orderBy(desc(W.startsAt))
    .limit(200);
  return json({ challenges: rows.map((r) => ({ ...r, startsAt: +r.startsAt, endsAt: +r.endsAt, announcedAt: r.announcedAt ? +r.announcedAt : null })) });
}

/** Creates a draft. The config is validated for its kind (lib/challenges.ts). */
export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const body = challengeInput.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request", body.error.issues[0]?.message);
  const b = body.data;
  const cfg = parseConfig(b.kind, b.config);
  if (!cfg.ok) return error(400, "bad_config", cfg.error);
  const taken = await db().query.weeklyChallenges.findFirst({ where: eq(W.slug, b.slug), columns: { id: true } });
  if (taken) return error(409, "slug_taken", "That slug is taken.");
  const id = uuidv7();
  await db()
    .insert(W)
    .values({ id, slug: b.slug, title: b.title, summary: b.summary, body: b.body, kind: b.kind, config: cfg.value.config, startsAt: new Date(b.startsAt), endsAt: new Date(b.endsAt), createdBy: admin.id });
  return json({ id });
}
