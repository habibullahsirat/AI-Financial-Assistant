import test from "node:test";
import assert from "node:assert/strict";
import { buildContentSecurityPolicy } from "../lib/security/csp.mjs";

test("production CSP uses a per-response nonce and strict script policy without eval", () => {
  const policy = buildContentSecurityPolicy({ nonce: "test-nonce", supabaseUrl: "https://project.example.test" });
  assert.match(policy, /script-src 'self' 'nonce-test-nonce' 'strict-dynamic'/);
  assert.doesNotMatch(policy, /unsafe-eval/);
  assert.match(policy, /connect-src 'self' https:\/\/project\.example\.test wss:\/\/project\.example\.test/);
  assert.match(policy, /frame-ancestors 'none'/);
  assert.match(policy, /object-src 'none'/);
  assert.match(policy, /upgrade-insecure-requests/);
});

test("development CSP allows Next development evaluation but rejects unsafe Supabase schemes", () => {
  const policy = buildContentSecurityPolicy({ nonce: "dev-nonce", development: true, supabaseUrl: "http://attacker.invalid" });
  assert.match(policy, /unsafe-eval/);
  assert.doesNotMatch(policy, /attacker\.invalid/);
  assert.doesNotMatch(policy, /upgrade-insecure-requests/);
});
