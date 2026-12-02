import type { Metadata } from "next";
import { IncidentClient } from "./IncidentClient";

export const metadata: Metadata = { title: "Incident · Underhood" };

export default async function IncidentPage({ params }: { params: Promise<{ id: string }> }) {
  return <IncidentClient id={(await params).id} />;
}
