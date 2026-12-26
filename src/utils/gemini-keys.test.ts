import assert from "node:assert/strict";
import test from "node:test";
import { getConfiguredGeminiApiKeys } from "./gemini-keys.js";

test("returns all seven configured Gemini key slots in order", () => {
  const keys = getConfiguredGeminiApiKeys({
    GEMINI_API_KEY: " key-1 ",
    GEMINI_API_KEY_2: "key-2",
    GEMINI_API_KEY_3: "key-3",
    GEMINI_API_KEY_4: "key-4",
    GEMINI_API_KEY_5: "key-5",
    GEMINI_API_KEY_6: "key-6",
    GEMINI_API_KEY_7: "key-7",
    "GEMINI_API_KEY-1": "key-new",
  });
  assert.deepEqual(keys, ["key-1", "key-2", "key-3", "key-4", "key-5", "key-6", "key-7", "key-new"]);
});

test("ignores empty slots and de-duplicates repeated keys", () => {
  const keys = getConfiguredGeminiApiKeys({
    GEMINI_API_KEY: "same",
    GEMINI_API_KEY_2: "",
    GEMINI_API_KEY_3: " same ",
    GEMINI_API_KEY_4: undefined,
    GEMINI_API_KEY_5: "last",
    GEMINI_API_KEY_6: null,
  });
  assert.deepEqual(keys, ["same", "last"]);
});

test("returns an empty list when no keys are configured", () => {
  assert.deepEqual(getConfiguredGeminiApiKeys({}), []);
});
