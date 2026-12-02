import { NextResponse } from "next/server";
import { cf } from "./env";

export const json = <T>(data: T, init?: ResponseInit) => NextResponse.json(data, init);
export const error = (status: number, code: string, message?: string) =>
  NextResponse.json({ error: { code, message: message ?? code } }, { status });

/** Per-key rate limit using the free Workers Rate Limiting binding (no D1/KV writes). */
export async function rateLimited(key: string): Promise<boolean> {
  const { success } = await cf().RATE_LIMITER.limit({ key });
  return !success;
}
