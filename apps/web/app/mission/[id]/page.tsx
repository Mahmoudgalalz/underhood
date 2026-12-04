import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { districts, missions } from "@underhood/content";
import { DesktopGate } from "@/components/shell/DesktopGate";
import { MissionClient } from "./MissionClient";

export const dynamicParams = false;
export function generateStaticParams() {
  return missions.map((m) => ({ id: m.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const m = missions.find((x) => x.id === id);
  return { title: m ? `${m.title} · Underhood` : "Underhood" };
}

export default async function MissionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = missions.find((x) => x.id === id);
  if (!m) notFound();
  // Next in city order: the rest of this district, then the next district's first mission.
  const next = missions.find((x) => x.order === m.order + 1);
  const district = districts.find((d) => d.id === m.district)?.name ?? "The Loop";
  return (
    <DesktopGate>
      <MissionClient id={m.id} district={district} nextHref={next ? `/mission/${next.id}` : `/city/${m.district}`} exitHref={`/city/${m.district}`} />
    </DesktopGate>
  );
}
