"use client";
import { useRouter } from "next/navigation";
import { ChallengeEditor, type EditorValue } from "@/components/admin/ChallengeEditor";

export function NewChallenge({ initial }: { initial: EditorValue }) {
  const router = useRouter();
  return <ChallengeEditor initial={initial} onSaved={(id) => router.push(`/admin/challenges/${id}`)} />;
}
