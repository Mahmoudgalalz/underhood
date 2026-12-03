/**
 * Echo's stated confidence in its patch. It sounds sure every time, whether or not the patch is
 * right; the result screen shows how that turned out. Instrument style: a thin bar and a number.
 */
export function TrustMeter({ confidence }: { confidence: number }) {
  return (
    <div className="flex items-center gap-2" role="meter" aria-valuenow={confidence} aria-valuemin={0} aria-valuemax={100} aria-label={`Echo says it is ${confidence}% sure`}>
      <span className="font-mono text-[11px] tracking-[0.08em] text-text-secondary uppercase">echo is sure</span>
      <span className="h-1.5 w-20 rounded-[3px] bg-border-default">
        <span className="block h-full rounded-[3px] bg-echo-violet" style={{ width: `${confidence}%` }} />
      </span>
      <span className="font-mono text-small text-echo-violet tabular-nums">{confidence}%</span>
    </div>
  );
}
