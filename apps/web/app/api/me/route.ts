import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

// M4: Better Auth session lookup (cookie cache first, D1 on miss). Guests get null.
export async function GET() {
  return json({ user: null });
}
