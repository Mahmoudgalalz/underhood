import type { Metadata, Viewport } from "next";
import { PUBLIC_APP_ENV } from "@/lib/env";
import { tokens } from "@underhood/ui/tokens";
import { ToastProvider } from "@/components/ui/Toast";
import { ConsentBanner } from "@/components/shell/ConsentBanner";
import { ReportProblem } from "@/components/shell/ReportProblem";
import "./globals.css";

const isProd = PUBLIC_APP_ENV === "production";

export const metadata: Metadata = {
  title: "Underhood: learn to review AI code by fixing a city",
  description:
    "A browser game where you fix a city an AI wrote and nobody reviewed. Learn to brief, review and verify AI code, and the async fundamentals underneath it.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  openGraph: {
    type: "website",
    siteName: "Underhood",
    title: "Underhood: learn to review AI code by fixing a city",
    description: "Your AI built the city. Can you keep it running? A browser game about briefing, reviewing and verifying AI code.",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Underhood: Your AI built the city. Can you keep it running?" }],
  },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
  robots: isProd ? { index: true, follow: true } : { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: tokens.color.bg.base, colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-bg-base text-text-primary">
        {PUBLIC_APP_ENV === "staging" && (
          <div className="fixed bottom-[calc(var(--uh-dock)+12px)] left-3 z-[var(--uh-z-toast)] rounded-sm border border-status-warning px-2 py-1 font-mono text-small text-status-warning">
            staging
          </div>
        )}
        <ToastProvider>
          {children}
          <ReportProblem />
          <ConsentBanner />
        </ToastProvider>
      </body>
    </html>
  );
}
