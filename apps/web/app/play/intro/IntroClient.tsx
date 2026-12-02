"use client";
import { useMemo, useState } from "react";
import { LocalDriver } from "@/lib/client/driver";
import { MissionScreen } from "@/components/mission/MissionScreen";
import { SignInCard } from "@/components/auth/SignInCard";

/** Mission 0 for guests: runs fully in the browser, then asks to save the shift. */
export function IntroClient() {
  const driver = useMemo(() => new LocalDriver(), []);
  const [later, setLater] = useState(false);
  return (
    <MissionScreen
      driver={driver}
      exitHref="/"
      nextHref={null}
      afterResult={() =>
        later ? (
          <p className="text-small text-text-secondary">Your shift is saved in this browser. Sign in any time to keep it.</p>
        ) : (
          <SignInCard
            title="Save your shift"
            body="Your score, XP and this mission come with you. One link by email, or GitHub."
            callbackURL="/city"
            onLater={() => setLater(true)}
          />
        )
      }
    />
  );
}
