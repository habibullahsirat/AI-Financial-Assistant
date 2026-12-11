import test from "node:test";
import assert from "node:assert/strict";
import {
  budgetStatusMatches,
  calculateBudgetProgress,
  isEligibleBudgetCategory,
  monthPeriod,
  sumBudgetExpenses,
  validateBudgetFields,
} from "../lib/budgets/rules.mjs";

test("monthly periods derive exact calendar boundaries including leap years and year changes", () => {
  assert.deepEqual(monthPeriod("2026-01"), {
    startDate: "2026-01-01",
    endDate: "2026-01-31",
  });
  assert.deepEqual(monthPeriod("2026-02"), {
    startDate: "2026-02-01",
    endDate: "2026-02-28",
  });
  assert.deepEqual(monthPeriod("2024-02"), {
    startDate: "2024-02-01",
    endDate: "2024-02-29",
  });
  assert.deepEqual(monthPeriod("2026-04"), {
    startDate: "2026-04-01",
    endDate: "2026-04-30",
  });
  assert.equal(monthPeriod("2026-13"), null);
  assert.equal(monthPeriod("2026-2"), null);
});

test("budget input accepts overall monthly and category custom periods", () => {
  const overall = validateBudgetFields({
    name: " October ",
    scope: "OVERALL",
    categoryId: "",
    periodType: "MONTHLY",
    month: "2026-10",
    startDate: "",
    endDate: "",
    amount: "30000",
  });
  assert.deepEqual(overall, {
    ok: true,
    value: {
      name: "October",
      scope: "OVERALL",
      categoryId: null,
      periodType: "MONTHLY",
      startDate: "2026-10-01",
      endDate: "2026-10-31",
      amount: "30000.00",
    },
  });
  const category = validateBudgetFields({
    name: "Food",
    scope: "CATEGORY",
    categoryId: "570abf19-1d28-4c8d-a099-1d7bc469c6a0",
    periodType: "CUSTOM",
    month: "",
    startDate: "2026-10-01",
    endDate: "2026-10-31",
    amount: "1000.25",
  });
  assert.equal(category.ok, true);
  if (category.ok)
    assert.deepEqual(
      [
        category.value.startDate,
        category.value.endDate,
        category.value.categoryId,
      ],
      ["2026-10-01", "2026-10-31", "570abf19-1d28-4c8d-a099-1d7bc469c6a0"],
    );
});

test("budget input rejects invalid scope, category, amount, month, and date boundaries", () => {
  const base = {
    name: "Test",
    scope: "OVERALL",
    categoryId: "",
    periodType: "CUSTOM",
    month: "",
    startDate: "2026-10-02",
    endDate: "2026-10-01",
    amount: "1.00",
  };
  assert.equal(validateBudgetFields({ ...base, name: "  " }).ok, false);
  assert.equal(validateBudgetFields({ ...base, amount: "0" }).ok, false);
  assert.equal(validateBudgetFields({ ...base, amount: "-1" }).ok, false);
  assert.equal(validateBudgetFields({ ...base, amount: "1.001" }).ok, false);
  assert.equal(validateBudgetFields(base).ok, false); // start after end
  assert.equal(
    validateBudgetFields({
      ...base,
      startDate: "2026-02-30",
      endDate: "2026-03-01",
    }).ok,
    false,
  );
  assert.equal(
    validateBudgetFields({ ...base, scope: "OTHER", endDate: "2026-10-31" }).ok,
    false,
  );
  assert.equal(
    validateBudgetFields({
      ...base,
      periodType: "MONTHLY",
      month: "2026-13",
      endDate: "",
    }).ok,
    false,
  );
  assert.equal(
    validateBudgetFields({
      ...base,
      scope: "CATEGORY",
      categoryId: "",
      endDate: "2026-10-31",
    }).ok,
    false,
  );
});

test("spending includes only owner expenses within inclusive date boundaries", () => {
  const budget = {
    userId: "owner-a",
    scope: "OVERALL",
    startDate: "2026-10-01",
    endDate: "2026-10-31",
  };
  const transactions = [
    {
      userId: "owner-a",
      type: "EXPENSE",
      transactionDate: "2026-10-01",
      categoryId: "food",
      amount: "125.25",
    },
    {
      userId: "owner-a",
      type: "EXPENSE",
      transactionDate: "2026-10-31",
      categoryId: "travel",
      amount: "240.10",
    },
    {
      userId: "owner-a",
      type: "INCOME",
      transactionDate: "2026-10-10",
      categoryId: "salary",
      amount: "5000.00",
    },
    {
      userId: "owner-a",
      type: "EXPENSE",
      transactionDate: "2026-09-30",
      categoryId: "food",
      amount: "9.99",
    },
    {
      userId: "owner-b",
      type: "EXPENSE",
      transactionDate: "2026-10-15",
      categoryId: "food",
      amount: "99.99",
    },
  ];
  assert.equal(sumBudgetExpenses(budget, transactions, "2026-10-31"), "365.35");
  assert.equal(sumBudgetExpenses(budget, transactions, "2026-10-10"), "125.25");
  assert.equal(
    sumBudgetExpenses(
      { ...budget, startDate: "2026-11-01", endDate: "2026-11-30" },
      transactions,
      "2026-10-31",
    ),
    "0.00",
  );
});

