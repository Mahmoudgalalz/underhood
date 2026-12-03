import type { Metadata } from "next";
import { Suspense } from "react";
import { ExamResultClient } from "./ExamResultClient";

export const metadata: Metadata = { title: "Exam result: The Loop · Underhood" };

export default function ExamResultPage() {
  return (
    <Suspense>
      <ExamResultClient />
    </Suspense>
  );
}
