import { incidentView, ownIncident } from "@/lib/incidents";
import { json } from "@/lib/http";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const c = await ownIncident(user, (await params).id);
  if (c instanceof Response) return c;
  // The written postmortem (if any) rides along; lib/incidents.ts stays about the trace.
  return json({ ...(await incidentView(user, c)), postmortem: c.postmortem ?? null });
}
