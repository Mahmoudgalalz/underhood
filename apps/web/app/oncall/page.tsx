import type { Metadata } from "next";
import { OnCallClient } from "./OnCallClient";

export const metadata: Metadata = { title: "On call · Underhood" };

export default function OnCallPage() {
  return <OnCallClient />;
}
