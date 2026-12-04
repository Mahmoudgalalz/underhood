"use client";
import { useId, useState } from "react";
import { missions } from "@underhood/content";
import { CHALLENGE_KINDS, KIND_LABEL, parseConfig, SLUG_RE, type ChallengeKind } from "@/lib/challenges";
import { api, ApiError } from "@/lib/client/api";
import { Button } from "@/components/ui/Button";

export type EditorValue = {
  slug: string;
  title: string;
  summary: string;
  body: string;
  kind: ChallengeKind;
  config: Record<string, unknown>;
  startsAt: number;
  endsAt: number;
};

/** UTC wall time for <input type="datetime-local">, and back. The form says "UTC" next to each. */
const toInput = (ms: number) => new Date(ms).toISOString().slice(0, 16);
const fromInput = (v: string) => Date.parse(`${v}:00Z`);
const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

const input = "h-10 w-full rounded-md border border-border-strong bg-bg-base px-3";
const labelCls = "mb-1 block text-small font-semibold";
const hintCls = "mt-1 block text-[12px] text-text-subtle";

/**
 * Create or edit a challenge. Validates with the same zod schemas as the server
 * (lib/challenges.ts) before sending, and shows the server's message if it still disagrees.
 */
export function ChallengeEditor({ id, initial, locked, onSaved }: { id?: string; initial: EditorValue; locked?: boolean; onSaved: (id: string) => void }) {
  const f = useId();
  const [v, setV] = useState<EditorValue>(initial);
  const [slugTouched, setSlugTouched] = useState(!!id);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = <K extends keyof EditorValue>(k: K, val: EditorValue[K]) => setV((p) => ({ ...p, [k]: val }));
  const setCfg = (k: string, val: unknown) => setV((p) => ({ ...p, config: { ...p.config, [k]: val } }));
  const num = (k: string, fallback: number) => (typeof v.config[k] === "number" ? (v.config[k] as number) : fallback);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (!SLUG_RE.test(v.slug)) return setErr("Slug: 3 to 60 lowercase letters, digits and dashes.");
    const cfg = parseConfig(v.kind, v.config);
    if (!cfg.ok) return setErr(cfg.error);
    if (!(v.endsAt > v.startsAt)) return setErr("The end must be after the start.");
    setBusy(true);
    try {
      const body = { ...v, config: cfg.value.config };
      if (id) {
        await api(`/api/admin/challenges/${id}`, { method: "PATCH", json: body });
        onSaved(id);
      } else {
        const r = await api<{ id: string }>("/api/admin/challenges", { json: body });
        onSaved(r.id);
      }
    } catch (x) {
      setErr(x instanceof ApiError ? x.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-5" noValidate>
      <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
        <label htmlFor={`${f}-title`} className="block">
          <span className={labelCls}>Title</span>
          <input
            id={`${f}-title`}
            required
            maxLength={80}
            value={v.title}
            onChange={(e) => {
              set("title", e.target.value);
              if (!slugTouched) set("slug", slugify(e.target.value));
            }}
            className={input}
          />
        </label>
        <label htmlFor={`${f}-slug`} className="block">
          <span className={labelCls}>Slug</span>
          <input
            id={`${f}-slug`}
            required
            value={v.slug}
            onChange={(e) => {
              setSlugTouched(true);
              set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
            }}
            className={`${input} font-mono`}
            aria-describedby={`${f}-slug-hint`}
          />
          <span id={`${f}-slug-hint`} className={hintCls}>
            The page is /challenges/{v.slug || "…"}
          </span>
        </label>
      </div>
      <label htmlFor={`${f}-summary`} className="block">
        <span className={labelCls}>Summary</span>
        <input id={`${f}-summary`} required maxLength={160} value={v.summary} onChange={(e) => set("summary", e.target.value)} className={input} aria-describedby={`${f}-summary-hint`} />
        <span id={`${f}-summary-hint`} className={hintCls}>
          One line. Shown on cards and in the announcement email.
        </span>
      </label>
      <label htmlFor={`${f}-body`} className="block">
        <span className={labelCls}>Brief</span>
        <textarea id={`${f}-body`} rows={6} maxLength={4000} value={v.body} onChange={(e) => set("body", e.target.value)} className="w-full rounded-md border border-border-strong bg-bg-base px-3 py-2" aria-describedby={`${f}-body-hint`} />
        <span id={`${f}-body-hint`} className={hintCls}>
          Plain text. Blank lines make paragraphs; lines starting with &quot;- &quot; make a list.
        </span>
      </label>

      <fieldset className="space-y-4 rounded-lg border border-border-default p-4" disabled={locked}>
        <legend className="px-1 text-small font-semibold">Format{locked ? " (locked: the challenge has started)" : ""}</legend>
        <label htmlFor={`${f}-kind`} className="block max-w-xs">
          <span className={labelCls}>Kind</span>
          <select
            id={`${f}-kind`}
            value={v.kind}
            onChange={(e) => {
              const kind = e.target.value as ChallengeKind;
              const first = missions[1]?.id ?? missions[0]!.id;
              set("kind", kind);
              set(
                "config",
                kind === "review" ? { seed: Math.random().toString(36).slice(2, 10), count: 8, cleanCount: 2, timeLimitSec: 300, maxAttempts: 2 } : kind === "mission" ? { missionId: first } : { missionId: first, parMinutes: 15 },
              );
            }}
            className={input}
          >
            {CHALLENGE_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        {v.kind === "review" ? (
          <div className="grid grid-cols-5 gap-3 max-lg:grid-cols-2">
            <label htmlFor={`${f}-seed`} className="block">
              <span className={labelCls}>Seed</span>
              <input id={`${f}-seed`} value={String(v.config.seed ?? "")} onChange={(e) => setCfg("seed", e.target.value)} className={`${input} font-mono`} />
            </label>
            <NumField id={`${f}-count`} label="Snippets" value={num("count", 8)} min={3} max={12} onChange={(n) => setCfg("count", n)} />
            <NumField id={`${f}-clean`} label="Clean ones" value={num("cleanCount", 2)} min={0} max={6} onChange={(n) => setCfg("cleanCount", n)} />
            <NumField id={`${f}-time`} label="Minutes" value={Math.round(num("timeLimitSec", 300) / 60)} min={1} max={30} onChange={(n) => setCfg("timeLimitSec", n * 60)} />
            <NumField id={`${f}-att`} label="Runs each" value={num("maxAttempts", 2)} min={1} max={5} onChange={(n) => setCfg("maxAttempts", n)} />
          </div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)_160px] gap-3 max-md:grid-cols-1">
            <label htmlFor={`${f}-mission`} className="block">
              <span className={labelCls}>Mission</span>
              <select id={`${f}-mission`} value={String(v.config.missionId ?? "")} onChange={(e) => setCfg("missionId", e.target.value)} className={input}>
                {missions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.order}. {m.title} ({m.district})
                  </option>
                ))}
              </select>
            </label>
            {v.kind === "speedrun" && <NumField id={`${f}-par`} label="Par (minutes)" value={num("parMinutes", 15)} min={1} max={120} onChange={(n) => setCfg("parMinutes", n)} />}
          </div>
        )}
        <p className="text-[12px] text-text-subtle">
          {v.kind === "review"
            ? "Everyone gets the same snippets from the Daily Diff pool. Clean approve: 2 points. Flawed: 1 for the line, 1 for the flaw. Time breaks ties."
            : v.kind === "mission"
              ? "The best total of runs started and finished inside the window. Time breaks ties."
              : "Passed runs only: the total plus a speed bonus (100 instant, 50 at par, 0 at twice par)."}
        </p>
      </fieldset>

      <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
        <label htmlFor={`${f}-start`} className="block">
          <span className={labelCls}>Opens (UTC)</span>
          <input id={`${f}-start`} type="datetime-local" value={toInput(v.startsAt)} onChange={(e) => e.target.value && set("startsAt", fromInput(e.target.value))} className={input} />
        </label>
        <label htmlFor={`${f}-end`} className="block">
          <span className={labelCls}>Closes (UTC)</span>
          <input id={`${f}-end`} type="datetime-local" value={toInput(v.endsAt)} onChange={(e) => e.target.value && set("endsAt", fromInput(e.target.value))} className={input} />
        </label>
      </div>

      {err && (
        <p role="alert" className="text-small text-status-incident">
          {err}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {id ? "Save changes" : "Save draft"}
      </Button>
    </form>
  );
}

function NumField({ id, label, value, min, max, onChange }: { id: string; label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <label htmlFor={id} className="block">
      <span className={labelCls}>{label}</span>
      <input id={id} type="number" inputMode="numeric" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className={`${input} font-mono`} />
    </label>
  );
}
