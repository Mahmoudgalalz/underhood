"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Trophy } from "lucide-react";
import { api } from "@/lib/client/api";
import { Countdown } from "./Countdown";

type Current = { slug: string; title: string; summary: string; endsAt: number } | null;

/** City hub side column: this week's challenge, or nothing at all when none is running. */
export function WeeklyChallengeCard() {
  const [c, setC] = useState<Current>(null);
  useEffect(() => {
    let live = true;
    api<{ current: Current }>("/api/challenges").then(
      (r) => live && setC(r.current),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  if (!c) return null;
  return (
    <Link
      href={`/challenges/${c.slug}`}
      className="group block rounded-lg border border-border-default bg-bg-surface p-4 transition-colors duration-[var(--uh-duration-fast)] hover:border-border-strong hover:bg-bg-raised"
    >
      <p className="flex items-center justify-between gap-2 font-mono text-[11px] tracking-[0.08em] text-text-subtle uppercase">
        <span className="flex items-center gap-1.5">
          <Trophy size={14} strokeWidth={1.5} className="text-text-secondary group-hover:text-brand-amber" aria-hidden /> Weekly challenge
        </span>
        <Countdown to={c.endsAt} prefix="" endedText="closed" className="normal-case tracking-normal" />
      </p>
      <span className="mt-1 block font-semibold">{c.title}</span>
      <span className="block text-small text-text-secondary">{c.summary}</span>
    </Link>
  );
}
