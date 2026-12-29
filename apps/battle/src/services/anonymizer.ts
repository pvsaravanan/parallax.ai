import { createHmac } from "node:crypto";

function key(): string {
  const k = process.env.ENCRYPTION_KEY;
  if (!k) throw new Error("ENCRYPTION_KEY is not set");
  return k;
}

/**
 * Stable, non-reversible voter pseudonym for the public dataset: researchers can group votes
 * by voter without learning who voted. Rotating ENCRYPTION_KEY unlinks future exports from past ones.
 */
export function pseudonymize(userId: string): string {
  return createHmac("sha256", key()).update(`voter:${userId}`).digest("base64url").slice(0, 16);
}

