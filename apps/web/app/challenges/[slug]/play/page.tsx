import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { challengeBySlug, publicChallenge } from "@/lib/challenges-server";
import { PlayClient } from "./PlayClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Weekly challenge · Underhood", robots: { index: false } };

export default async function PlayPage({ params }: { params: Promise<{ slug: string }> }) {
  const row = await challengeBySlug((await params).slug, { published: true });
  if (!row) notFound();
  const c = publicChallenge(row);
  if (c.kind !== "review" || c.phase !== "live") redirect(`/challenges/${c.slug}`);
  return <PlayClient challenge={c} />;
}
