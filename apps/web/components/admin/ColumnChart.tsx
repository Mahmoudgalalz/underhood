import { cx } from "@/components/ui/cx";

/** Clean axis maximum: 1, 2, 5 x 10^n at or above the data max. */
export function niceMax(v: number) {
  if (v <= 1) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/**
 * Single-series column chart in plain HTML (no client JS). One series, so no legend: the title
 * says what's plotted. Columns are capped at 24 px with 4 px rounded tops on a shared baseline
 * and a 2 px gap; the series color is data-cyan-dark (checked with the dataviz validator against
 * the dark surface). Each column is focusable and shows its date and value on hover and focus;
 * the same numbers are in a table under "Show the numbers".
 */
export function ColumnChart({ title, data, unit }: { title: string; data: { label: string; value: number }[]; unit: string }) {
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const total = data.reduce((s, d) => s + d.value, 0);
  const last = data[data.length - 1];
  return (
    <figure className="rounded-lg border border-border-default bg-bg-surface p-4">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold">{title}</span>
        <span className="text-small text-text-secondary">
          {total.toLocaleString("en")} total · today {last?.value ?? 0}
        </span>
      </figcaption>
      <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
        {/* y axis: 0, half, max */}
        <div className="relative h-40 w-8 text-right font-mono text-[11px] text-text-subtle" aria-hidden>
          <span className="absolute top-0 right-0 -translate-y-1/2">{max}</span>
          <span className="absolute top-1/2 right-0 -translate-y-1/2">{max / 2}</span>
          <span className="absolute bottom-0 right-0 translate-y-1/2">0</span>
        </div>
        <div className="relative h-40">
          <div className="absolute inset-x-0 top-0 border-t border-border-default" aria-hidden />
          <div className="absolute inset-x-0 top-1/2 border-t border-border-default" aria-hidden />
          <ol className="absolute inset-0 flex items-end gap-[2px] border-b border-border-strong" aria-label={`${title}, one column per day`}>
            {data.map((d, i) => (
              <li key={i} className="group relative flex h-full min-w-0 flex-1 items-end justify-center outline-none" tabIndex={0} aria-label={`${d.label}: ${d.value} ${unit}`}>
                <span
                  className={cx("block w-full max-w-6 rounded-t-[4px] bg-data-cyan-dark group-hover:bg-data-cyan group-focus-visible:bg-data-cyan", d.value === 0 && "opacity-0")}
                  style={{ height: `${(d.value / max) * 100}%` }}
                />
                <span
                  role="tooltip"
                  className={cx(
                    "pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-md border border-border-strong bg-bg-raised px-2 py-1 text-[12px] whitespace-nowrap shadow-lg group-hover:block group-focus-visible:block",
                    i < data.length / 2 ? "left-0" : "right-0",
                  )}
                >
                  <span className="font-mono font-semibold text-text-primary">{d.value}</span> <span className="text-text-secondary">{unit}</span>
                  <span className="block text-text-subtle">{d.label}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div />
        <div className="mt-1 flex justify-between font-mono text-[11px] text-text-subtle" aria-hidden>
          <span>{data[0]?.label}</span>
          <span>{data[Math.floor(data.length / 2)]?.label}</span>
          <span>{last?.label}</span>
        </div>
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-small text-text-subtle">Show the numbers</summary>
        <table className="mt-2 w-full text-small">
          <thead className="text-left text-text-subtle">
            <tr>
              <th scope="col" className="font-medium">
                Day (UTC)
              </th>
              <th scope="col" className="text-right font-medium">
                {unit}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((d, i) => (
              <tr key={i} className="border-t border-border-default">
                <td className="py-1">{d.label}</td>
                <td className="py-1 text-right font-mono tabular-nums">{d.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** A stat tile: label, value, an optional note. */
export function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="rounded-lg border border-border-default bg-bg-surface p-4">
      <p className="text-small text-text-secondary">{label}</p>
      <p className="mt-1 font-display text-heading font-semibold tabular-nums">{typeof value === "number" ? value.toLocaleString("en") : value}</p>
      {note && <p className="mt-0.5 text-[12px] text-text-subtle">{note}</p>}
    </div>
  );
}

/** A thin share-of-whole track for table cells; the number sits next to it in text. */
export function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  return (
    <span className="inline-block h-1.5 w-20 rounded-[3px] bg-border-default align-middle" role="img" aria-label={label}>
      <span className="block h-full rounded-[3px] bg-data-cyan-dark" style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} />
    </span>
  );
}
