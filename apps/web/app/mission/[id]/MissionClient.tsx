"use client";
import { useMemo } from "react";
import { RemoteDriver } from "@/lib/client/driver";
import { MissionScreen } from "@/components/mission/MissionScreen";

export function MissionClient({ id, district, nextHref }: { id: string; district: string; nextHref: string }) {
  const driver = useMemo(() => new RemoteDriver(id), [id]);
  return <MissionScreen driver={driver} district={district} nextHref={nextHref} />;
}
