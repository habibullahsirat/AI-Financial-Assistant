import test from "node:test";
import assert from "node:assert/strict";
import { parseChatRequest, parseProviderText, isFinancialQuestion, MAX_MESSAGE_LENGTH } from "../lib/ai/validation.mjs";
import { hasValidSameOrigin } from "../lib/ai/origin.mjs";

test("AI chat validation accepts bounded conversational turns", () => {
  assert.deepEqual(parseChatRequest({
    message: "  How much did I spend?  ",
    history: [
      { role: "user", content: "Analyze this month" },
      { role: "assistant", content: "I can check your recorded spending." },
    ],
  }), {
    ok: true,
    message: "How much did I spend?",
    history: [
      { role: "user", content: "Analyze this month" },
      { role: "assistant", content: "I can check your recorded spending." },
    ],
  });
});

test("AI chat validation rejects empty, oversized, malformed and client-supplied context", () => {
  assert.deepEqual(parseChatRequest({ message: " ", history: [] }), { ok: false });
  assert.deepEqual(parseChatRequest({ message: "x".repeat(MAX_MESSAGE_LENGTH + 1), history: [] }), { ok: false });
  assert.deepEqual(parseChatRequest({ message: "hello", history: [], financialContext: { income: "999999" } }), { ok: false });
  assert.deepEqual(parseChatRequest({ message: "hello", history: [{ role: "user", content: "prior" }] }), { ok: false });
  assert.deepEqual(parseChatRequest({ message: "hello", history: new Array(9).fill({ role: "assistant", content: "ok" }) }), { ok: false });
});

test("provider output validation rejects empty and oversized responses", () => {
  assert.equal(parseProviderText("  "), null);
  assert.equal(parseProviderText("x".repeat(8001)), null);
  assert.equal(parseProviderText("  Your expenses were BDT 1,200.00. "), "Your expenses were BDT 1,200.00.");
});

test("unrelated questions do not qualify for financial-context retrieval", () => {
  assert.equal(isFinancialQuestion("Tell me a joke"), false);
  assert.equal(isFinancialQuestion("Which category costs the most?"), true);
  assert.equal(isFinancialQuestion("Which one was highest?", [{ role: "user", content: "Analyze my expenses this month" }]), true);
});

test("AI consent mutations require a matching, valid Origin", () => {
  assert.equal(hasValidSameOrigin("https://fintrack.example/api/ai/consent", "https://fintrack.example"), true);
  assert.equal(hasValidSameOrigin("https://fintrack.example/api/ai/consent", "https://attacker.example"), false);
  assert.equal(hasValidSameOrigin("https://fintrack.example/api/ai/consent", "null"), false);
  assert.equal(hasValidSameOrigin("https://fintrack.example/api/ai/consent", null), false);
});
