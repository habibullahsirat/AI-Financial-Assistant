import test from "node:test";
import assert from "node:assert/strict";
import {
  balanceFromActivities,
  calculateGoalProgress,
  estimatedCompletionDays,
  milestoneProgress,
  observedDailyRate,
  requiredSavingsRates,
} from "../lib/goals/rules.mjs";
import {
  validateGoalActivity,
  validateGoalFields,
} from "../lib/goals/validation.mjs";

test("goal ledger derives exact balance from contributions and withdrawals", () => {
  assert.equal(
    balanceFromActivities([
      { type: "CONTRIBUTION", amount: "1000.25" },
      { type: "WITHDRAWAL", amount: "0.30" },
    ]),
    "999.95",
  );
});
test("goal progress preserves excess and caps only bar progress", () => {
  assert.deepEqual(calculateGoalProgress("100.00", "125.00"), {
    remaining: "0.00",
    exceeded: "25.00",
    percent: 125,
    barPercent: 100,
    reached: true,
  });
});
test("required rates use calendar days and monthly average approximation", () => {
  assert.deepEqual(requiredSavingsRates("100.00", "0.00", 10), {
    daily: "10.00",
    weekly: "70.00",
    monthly: "304.37",
  });
  assert.deepEqual(requiredSavingsRates("100.00", "0.00", 0), {
    daily: "0.00",
    weekly: "0.00",
    monthly: "0.00",
  });
});
test("milestones reflect current progress", () => {
  assert.deepEqual(
    milestoneProgress(60).map((x) => x.reached),
    [true, true, false, false],
  );
});
test("estimated completion duration uses exact cents and rounds up to whole days", () => {
  assert.equal(estimatedCompletionDays("100.01", "30.00"), 4);
  assert.equal(estimatedCompletionDays("0.00", "10.00"), null);
});
test("observed pace requires three activities spanning thirty days and positive net", () => {
  const records = [
    { type: "CONTRIBUTION", amount: "100.00", activityDate: "2026-01-01" },
    { type: "CONTRIBUTION", amount: "50.00", activityDate: "2026-01-15" },
    { type: "WITHDRAWAL", amount: "10.00", activityDate: "2026-02-01" },
  ];
  assert.equal(observedDailyRate(records), "4.51");
  assert.equal(observedDailyRate(records.slice(0, 2)), null);
});
test("goal forms reject invalid money, dates, names, and notes", () => {
  const base = {
    name: "Reserve",
    description: "",
    targetAmount: "20.50",
    targetDate: "2027-02-28",
    initialAmount: "0",
    activityDate: "2026-10-28",
    note: "",
  };
  assert.equal(validateGoalFields(base).ok, true);
  assert.equal(validateGoalFields({ ...base, targetAmount: "-1" }).ok, false);
  assert.equal(
    validateGoalFields({ ...base, targetDate: "2027-02-30" }).ok,
    false,
  );
  assert.equal(
    validateGoalActivity({ amount: "0", activityDate: "2026-10-28", note: "" })
      .ok,
    false,
  );
});
