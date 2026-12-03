import "server-only";

/**
 * STUB: the badges module (rules from content, user_badges writes) is built on another branch and
 * replaces this file at merge. Callers already await it after server-scored events.
 */
export async function checkBadges(_userId: string): Promise<string[]> {
  return [];
}
