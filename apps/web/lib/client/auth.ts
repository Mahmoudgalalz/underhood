"use client";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();

export async function signOut(everywhere = false) {
  if (everywhere) await authClient.revokeSessions().catch(() => {});
  await authClient.signOut().catch(() => {});
  window.location.href = "/";
}
