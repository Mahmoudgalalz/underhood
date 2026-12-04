import type { Metadata } from "next";
import { Suspense } from "react";
import { districts, licenses } from "@underhood/content";
import { ExamResultClient } from "./ExamResultClient";

const examDistricts = districts.filter((d) => d.isOpen && licenses.some((l) => l.district === d.id));
export const generateStaticParams = () => examDistricts.map((d) => ({ district: d.id }));
export const dynamicParams = false;

export const metadata: Metadata = { title: "Exam result · Underhood" };

export default async function ExamResultPage({ params }: { params: Promise<{ district: string }> }) {
  const { district } = await params;
  return (
    <Suspense>
      <ExamResultClient district={district} />
    </Suspense>
  );
}
