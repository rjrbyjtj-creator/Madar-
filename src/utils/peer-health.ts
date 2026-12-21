import { createHmac, timingSafeEqual } from "node:crypto";

const CONTEXT = "madar-peer-health-v1";
const MAX_CLOCK_SKEW_MS = 30_000;

export const PEER_HEALTH_TIMESTAMP_HEADER = "x-madar-peer-timestamp";
export const PEER_HEALTH_SIGNATURE_HEADER = "x-madar-peer-signature";

export function createPeerHealthHeaders(secret: string, now = Date.now()): Record<string, string> {
  const timestamp = String(now);
  const signature = createHmac("sha256", secret)
    .update(`${CONTEXT}:${timestamp}`)
    .digest("hex");

  return {
    [PEER_HEALTH_TIMESTAMP_HEADER]: timestamp,
    [PEER_HEALTH_SIGNATURE_HEADER]: signature,
  };
}

export function verifyPeerHealthRequest(
  secret: string,
  timestamp: string | undefined,
  signature: string | undefined,
  now = Date.now(),
): boolean {
  if (!timestamp || !/^\\d{13}$/.test(timestamp)) return false;
  if (!signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;

  const parsedTimestamp = Number(timestamp);
  if (!Number.isSafeInteger(parsedTimestamp) || Math.abs(now - parsedTimestamp) > MAX_CLOCK_SKEW_MS) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(`${CONTEXT}:${timestamp}`)
    .digest();
  const supplied = Buffer.from(signature, "hex");

  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
