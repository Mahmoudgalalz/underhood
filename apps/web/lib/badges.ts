import "server-only";

/**
 * STUB: replaced at merge by the badges work (rules from content, awarded in a D1 batch).
 * Callers await it after storing whatever might earn a badge; it returns the ids earned now.
 */
export async function checkBadges(_userId: string): Promise<string[]> {
  return [];
}
