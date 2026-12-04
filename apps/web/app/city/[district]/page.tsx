import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { districts } from "@underhood/content";
import { DistrictClient } from "./DistrictClient";

const open = districts.filter((d) => d.isOpen);
export const generateStaticParams = () => open.map((d) => ({ district: d.id }));
export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ district: string }> }): Promise<Metadata> {
  const { district } = await params;
  const d = open.find((x) => x.id === district);
  return { title: `${d?.name ?? "District"} · Underhood` };
}

/** One open district: The Core, The Loop or The Harbor. Closed districts have a waitlist on /city. */
export default async function DistrictPage({ params }: { params: Promise<{ district: string }> }) {
  const { district } = await params;
  if (!open.some((d) => d.id === district)) notFound();
  return <DistrictClient id={district} />;
}
