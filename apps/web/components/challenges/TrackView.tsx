"use client";
import { useEffect } from "react";
import { track, type AnalyticsEvent } from "@/lib/client/analytics";

/** Fires one analytics event when a server-rendered page mounts. */
export function TrackView({ event, props }: { event: AnalyticsEvent; props: Record<string, unknown> }) {
  const key = JSON.stringify(props);
  useEffect(() => {
    track(event, JSON.parse(key) as Record<string, unknown>);
  }, [event, key]);
  return null;
}
