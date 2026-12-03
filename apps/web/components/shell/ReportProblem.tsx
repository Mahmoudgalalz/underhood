"use client";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { MessageSquareWarning } from "lucide-react";
import { api, ApiError } from "@/lib/client/api";
import { reportSent } from "@/lib/client/analytics";
import { fetchMe } from "@/lib/client/me";
import { currentAttemptId } from "@/lib/client/report";
import { getTurnstileToken } from "@/lib/client/turnstile";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { cx } from "../ui/cx";

/** Pages where a floating button would only get in the way (the landing page has Contact in its footer). */
const HIDDEN = new Set(["/"]);
/** Dense game screens get the icon-only button. */
const compact = (path: string) => path.startsWith("/mission/") || path.startsWith("/play/");

async function attemptFor(path: string): Promise<string | undefined> {
  const direct = currentAttemptId();
  if (direct) return direct;
  const m = path.match(/^\/mission\/([^/]+)/);
  if (!m) return undefined;
  const me = await fetchMe();
  return me.progress?.[m[1]!]?.inProgressId;
}

/**
 * "Report a problem": a small fixed button on every screen but the landing page: bottom-right
 * (toasts stack above it, the consent bar below it), or a slim right-edge tab on game screens,
 * so it never sits on the Next dev indicator or the staging badge bottom-left. Sends the text,
 * the current path and, on a mission, the attempt id. Guests are checked with Turnstile only if
 * the server asks (signed-in players never load it).
 */
export function ReportProblem() {
  const path = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  if (HIDDEN.has(path)) return null;
  const small = compact(path);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const attemptId = await attemptFor(path).catch(() => undefined);
    const payload = { text, page: path, attemptId };
    try {
      let signedIn = true;
      try {
        await api("/api/reports", { json: payload });
      } catch (x) {
        if (!(x instanceof ApiError && x.code === "turnstile")) throw x;
        signedIn = false;
        await api("/api/reports", { json: { ...payload, turnstileToken: await getTurnstileToken() } });
      }
      reportSent({ page: path, has_attempt: !!attemptId, signed_in: signedIn });
      setState("done");
      setText("");
    } catch (x) {
      setState("error");
      setMsg(x instanceof ApiError ? x.message : "Couldn't send that. Try again.");
    }
  }
  const close = () => {
    setOpen(false);
    if (state !== "sending") setState("idle");
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Report a problem"
        title="Report a problem"
        className={cx(
          "fixed z-[var(--uh-z-toast)] flex items-center border border-border-default bg-bg-raised/90 text-small text-text-secondary backdrop-blur hover:border-border-strong hover:text-text-primary",
          // Game screens: a slim tab on the right edge, clear of the HUD, the console bar and the dev tools.
          small
            ? "right-0 bottom-[calc(var(--uh-dock)+96px)] h-9 w-7 justify-center rounded-l-md border-r-0"
            : "group right-4 bottom-[calc(var(--uh-dock)+16px)] h-8 rounded-md px-2 transition-colors duration-[var(--uh-duration-fast)]",
        )}
      >
        <MessageSquareWarning size={16} aria-hidden />
        {/* The label slides out on hover or focus, so at rest the button stays a small square in the margin. */}
        {!small && (
          <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-[max-width,opacity,margin] duration-[var(--uh-duration-panel)] ease-[var(--ease-ui)] group-hover:ml-1.5 group-hover:max-w-[140px] group-hover:opacity-100 group-focus-visible:ml-1.5 group-focus-visible:max-w-[140px] group-focus-visible:opacity-100">
            Report a problem
          </span>
        )}
      </button>
      <Modal open={open} onClose={close} label="Report a problem">
        <form onSubmit={send} className="w-[min(480px,calc(100vw-32px))] space-y-4 rounded-lg border border-border-default bg-bg-raised p-6">
          <h2 className="font-display text-heading font-semibold">Report a problem</h2>
          {state === "done" ? (
            <>
              <p role="status" className="text-status-success">
                <span aria-hidden>✓ </span>Got it. Thanks for writing it down.
              </p>
              <div className="flex justify-end">
                <Button variant="secondary" onClick={close}>
                  Close
                </Button>
              </div>
            </>
          ) : (
            <>
              <label className="block">
                <span className="mb-1 block text-small text-text-secondary">What happened, and what did you expect? We attach the page{compact(path) ? " and your current attempt" : ""}.</span>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value.slice(0, 2000))}
                  autoFocus
                  required
                  minLength={3}
                  rows={5}
                  className="w-full rounded-md border border-border-strong bg-bg-base p-3 text-body focus:border-brand-amber focus:outline-none"
                />
              </label>
              <p className="font-mono text-small text-text-subtle">page: {path}</p>
              {state === "error" && (
                <p role="alert" className="text-small text-status-incident">
                  {msg}
                </p>
              )}
              <div className="flex justify-end gap-3">
                <Button variant="ghost" onClick={close}>
                  Cancel
                </Button>
                <Button type="submit" disabled={state === "sending" || text.trim().length < 3}>
                  {state === "sending" ? "Sending…" : "Send report"}
                </Button>
              </div>
            </>
          )}
        </form>
      </Modal>
    </>
  );
}