test("category budgets include only matching expense categories", () => {
  const budget = {
    userId: "owner-a",
    scope: "CATEGORY",
    categoryId: "food",
    startDate: "2026-10-01",
    endDate: "2026-10-31",
  };
  const transactions = [
    {
      userId: "owner-a",
      type: "EXPENSE",
      transactionDate: "2026-10-10",
      categoryId: "food",
      amount: "125.25",
    },
    {
      userId: "owner-a",
      type: "EXPENSE",
      transactionDate: "2026-10-11",
      categoryId: "travel",
      amount: "240.10",
    },
    {
      userId: "owner-a",
      type: "INCOME",
      transactionDate: "2026-10-12",
      categoryId: "food",
      amount: "500.00",
    },
  ];
  assert.equal(sumBudgetExpenses(budget, transactions, "2026-10-31"), "125.25");
});

test("progress keeps exact money and exposes negative remaining and over-limit percentages", () => {
  const under = calculateBudgetProgress({
    amount: "1000.00",
    spent: "400.00",
    startDate: "2026-10-01",
    endDate: "2026-10-31",
    today: "2026-10-20",
  });
  assert.deepEqual(
    [under.remaining, under.percentage, under.spendingStatus],
    ["600.00", "40.0", "ON_TRACK"],
  );
  const exceeded = calculateBudgetProgress({
    amount: "1000.00",
    spent: "1250.00",
    startDate: "2026-10-01",
    endDate: "2026-10-31",
    today: "2026-10-20",
  });
  assert.deepEqual(
    [
      exceeded.remaining,
      exceeded.overAmount,
      exceeded.percentage,
      exceeded.progressValue,
      exceeded.spendingStatus,
    ],
    ["-250.00", "250.00", "125.0", 100, "EXCEEDED"],
  );
});

test("80% and exactly 100% approach the limit; above 100% is exceeded", () => {
  const progress = (spent) =>
    calculateBudgetProgress({
      amount: "100.00",
      spent,
      startDate: "2026-10-01",
      endDate: "2026-10-31",
      today: "2026-10-20",
    });
  assert.equal(progress("79.99").spendingStatus, "ON_TRACK");
  assert.equal(progress("80.00").spendingStatus, "APPROACHING_LIMIT");
  assert.equal(progress("100.00").spendingStatus, "APPROACHING_LIMIT");
  assert.equal(progress("100.01").spendingStatus, "EXCEEDED");
});

test("period status remains separate from spending status for future and completed budgets", () => {
  const future = calculateBudgetProgress({
    amount: "100.00",
    spent: "0.00",
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    today: "2026-10-28",
  });
  assert.equal(future.periodStatus, "NOT_STARTED");
  const completed = calculateBudgetProgress({
    amount: "100.00",
    spent: "125.00",
    startDate: "2026-10-01",
    endDate: "2026-10-20",
    today: "2026-10-28",
  });
  assert.equal(completed.periodStatus, "COMPLETED");
  assert.equal(completed.spendingStatus, "EXCEEDED");
  assert.equal(budgetStatusMatches(completed, "COMPLETED"), true);
  assert.equal(budgetStatusMatches(completed, "EXCEEDED"), true);
});

test("category budget eligibility requires the same owner, category ID, and expense type", () => {
  const valid = { id: "cat-1", userId: "owner-a", type: "EXPENSE" };
  assert.equal(isEligibleBudgetCategory("owner-a", "cat-1", valid), true);
  assert.equal(isEligibleBudgetCategory("owner-b", "cat-1", valid), false);
  assert.equal(isEligibleBudgetCategory("owner-a", "cat-2", valid), false);
  assert.equal(
    isEligibleBudgetCategory("owner-a", "cat-1", { ...valid, type: "INCOME" }),
    false,
  );
  assert.equal(isEligibleBudgetCategory("owner-a", "cat-1", null), false);
});
