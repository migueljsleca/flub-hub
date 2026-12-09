import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/*
 * The private-files gate (server only: imported by the /api/gate route and
 * src/proxy.ts, never by client code).
 *
 * One shared password, set as FLUX_HUB_PASSWORD, unlocks the presentation,
 * both videos and the Flora file. Unlocking sets an httpOnly cookie holding an
 * HMAC of a fixed message, keyed by FLUX_HUB_SECRET (or the password itself
 * when no secret is set), so changing the password locks every browser again.
 * With no password configured nothing can be unlocked.
 */

export const GATE_COOKIE = "flux_gate";
export const GATE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

/** The private links, handed to the browser only once it is unlocked. */
export const PRIVATE_LINKS = {
  internalVideo: "https://www.loom.com/share/03da3982c7f54a65b0ebf83c538c0f5a",
  externalVideo: "https://www.loom.com/share/28a7c5c81eb54e6d91281bd47f84a2c8",
  floraFile: "https://app.flora.ai/join-project/46bf0eff-2591-4b2f-b48f-0f72754c67ef",
};
export type PrivateLinks = typeof PRIVATE_LINKS;

const password = () => process.env.FLUX_HUB_PASSWORD ?? "";

function token(): string | null {
  const pw = password();
  if (!pw) return null;
  return createHmac("sha256", process.env.FLUX_HUB_SECRET || pw).update("flux-hub:unlocked:v1").digest("hex");
}

/** Constant-time string compare (hashing first so lengths always match). */
function same(a: string, b: string) {
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}

export function checkPassword(input: unknown): boolean {
  const pw = password();
  return typeof input === "string" && pw.length > 0 && same(input, pw);
}

/** The cookie value to set after a correct password. */
export function unlockToken(): string {
  const t = token();
  if (!t) throw new Error("FLUX_HUB_PASSWORD is not set");
  return t;
}

/** Whether a request's gate cookie is valid. */
export function isUnlocked(cookieValue: string | undefined): boolean {
  const t = token();
  return Boolean(t && cookieValue && same(cookieValue, t));
}
