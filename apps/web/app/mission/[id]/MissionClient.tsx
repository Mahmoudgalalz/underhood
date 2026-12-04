"use client";
import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { RemoteDriver } from "@/lib/client/driver";
import { fetchMe, useMe } from "@/lib/client/me";
import { MissionScreen } from "@/components/mission/MissionScreen";
import { SignInCard } from "@/components/auth/SignInCard";
import { Cube } from "@/components/ui/Cube";

export function MissionClient({ id, district, nextHref, exitHref }: { id: string; district: string; nextHref: string; exitHref?: string }) {
  const { me } = useMe();
  const router = useRouter();
  const driver = useMemo(() => new RemoteDriver(id), [id]);
  useEffect(() => {
    if (me?.user && !me.user.handle) router.replace("/welcome");
  }, [me, router]);
  if (!me)
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Cube size={48} pulse label="Loading" />
      </div>
    );
  if (!me.user)
    return (
      <main className="flex min-h-dvh items-center justify-center p-6">
        <SignInCard title="Sign in to start this shift" body="Missions after the first one save to your account." callbackURL={`/mission/${id}`} />
      </main>
    );
  // Refresh XP and progress for the city once the shift is over.
  return <MissionScreen driver={driver} district={district} nextHref={nextHref} exitHref={exitHref} afterResult={() => (void fetchMe(true), null)} />;
}
