import { getAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";
const handle = (req: Request) => getAuth(new URL(req.url).origin).handler(req);
export { handle as GET, handle as POST };
