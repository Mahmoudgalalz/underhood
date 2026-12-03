/** Unambiguous alphabet for credential ids: no 0/O or 1/I. 32 symbols, so a byte maps without bias. */
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * Public credential id for a district certificate, e.g. UH-LOOP-2026-7F3K. Four random symbols
 * (32^4, about a million per district and year); the caller retries on the rare primary-key clash.
 */
export function certificateId(districtId: string, year: number): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const tail = [...bytes].map((b) => ALPHABET[b & 31]).join("");
  return `UH-${districtId.toUpperCase()}-${year}-${tail}`;
}
