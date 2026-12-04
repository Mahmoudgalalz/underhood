/** Flaw categories as players see them. Ids come from packages/content/src/schema.ts (flawCategory). */
export const CATEGORY_LABEL: Record<string, string> = {
  "race-condition": "Race condition",
  "missing-await": "Missing await",
  "unhandled-rejection": "Unhandled rejection",
  "off-by-one": "Off-by-one",
  "wrong-api": "Wrong API",
  "shared-mutation": "Shared mutation",
  "shallow-copy": "Shallow copy",
  "memory-leak": "Memory leak",
  "needless-copy": "Needless copy",
  "status-handling": "Status handling",
  "unsafe-retry": "Unsafe retry",
  "missing-timeout": "Missing timeout",
  "stale-cache": "Stale cache",
  other: "Other",
};
export const categoryLabel = (id: string) => CATEGORY_LABEL[id] ?? id;
