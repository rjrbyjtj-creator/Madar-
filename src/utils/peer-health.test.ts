import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createPeerHealthHeaders,
  PEER_HEALTH_SIGNATURE_HEADER,
  PEER_HEALTH_TIMESTAMP_HEADER,
  verifyPeerHealthRequest,
} from "./peer-health.js";

const secret = "test-peer-health-secret-that-is-long-enough";
const now = 1_800_000_000_000;

test("accepts a valid signed peer-health request", () => {
  const headers = createPeerHealthHeaders(secret, now);
  assert.equal(
    verifyPeerHealthRequest(
      secret,
      headers[PEER_HEALTH_TIMESTAMP_HEADER],
      headers[PEER_HEALTH_SIGNATURE_HEADER],
      now,
    ),
    true,
  );
});

test("rejects a signature created with a different secret", () => {
  const headers = createPeerHealthHeaders(secret, now);
  assert.equal(
    verifyPeerHealthRequest(
      "a-different-peer-health-secret",
      headers[PEER_HEALTH_TIMESTAMP_HEADER],
      headers[PEER_HEALTH_SIGNATURE_HEADER],
      now,
    ),
    false,
  );
});

test("rejects an expired peer-health signature", () => {
  const headers = createPeerHealthHeaders(secret, now);
  assert.equal(
    verifyPeerHealthRequest(
      secret,
      headers[PEER_HEALTH_TIMESTAMP_HEADER],
      headers[PEER_HEALTH_SIGNATURE_HEADER],
      now + 30_001,
    ),
    false,
  );
});

test("rejects malformed or tampered peer-health headers", () => {
  const headers = createPeerHealthHeaders(secret, now);
  assert.equal(verifyPeerHealthRequest(secret, "bad", headers[PEER_HEALTH_SIGNATURE_HEADER], now), false);
  assert.equal(
    verifyPeerHealthRequest(
      secret,
      headers[PEER_HEALTH_TIMESTAMP_HEADER],
      "0".repeat(64),
      now,
    ),
    false,
  );
  assert.equal(verifyPeerHealthRequest(secret, undefined, undefined, now), false);
});
