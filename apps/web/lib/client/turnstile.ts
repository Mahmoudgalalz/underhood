"use client";
/** Invisible Turnstile: loads the script once and returns a fresh token per submit. */
declare global {
  interface Window {
    turnstile?: {
      render(el: HTMLElement, o: Record<string, unknown>): string;
      execute(id: string): void;
      reset(id: string): void;
      remove(id: string): void;
    };
  }
}
let loading: Promise<void> | null = null;
function load() {
  if (window.turnstile) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("turnstile failed to load"));
    document.head.appendChild(s);
  });
  return loading;
}

export async function getTurnstileToken(): Promise<string | undefined> {
  const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!sitekey) return undefined;
  try {
    await load();
  } catch {
    return undefined;
  }
  const el = document.createElement("div");
  el.style.display = "none";
  document.body.appendChild(el);
  try {
    return await new Promise<string | undefined>((resolve) => {
      const id = window.turnstile!.render(el, {
        sitekey,
        size: "invisible",
        execution: "execute",
        callback: (t: string) => resolve(t),
        "error-callback": () => resolve(undefined),
      });
      window.turnstile!.execute(id);
      setTimeout(() => resolve(undefined), 8000);
    });
  } finally {
    el.remove();
  }
}
