import type { MetadataRoute } from "next";
import { PUBLIC_APP_ENV } from "@/lib/env";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  // Staging must never be indexed.
  if (PUBLIC_APP_ENV !== "production") return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${process.env.NEXT_PUBLIC_APP_URL}/sitemap.xml` };
}
