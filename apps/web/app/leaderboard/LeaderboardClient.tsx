"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/client/api";
import { useMe } from "@/lib/client/me";
import { TopBar } from "@/components/shell/TopBar";
import { LeaderboardSkeleton, LeaderboardTable, Podium, type LeaderboardEntry } from "@/components/social/LeaderboardTable";
import { Tabs } from "@/components/ui/Tabs";
import { buttonClass } from "@/components/ui/Button";

type Row = { place: number | null; handle: string | null; avatarSeed: string; avatarImage: string | null; level: number; rank: string; xp: number; score: number; points?: number };
type Board = {
  window: "all" | "week";
  district: string | null;
  weekStart: string;
  resetsAt: string;
  rows: Row[];
  districts: { id: string; name: string }[];
  me: (Row & { hidden: boolean }) | null;
};
type TabId = "week" | "all" | `district-${string}`;

const fmt = (n: number) => n.toLocaleString("en");
const query = (t: TabId) => (t.startsWith("district-") ? `window=all&district=${t.slice(9)}` : `window=${t}`);

export function LeaderboardClient() {
  const { me } = useMe();
  const [tab, setTab] = useState<TabId>("week");
  const [boards, setBoards] = useState<Partial<Record<TabId, Board>>>({});
  const [districts, setDistricts] = useState<{ id: string; name: string }[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "all" || t === "week" || t?.startsWith("district-")) setTab(t as TabId);
  }, []);

  // Wait for /api/me so the caller's row comes back with the board; refetch when the player changes.
  const uid = me?.user?.id ?? null;
  useEffect(() => {
    if (!me) return;
    let live = true;
    setErr("");
    api<Board>(`/api/leaderboard?${query(tab)}`).then(
      (b) => {
        if (!live) return;
        setBoards((x) => ({ ...x, [tab]: b }));
        setDistricts(b.districts);
      },
      (e) => live && setErr(e instanceof ApiError ? e.message : "Couldn't load the leaderboard."),
    );
    return () => {
      live = false;
    };
  }, [tab, uid, me]);

  const choose = (t: TabId) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === "week") url.searchParams.delete("tab");
    else url.searchParams.set("tab", t);
    window.history.replaceState(null, "", url);
  };

  const board = boards[tab];
  const districtName = tab.startsWith("district-") ? (districts.find((d) => `district-${d.id}` === tab)?.name ?? "District") : null;
  const tabs = [
    { id: "week" as TabId, label: "This week" },
    { id: "all" as TabId, label: "All time" },
    ...districts.map((d) => ({ id: `district-${d.id}` as TabId, label: d.name })),
  ];
  const scoreLabel = districtName ? "Missions" : tab === "week" ? "XP this week" : "XP";

  return (
    <div className="min-h-dvh">
      <TopBar me={me} />
      <main className="mx-auto max-w-[880px] px-6 py-10 max-sm:px-4">
        <h1 className="font-display text-display-sm font-semibold">Leaderboard</h1>
        <p className="mt-2 max-w-[60ch] text-text-secondary">
          {districtName
            ? `Missions passed in ${districtName}. Ties go to the higher total of best scores.`
            : tab === "week"
              ? "XP earned since Monday. The week resets Monday at 00:00 UTC."
              : "Total XP since each player's first shift."}
        </p>

        <div className="mt-6 rounded-lg border border-border-default bg-bg-surface">
          <Tabs tabs={tabs} value={tab} onChange={choose} label="Leaderboards" />
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} tabIndex={0} className="p-4 focus-visible:outline-offset-[-2px]">
            {err ? (
              <p role="alert" className="py-6 text-center text-status-incident">
                {err}
              </p>
            ) : !board ? (
              <LeaderboardSkeleton />
            ) : (
              <BoardView board={board} scoreLabel={scoreLabel} signedIn={!!me?.user} districtName={districtName} />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function BoardView({ board, scoreLabel, signedIn, districtName }: { board: Board; scoreLabel: string; signedIn: boolean; districtName: string | null }) {
  const mine = board.me;
  const isDistrict = !!board.district;
  const entry = (r: Row, me = false): LeaderboardEntry => ({
    id: `${r.handle ?? "me"}-${r.avatarSeed}`,
    place: r.place,
    handle: r.handle,
    avatarSeed: r.avatarSeed,
    avatarImage: r.avatarImage,
    rank: r.rank,
    level: r.level,
    score: fmt(r.score),
    detail: isDistrict ? fmt(r.points ?? 0) : undefined,
    me,
  });
  const meIn = !!mine && !mine.hidden && board.rows.some((r) => r.handle === mine.handle);
  const rows = board.rows.map((r) => entry(r, meIn && r.handle === mine!.handle));
  const pinned: LeaderboardEntry | null =
    mine && !meIn && (mine.place !== null || mine.hidden)
      ? {
          ...entry(mine, true),
          note: mine.hidden ? (
            <>
              {mine.handle ? "You're hidden from public boards. " : "Pick a handle in Settings to appear here. "}
              <Link href="/settings" className="underline underline-offset-2 hover:text-text-primary">
                Settings
              </Link>
            </>
          ) : mine.place === null ? (
            "Not on the board yet."
          ) : undefined,
        }
      : null;
  const caption = districtName ? `${districtName} leaderboard` : board.window === "week" ? "This week's leaderboard" : "All-time leaderboard";
  const podiumLabel = districtName ? "missions" : "XP";

  return (
    <div className="space-y-6">
      {mine && (
        <p className="text-small text-text-secondary" aria-live="polite">
          {mine.place === null ? (
            board.window === "week" && !isDistrict ? (
              "You haven't earned XP this week yet. Finish a mission to get on the board."
            ) : isDistrict ? (
              `Pass a mission in ${districtName} to get on this board.`
            ) : (
              "Finish a mission to get on the board."
            )
          ) : (
            <>
              Your place: <span className="font-mono font-semibold text-brand-amber">#{mine.place}</span> with{" "}
              <span className="font-mono text-text-primary">{fmt(mine.score)}</span> {isDistrict ? (mine.score === 1 ? "mission passed" : "missions passed") : board.window === "week" ? "XP this week" : "XP"}
              {mine.hidden ? " (only you can see this)" : ""}.
            </>
          )}
        </p>
      )}

      {board.rows.length === 0 ? (
        <div className="space-y-3 py-8 text-center">
          <p className="font-semibold">{board.window === "week" && !isDistrict ? "No XP earned yet this week." : "No one on this board yet."}</p>
          <p className="text-small text-text-secondary">Finish a mission and you&apos;re the first name here.</p>
          <Link href="/city" className={buttonClass("primary", "sm")}>
            Go to the city
          </Link>
          {pinned && <LeaderboardTable rows={[]} pinned={pinned} caption="Your row" scoreLabel={scoreLabel} detailLabel={isDistrict ? "Best scores" : undefined} className="mt-4 text-left" />}
        </div>
      ) : (
        <>
          <Podium rows={rows} scoreLabel={podiumLabel} label="Top three" />
          {(rows.length > 3 || pinned) && (
            <LeaderboardTable rows={rows.slice(3)} pinned={pinned} caption={rows.length > 3 ? `${caption}, from fourth place` : "Your row"} scoreLabel={scoreLabel} detailLabel={isDistrict ? "Best scores" : undefined} />
          )}
        </>
      )}

      {!signedIn && (
        <p className="text-small text-text-secondary">
          <Link href="/signin?next=/leaderboard" className="font-semibold text-text-primary underline underline-offset-4">
            Sign in
          </Link>{" "}
          to see your own place.
        </p>
      )}
    </div>
  );
}
