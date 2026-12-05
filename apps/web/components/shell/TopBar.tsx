"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LogOut, Settings, Shield, User } from "lucide-react";
import { GATE_HINT, RANKS, type Rank } from "@underhood/game";
import type { Me } from "@/lib/client/me";
import { avatarSeedOf } from "@/lib/avatar";
import { signOut } from "@/lib/client/auth";
import { Avatar } from "../ui/Avatar";
import { buttonClass } from "../ui/Button";
import { RankChip, XPBar } from "../ui/Game";
import { LicenseGlyph } from "../game/LicenseBadge";
import { Wordmark } from "./Wordmark";

/** 56 px, signed-in, outside missions: wordmark, rank, XP to next rank, licenses, avatar menu. */
export function TopBar({ me }: { me: Me | null }) {
  const u = me?.user;
  return (
    <header className="sticky top-0 z-[var(--uh-z-nav)] flex h-14 items-center justify-between border-b border-border-default bg-bg-base/90 px-6 backdrop-blur">
      <Wordmark href={u ? "/city" : "/"} />
      {u ? (
        <div className="flex items-center gap-5">
          <nav aria-label="Daily, timed and weekly modes" className="flex gap-4 text-small text-text-secondary max-md:hidden">
            <Link href="/daily" className="hover:text-text-primary">Daily Diff</Link>
            <Link href="/gauntlet" className="hover:text-text-primary">Gauntlet</Link>
            <Link href="/challenges" className="hover:text-text-primary">Challenges</Link>
            <Link href="/leaderboard" className="hover:text-text-primary">Leaderboard</Link>
          </nav>
          <RankChip rank={me?.level?.rank ?? u.rank} />
          {me?.level ? <LevelReadout xp={u.xp} level={me.level} /> : <XpReadout xp={u.xp} next={me?.nextRank ?? null} rank={u.rank} />}
          <span className="flex items-center gap-1.5 text-small text-text-secondary" aria-label={`${me?.licenses?.length ?? 0} licenses`}>
            <LicenseGlyph /> {me?.licenses?.length ?? 0}
          </span>
          <AvatarMenu handle={u.handle} seed={avatarSeedOf(u)} image={u.avatarImage} isAdmin={!!me?.isAdmin} />
        </div>
      ) : me ? (
        <Link href="/signin" className={buttonClass("secondary", "sm")}>
          Sign in
        </Link>
      ) : null}
    </header>
  );
}

function XpReadout({ xp, next, rank }: { xp: number; next: { rank: string; xp: number } | null; rank: string }) {
  const floor = RANKS.find((r) => r.rank === rank)?.xp ?? 0;
  return (
    <div className="flex items-center gap-3">
      <XPBar value={next ? xp - floor : 1} max={next ? next.xp - floor : 1} />
      <span className="text-small text-text-secondary tabular-nums">{next ? `${xp} / ${next.xp} XP` : `${xp} XP`}</span>
    </div>
  );
}

/** "Lv 7", a bar to the next level and the XP still needed; past a rank gate it says what's needed instead. */
function LevelReadout({ xp, level: l }: { xp: number; level: NonNullable<Me["level"]> }) {
  const left = l.next === null ? null : Math.max(0, l.next - xp);
  return (
    <div className="flex items-center gap-3">
      <span className="font-mono text-small text-text-primary">Lv {l.level}</span>
      <XPBar value={l.next && !l.capped ? xp - l.floor : 1} max={l.next && !l.capped ? l.next - l.floor : 1} />
      <span className="text-small text-text-secondary tabular-nums">{l.capped ? (GATE_HINT[l.rank as Rank] ?? `${xp} XP`) : left === null ? `${xp} XP` : `${left} XP to Lv ${l.level + 1}`}</span>
    </div>
  );
}

function AvatarMenu({ handle, seed, image, isAdmin }: { handle: string | null; seed: string; image: string | null; isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", close);
    };
  }, [open]);
  const item = "flex w-full items-center gap-2 rounded-sm px-3 py-2 text-left text-small hover:bg-bg-surface";
  return (
    <div className="relative" ref={ref}>
      <button
        className="flex size-8 items-center justify-center overflow-hidden rounded-full border border-border-strong bg-bg-raised"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((o) => !o)}
      >
        <Avatar seed={seed} image={image} size={30} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-48 rounded-md border border-border-default bg-bg-raised p-1 shadow-lg motion-safe:animate-[uh-in_150ms_var(--ease-ui)]">
          {handle && (
            <Link role="menuitem" href={`/u/${handle}`} className={item}>
              <User size={16} /> Profile
            </Link>
          )}
          <Link role="menuitem" href="/settings" className={item}>
            <Settings size={16} /> Settings
          </Link>
          {isAdmin && (
            <Link role="menuitem" href="/admin" className={item}>
              <Shield size={16} /> Admin
            </Link>
          )}
          <button role="menuitem" className={item} onClick={() => void signOut()}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
