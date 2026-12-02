import type { Metadata } from "next";
import { CityClient } from "./CityClient";

export const metadata: Metadata = { title: "The city · Underhood" };

export default function CityPage() {
  return <CityClient />;
}
