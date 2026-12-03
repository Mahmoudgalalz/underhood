import { Building2, SatelliteDish, Wrench, Zap, type LucideIcon } from "lucide-react";
import type { Mission } from "@underhood/content/schema";

export type MissionType = Mission["type"];

/** What each mission type is, in one line, and the building that stands for it on the district map. */
export const MISSION_TYPES: Record<MissionType, { label: string; building: string; blurb: string; icon: LucideIcon }> = {
  manual: {
    label: "Manual",
    building: "Workshop",
    blurb: "Echo is locked. You write it yourself, and it's the only type that earns a license.",
    icon: Wrench,
  },
  assisted: {
    label: "Assisted",
    building: "Office tower",
    blurb: "Echo is on. You brief it, review its patch and answer for what ships.",
    icon: Building2,
  },
  hunt: {
    label: "Hunt",
    building: "Lab",
    blurb: "Echo cites APIs, and one of them is made up. Check its claims against the docs.",
    icon: SatelliteDish,
  },
  outage: {
    label: "Outage",
    building: "Power station",
    blurb: "Echo goes offline mid-shift. You finish what it started.",
    icon: Zap,
  },
};
