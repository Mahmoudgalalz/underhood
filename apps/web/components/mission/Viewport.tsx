"use client";
import type { TraceEvent } from "@underhood/sim";
import { Cube } from "../ui/Cube";
import { Lanes } from "./Lanes";

/** The left 55%: the runtime simulation. Plays back the real sandbox trace. */
export function Viewport({ events, title, running }: { events: TraceEvent[]; title: string; running: boolean }) {
  return (
    <div className="relative h-full">
      <Lanes events={events} title={title} />
      {running && (
        <div className="absolute inset-0 flex items-center justify-center bg-bg-base/60">
          <Cube size={48} pulse label="Running in the sandbox" />
        </div>
      )}
    </div>
  );
}
