import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { challengeInput, parseConfig, phaseOf } from "@/lib/challenges";
import { adminEntries } from "@/lib/challenges-server";
import { emailCounts } from "@/lib/challenge-email";
import { requireAdmin } from "@/lib/admin";
import { avatarImageOf, avatarSeedOf } from "@/lib/avatar";
import { db } from "@/lib/env";
import { error, json } from "@/lib/http";

export const dynamic = "force-dynamic";
const W = schema.weeklyChallenges;
type Ctx = { params: Promise<{ id: string }> };

/** The challenge with its entries and email counts. */
export async function GET(req: Request, { params }: Ctx) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const c = await db().query.weeklyChallenges.findFirst({ where: eq(W.id, (await params).id) });
  if (!c) return error(404, "not_found", "No such challenge.");
  const [entries, emails] = await Promise.all([adminEntries(c.id), emailCounts(c.id)]);
  return json({
    challenge: { ...c, startsAt: +c.startsAt, endsAt: +c.endsAt, announcedAt: c.announcedAt ? +c.announcedAt : null, phase: phaseOf(c) },
    entries: entries.map(({ image, settings, ...e }) => ({ ...e, avatarSeed: avatarSeedOf({ id: e.userId, avatarSeed: e.avatarSeed }), avatarImage: avatarImageOf({ image, settings }), updatedAt: +e.updatedAt })),
    emails,
  });
}

/**
 * Saves the form. Drafts can change anything. Once published and started, the kind and config
 * are locked (everyone must play the same thing); title, copy and dates can still change.
 */
export async function PATCH(req: Request, { params }: Ctx) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const id = (await params).id;
  const c = await db().query.weeklyChallenges.findFirst({ where: eq(W.id, id) });
  if (!c) return error(404, "not_found", "No such challenge.");
  if (c.status === "archived") return error(409, "archived", "Archived challenges can't be edited.");
  const body = challengeInput.safeParse(await req.json().catch(() => null));
  if (!body.success) return error(400, "bad_request", body.error.issues[0]?.message);
  const b = body.data;
  const cfg = parseConfig(b.kind, b.config);
  if (!cfg.ok) return error(400, "bad_config", cfg.error);
  const locked = c.status === "published" && phaseOf(c) !== "upcoming";
  if (locked && (b.kind !== c.kind || JSON.stringify(cfg.value.config) !== JSON.stringify(c.config)))
    return error(409, "locked", "This challenge has started: its kind and config are locked.");
  if (b.slug !== c.slug) {
    const taken = await db().query.weeklyChallenges.findFirst({ where: eq(W.slug, b.slug), columns: { id: true } });
    if (taken) return error(409, "slug_taken", "That slug is taken.");
  }
  await db()
    .update(W)
    .set({
      slug: b.slug,
      title: b.title,
      summary: b.summary,
      body: b.body,
      kind: b.kind,
      config: cfg.value.config,
      startsAt: new Date(b.startsAt),
      endsAt: new Date(b.endsAt),
      updatedAt: new Date(),
    })
    .where(eq(W.id, id));
  return json({ ok: true });
}

/** Drafts only: published challenges are archived instead, so entries stay. */
export async function DELETE(req: Request, { params }: Ctx) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const id = (await params).id;
  const c = await db().query.weeklyChallenges.findFirst({ where: eq(W.id, id), columns: { status: true } });
  if (!c) return error(404, "not_found", "No such challenge.");
  if (c.status !== "draft") return error(409, "not_draft", "Only drafts can be deleted. Archive it instead.");
  await db().delete(W).where(eq(W.id, id));
  return json({ ok: true });
}
