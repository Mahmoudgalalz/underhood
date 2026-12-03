import type { Metadata } from "next";
import { ExamClient } from "./ExamClient";

export const metadata: Metadata = { title: "Certification exam: The Loop · Underhood" };

export default function ExamPage() {
  return <ExamClient district="loop" />;
}
