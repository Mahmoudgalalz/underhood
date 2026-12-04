"use client";
import { useState } from "react";
import { api, ApiError } from "@/lib/client/api";
import { Button } from "@/components/ui/Button";

export function UndoUnsubscribe({ u, t }: { u: string; t: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  if (state === "done") return <p role="status">Challenge emails are back on.</p>;
  return (
    <div className="space-y-2">
      <Button
        variant="secondary"
        disabled={state === "busy"}
        onClick={async () => {
          setState("busy");
          try {
            await api(`/api/unsubscribe?u=${encodeURIComponent(u)}&t=${encodeURIComponent(t)}&on=1`, { method: "POST" });
            setState("done");
          } catch (e) {
            setMsg(e instanceof ApiError ? e.message : "That didn't work. Try again.");
            setState("error");
          }
        }}
      >
        Undo: keep sending them
      </Button>
      {state === "error" && (
        <p role="alert" className="text-small text-status-incident">
          {msg}
        </p>
      )}
    </div>
  );
}
