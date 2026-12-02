"use client";
import "./globals.css";
import { IncidentPage } from "@/components/shell/IncidentPage";
import { RequestId } from "./request-id";

/** Last resort when the root layout itself fails: renders its own html and body. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-bg-base text-text-primary">
        <IncidentPage code={500} line="something under the hood failed. We've logged it." id={<RequestId digest={error.digest} />} />
      </body>
    </html>
  );
}
