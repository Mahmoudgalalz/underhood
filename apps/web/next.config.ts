import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  transpilePackages: ["@underhood/ui", "@underhood/content", "@underhood/db", "@underhood/game", "@underhood/sandbox", "@underhood/sim"],
  poweredByHeader: false,
};

export default nextConfig;

// Gives `next dev` access to the wrangler bindings (local D1, AI, vars) via getCloudflareContext().
if (process.env.NODE_ENV === "development") initOpenNextCloudflareForDev();
