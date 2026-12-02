import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { db } from "@/lib/env";
import { handleProblem } from "@/lib/handles";
import { json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Handle availability for /welcome, with suggestions when taken. */
export async function GET(req: Request, { params }: { params: Promise<{ handle: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const h = decodeURIComponent((await params).handle).toLowerCase();
  const problem = handleProblem(h);
  if (problem) return json({ available: false, reason: problem, suggestions: [] });
  const owner = await db().query.user.findFirst({ where: eq(schema.user.handle, h), columns: { id: true } });
  if (!owner || owner.id === user.id) return json({ available: true });
  const candidates = [`${h.slice(0, 17)}-${(Math.random() * 90 + 10) | 0}`, `${h.slice(0, 15)}-dev`, `${h.slice(0, 14)}-ops`];
  const free: string[] = [];
  for (const c of candidates) if (!(await db().query.user.findFirst({ where: eq(schema.user.handle, c), columns: { id: true } }))) free.push(c);
  return json({ available: false, reason: "That handle is taken.", suggestions: free.slice(0, 3) });
}
