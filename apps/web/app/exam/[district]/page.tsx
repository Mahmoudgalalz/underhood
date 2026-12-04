import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { districts, licenses } from "@underhood/content";
import { ExamClient } from "./ExamClient";

/** Districts with an exam: open, with licenses to earn. */
const examDistricts = districts.filter((d) => d.isOpen && licenses.some((l) => l.district === d.id));
export const generateStaticParams = () => examDistricts.map((d) => ({ district: d.id }));
export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ district: string }> }): Promise<Metadata> {
  const { district } = await params;
  const d = districts.find((x) => x.id === district);
  return { title: `Certification exam: ${d?.name ?? "Underhood"} · Underhood` };
}

export default async function ExamPage({ params }: { params: Promise<{ district: string }> }) {
  const { district } = await params;
  if (!examDistricts.some((d) => d.id === district)) notFound();
  return <ExamClient district={district} />;
}
