import type { Metadata } from "next";
import { IncidentPage } from "@/components/shell/IncidentPage";
import { RequestId } from "./request-id";

export const metadata: Metadata = { title: "Incident 404 · Underhood", robots: { index: false } };

export default function NotFound() {
  return <IncidentPage code={404} line="this street isn't on the map." id={<RequestId />} />;
}
