import test from "node:test";
import assert from "node:assert/strict";
import { getGeminiConfig } from "../lib/ai/config.mjs";

const names = ["GEMINI_API_KEY", "GEMINI_MODEL", "GEMINI_PAID_TIER_CONFIRMED"];
function withEnv(values, callback) {
  const original = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  for (const name of names) {
    if (Object.hasOwn(values, name)) process.env[name] = values[name];
    else delete process.env[name];
  }
  try { callback(); }
  finally {
    for (const name of names) {
      if (original[name] === undefined) delete process.env[name];
      else process.env[name] = original[name];
    }
  }
}

test("Gemini remains disabled without explicit paid-service confirmation", () => {
  withEnv({ GEMINI_API_KEY: "test-key", GEMINI_MODEL: "gemini-2.5-flash-lite" }, () => assert.equal(getGeminiConfig(), null));
});

test("Gemini requires key, model, valid model ID, and paid-service confirmation", () => {
  withEnv({ GEMINI_PAID_TIER_CONFIRMED: "true", GEMINI_MODEL: "gemini-2.5-flash-lite" }, () => assert.equal(getGeminiConfig(), null));
  withEnv({ GEMINI_PAID_TIER_CONFIRMED: "true", GEMINI_API_KEY: "test-key", GEMINI_MODEL: "bad model" }, () => assert.equal(getGeminiConfig(), null));
  withEnv({ GEMINI_PAID_TIER_CONFIRMED: "true", GEMINI_API_KEY: "test-key", GEMINI_MODEL: "gemini-2.5-flash-lite" }, () => assert.deepEqual(getGeminiConfig(), { apiKey: "test-key", model: "gemini-2.5-flash-lite" }));
});
