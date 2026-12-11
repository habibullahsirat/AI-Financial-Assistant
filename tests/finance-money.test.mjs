import assert from "node:assert/strict";
import test from "node:test";
import {
  decimalToMinorUnits,
  formatBdt,
  minorUnitsToDecimal,
  parseMoneyInput,
  subtractMoney,
} from "../lib/finance/money.mjs";
import {
  categoryDeletionBlock,
  categoryMatchesTransaction,
  dateOnlyToUtcDate,
  isUuid,
  validateTransactionFields,
} from "../lib/transactions/rules.mjs";

test("accepts positive amounts and normalizes to two decimal places", () => {
  assert.equal(parseMoneyInput("1000.25"), "1000.25");
  assert.equal(parseMoneyInput("0012.5"), "12.50");
  assert.equal(parseMoneyInput("9"), "9.00");
});

test("rejects invalid, non-positive, over-precision, and over-range amounts", () => {
  for (const value of [
    "0",
    "0.00",
    "-1",
    "+1",
    "1.234",
    "1e3",
    "৳1.00",
    "12345678901.00",
    "NaN",
    "Infinity",
    "",
  ]) {
    assert.equal(
      parseMoneyInput(value),
      null,
      `expected ${value} to be rejected`,
    );
  }
});

test("uses exact minor-unit arithmetic for net cash flow", () => {
  assert.equal(subtractMoney("1000.25", "200.10"), "800.15");
  assert.equal(subtractMoney("10.00", "12.75"), "-2.75");
  assert.equal(subtractMoney("0.00", "0.00"), "0.00");
});

test("round-trips signed minor units without floating-point arithmetic", () => {
  for (const amount of [0n, 1n, 100n, 80015n, -275n, 999999999999n]) {
    assert.equal(decimalToMinorUnits(minorUnitsToDecimal(amount)), amount);
  }
});

test("formats exact BDT values without changing their decimal amount", () => {
  assert.match(formatBdt("1000.25"), /1,000\.25$/);
  assert.match(formatBdt("-2.75"), /−৳2\.75$/);
});

test("validates transaction fields and rejects invalid dates and categories", () => {
  const valid = validateTransactionFields({
    type: "INCOME",
    amount: "1000.25",
    categoryId: "123e4567-e89b-12d3-a456-426614174000",
    description: "Pay",
    transactionDate: "2026-10-01",
  });
  assert.equal(valid.ok, true);
  assert.equal(
    validateTransactionFields({ ...valid.value, amount: "1.001" }).ok,
    false,
  );
  assert.equal(
    validateTransactionFields({ ...valid.value, type: "TRANSFER" }).ok,
    false,
  );
  assert.equal(
    validateTransactionFields({ ...valid.value, transactionDate: "2026-02-30" })
      .ok,
    false,
  );
  assert.equal(
    validateTransactionFields({ ...valid.value, categoryId: "bad-id" }).ok,
    false,
  );
});

test("date-only parsing preserves the selected calendar day and rejects malformed dates", () => {
  assert.equal(
    dateOnlyToUtcDate("2026-03-01").toISOString(),
    "2026-03-01T00:00:00.000Z",
  );
  assert.equal(dateOnlyToUtcDate("2026-13-01"), null);
  assert.equal(isUuid("123e4567-e89b-12d3-a456-426614174000"), true);
  assert.equal(isUuid("not-a-uuid"), false);
});

test("category policy rejects cross-owner/category-type assignment and safe-delete violations", () => {
  assert.equal(
    categoryMatchesTransaction("user-a", "INCOME", {
      userId: "user-a",
      type: "INCOME",
    }),
    true,
  );
  assert.equal(
    categoryMatchesTransaction("user-a", "INCOME", {
      userId: "user-b",
      type: "INCOME",
    }),
    false,
  );
  assert.equal(
    categoryMatchesTransaction("user-a", "INCOME", {
      userId: "user-a",
      type: "EXPENSE",
    }),
    false,
  );
  assert.match(
    categoryDeletionBlock({ isDefault: true, transactionCount: 0 }),
    /protected/,
  );
  assert.match(
    categoryDeletionBlock({ isDefault: false, transactionCount: 1 }),
    /Reassign/,
  );
  assert.equal(
    categoryDeletionBlock({ isDefault: false, transactionCount: 0 }),
    null,
  );
});
