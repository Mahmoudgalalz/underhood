"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Box, Rows3 } from "lucide-react";
import type { TraceEvent } from "@underhood/sim";
import { prefersReducedMotion } from "@/lib/client/me";
import { Cube } from "../ui/Cube";
import { useToast } from "../ui/Toast";
import { LanesBoard } from "./Lanes";
import { Ctl, Narration, PlaybackBar, usePlayback } from "./playback";

const Factory3D = dynamic(() => import("./Factory3D"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center">
      <Cube size={48} pulse label="Loading the factory" />
    </div>
  ),
});

type Mode = "3d" | "2d";
const KEY = "underhood.viewport";

function hasWebGL2() {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

/**
 * The left 55%: the runtime simulation, played back from the real sandbox trace. 3D factory by
 * default; the 2D lanes when WebGL2 is missing, under reduced motion, when the frame rate stays
 * under 30 for 5 s, or when the player picks it.
 */
export function Viewport({ events, title, running }: { events: TraceEvent[]; title: string; running: boolean }) {
  const pb = usePlayback(events);
  const toast = useToast();
  const [mode, setMode] = useState<Mode | null>(null);
  const [can3d, setCan3d] = useState(false);
  useEffect(() => {
    const gl = hasWebGL2();
    setCan3d(gl);
    const saved = localStorage.getItem(KEY) as Mode | null;
    setMode(!gl ? "2d" : (saved ?? (prefersReducedMotion() ? "2d" : "3d")));
  }, []);
  const choose = (m: Mode) => {
    localStorage.setItem(KEY, m);
    setMode(m);
  };
  const slow = () => {
    setMode("2d");
    toast("The 3D view was running slowly, so we switched to the 2D view. You can switch back anytime.", "info");
  };

  return (
    <div className="relative flex h-full flex-col bg-bg-base" aria-label={`${title}: runtime simulation`}>
      <PlaybackBar
        pb={pb}
        title={mode === "3d" ? "the loop · factory floor" : "the loop · lanes"}
        extra={
          can3d ? (
            <Ctl label={mode === "3d" ? "Switch to the 2D view" : "Switch to the 3D view"} onClick={() => choose(mode === "3d" ? "2d" : "3d")}>
              {mode === "3d" ? <Rows3 size={16} /> : <Box size={16} />}
            </Ctl>
          ) : null
        }
      />
      <div className="relative min-h-0 flex-1">
        {mode === "3d" ? <Factory3D frames={pb.frames} i={pb.i} labels={pb.labels} onSlow={slow} /> : mode === "2d" ? <LanesBoard frame={pb.frame} labels={pb.labels} /> : null}
        {running && (
          <div className="absolute inset-0 flex items-center justify-center bg-bg-base/60">
            <Cube size={48} pulse label="Running in the sandbox" />
          </div>
        )}
      </div>
      <Narration pb={pb} />
    </div>
  );
}
