"use client";
import { useMe } from "@/lib/client/me";
import { TopBar } from "@/components/shell/TopBar";
import { cx } from "@/components/ui/cx";

/** The signed-in chrome (top bar) around a server-rendered page. */
export function AppShell({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  const { me } = useMe();
  return (
    <div className="min-h-dvh">
      <TopBar me={me} />
      <main className={cx("mx-auto px-6 py-10 max-sm:px-4", wide ? "max-w-[1280px]" : "max-w-[1100px]")}>{children}</main>
    </div>
  );
}
