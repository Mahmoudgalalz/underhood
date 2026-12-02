import type { Metadata } from "next";
import { LoopClient } from "./LoopClient";

export const metadata: Metadata = { title: "The Loop · Underhood" };

export default function LoopPage() {
  return <LoopClient />;
}
