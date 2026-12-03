import type { Metadata } from "next";
import { DrillsClient } from "./DrillsClient";

export const metadata: Metadata = { title: "Order drills · Underhood", description: "Predict the order an event-loop snippet prints in. Endless, and the sandbox is the answer key." };

export default function DrillsPage() {
  return <DrillsClient />;
}
