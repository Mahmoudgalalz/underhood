import type { MetadataRoute } from "next";
import { tokens } from "@underhood/ui/tokens";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Underhood",
    short_name: "Underhood",
    start_url: "/",
    display: "standalone",
    theme_color: tokens.color.bg.base,
    background_color: tokens.color.bg.base,
    icons: [
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
