import "server-only";
import { eq } from "drizzle-orm";
import { schema } from "@underhood/db";
import { districts } from "./content";
import { db } from "./env";

/** Crockford base32: no I, L, O or U, so ids survive being read aloud or typed from a screenshot. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const CERT_ID = /^UH-[A-Z0-9]{2,12}-\d{4}-[0-9A-HJKMNP-TV-Z]{4}$/;

/**
 * Public credential id, e.g. UH-LOOP-2026-7F3K. 4 random characters (32^4 ≈ 1M per district and
 * year): the issuer should insert with the primary key and retry once on a conflict.
 */
export function certificateId(districtId: string, year: number = new Date().getUTCFullYear()): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const tail = [...bytes].map((b) => ALPHABET[b & 31]).join("");
  return `UH-${districtId.toUpperCase().replace(/[^A-Z0-9]/g, "")}-${year}-${tail}`;
}

/** Normalizes what someone typed or pasted (lowercase, O for 0, I/L for 1). */
export function normalizeCertificateId(raw: string): string {
  const up = decodeURIComponent(raw).trim().toUpperCase();
  const parts = up.split("-");
  if (parts.length !== 4) return up;
  parts[3] = parts[3]!.replace(/O/g, "0").replace(/[IL]/g, "1");
  return parts.join("-");
}

export interface CertificateView {
  id: string;
  handle: string | null;
  districtId: string;
  districtName: string;
  districtSubject: string;
  score: number;
  scoreBand: "pass" | "merit" | "distinction";
  issuedAt: string;
  revokedAt: string | null;
  revokedReason: string | null;
}

/** One D1 read per cache miss, cached at the edge for 5 minutes like profiles. */
export async function getCertificate(rawId: string): Promise<CertificateView | null> {
  const id = normalizeCertificateId(rawId);
  if (!CERT_ID.test(id)) return null;
  const key = new Request(`https://cert.cache/verify/${id}`);
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return (await hit.json()) as CertificateView | null;
  const rows = await db()
    .select({ c: schema.certificates, handle: schema.user.handle })
    .from(schema.certificates)
    .innerJoin(schema.user, eq(schema.user.id, schema.certificates.userId))
    .where(eq(schema.certificates.id, id))
    .limit(1);
  const r = rows[0];
  const d = r ? districts.find((x) => x.id === r.c.districtId) : undefined;
  const view: CertificateView | null = r
    ? {
        id: r.c.id,
        handle: r.handle,
        districtId: r.c.districtId,
        districtName: d?.name ?? r.c.districtId,
        districtSubject: d?.subject ?? "",
        score: r.c.score,
        scoreBand: r.c.scoreBand,
        issuedAt: new Date(r.c.issuedAt).toISOString(),
        revokedAt: r.c.revokedAt ? new Date(r.c.revokedAt).toISOString() : null,
        revokedReason: r.c.revokedReason,
      }
    : null;
  await cache?.put(key, new Response(JSON.stringify(view), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } })).catch(() => {});
  return view;
}

/** Call after issuing or revoking, so /verify shows it right away. */
export async function purgeCertificate(id: string) {
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  await cache?.delete(new Request(`https://cert.cache/verify/${id}`)).catch(() => {});
}

/** "Underhood Certified: The Loop", the name LinkedIn and the page show. */
export const certificateName = (districtName: string) => `Underhood Certified: ${districtName}`;
