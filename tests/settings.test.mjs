import test from "node:test";
import assert from "node:assert/strict";
import { validateDisplayName } from "../lib/validation/profile.mjs";

test("profile display name trims whitespace, supports Unicode, and respects storage limits", () => {
  assert.deepEqual(validateDisplayName("  বাংলা User  "), { ok: true, value: "বাংলা User" });
  assert.equal(validateDisplayName(" ").ok, false);
  assert.equal(validateDisplayName("x".repeat(160)).ok, true);
  assert.equal(validateDisplayName("x".repeat(161)).ok, false);
});
