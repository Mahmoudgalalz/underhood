/** Small line diff (LCS) for Echo's patches. Files are under 80 lines, so O(n*m) is fine. */
export type DiffLine = { kind: "same" | "add" | "del"; text: string; oldNo?: number; newNo?: number };

export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.replace(/\n$/, "").split("\n");
  const b = after.replace(/\n$/, "").split("\n");
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const out: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) out.push({ kind: "same", text: a[i]!, oldNo: ++i, newNo: ++j });
    else if (j < b.length && (i >= a.length || dp[i]![j + 1]! > dp[i + 1]![j]!)) out.push({ kind: "add", text: b[j]!, newNo: ++j });
    else out.push({ kind: "del", text: a[i]!, oldNo: ++i });
  }
  return out;
}
