import test from "node:test";
import assert from "node:assert/strict";
import {
  firstOccurrenceDate,
  firstOccurrenceOnOrAfter,
  generateDueDates,
  nextOccurrenceDate,
  validateRecurringInput,
} from "../lib/recurring/rules.mjs";

const base = {
  startDate: "2026-01-31",
  frequency: "MONTHLY",
  interval: 1,
  monthlyDay: 31,
  endOfMonth: false,
};

test("daily intervals advance by exact calendar days", () => {
  assert.equal(
    nextOccurrenceDate(
      { ...base, frequency: "DAILY", interval: 2 },
      "2026-11-01",
    ),
    "2026-11-03",
  );
});

test("weekly rule aligns to chosen weekday and respects multiweek interval", () => {
  const rule = {
    ...base,
    startDate: "2026-11-04",
    frequency: "WEEKLY",
    interval: 2,
    weeklyDay: 1,
  };
  assert.equal(firstOccurrenceDate(rule), "2026-11-09");
  assert.equal(nextOccurrenceDate(rule, "2026-11-09"), "2026-11-23");
});

test("monthly 31st clamps in February without drifting from its anchor", () => {
  assert.equal(nextOccurrenceDate(base, "2026-01-31"), "2026-02-28");
  assert.equal(nextOccurrenceDate(base, "2026-02-28"), "2026-03-31");
});

test("end-of-month schedules always use target month's final date", () => {
  const rule = { ...base, endOfMonth: true, monthlyDay: null };
  assert.equal(nextOccurrenceDate(rule, "2026-02-28"), "2026-03-31");
  assert.equal(nextOccurrenceDate(rule, "2028-02-29"), "2028-03-31");
});

test("yearly leap-day rules clamp in common years and recover in leap years", () => {
  const rule = { startDate: "2024-02-29", frequency: "YEARLY", interval: 1 };
  assert.equal(nextOccurrenceDate(rule, "2024-02-29"), "2025-02-28");
  assert.equal(nextOccurrenceDate(rule, "2025-02-28"), "2026-02-28");
  assert.equal(nextOccurrenceDate(rule, "2027-02-28"), "2028-02-29");
});

test("due generation is inclusive of end date and applies maximum count including skipped dates", () => {
  const limited = {
    ...base,
    startDate: "2026-01-31",
    endDate: "2026-04-30",
    maxOccurrences: 3,
  };
  assert.deepEqual(
    generateDueDates(limited, "2026-01-31", "2026-12-31", 100, 0),
    {
      dates: ["2026-01-31", "2026-02-28", "2026-03-31"],
      nextDate: null,
      completed: true,
    },
  );
  const ended = { ...base, endDate: "2026-02-28" };
  assert.deepEqual(
    generateDueDates(ended, "2026-01-31", "2026-12-31", 100, 0).dates,
    ["2026-01-31", "2026-02-28"],
  );
  assert.equal(
    generateDueDates(
      { ...base, maxOccurrences: 2 },
      "2026-03-31",
      "2026-12-31",
      10,
      2,
    ).completed,
    true,
  );
});

test("catch-up cursor for schedule edits skips dates before today", () => {
  assert.equal(firstOccurrenceOnOrAfter(base, "2026-03-01"), "2026-03-31");
  assert.equal(
    firstOccurrenceOnOrAfter({ ...base, endDate: "2026-02-28" }, "2026-03-01"),
    null,
  );
});

test("recurrence validation rejects invalid ranges and requires schedule-specific values", () => {
  const valid = {
    name: "Rent",
    type: "EXPENSE",
    amount: "25000.00",
    categoryId: "123e4567-e89b-12d3-a456-426614174000",
    frequency: "MONTHLY",
    interval: "1",
    startDate: "2026-01-31",
    monthlyDay: "31",
  };
  assert.equal(validateRecurringInput(valid).ok, true);
  assert.equal(
    validateRecurringInput({ ...valid, frequency: "WEEKLY", weeklyDay: "" }).ok,
    false,
  );
  assert.equal(
    validateRecurringInput({ ...valid, endDate: "2026-01-30" }).ok,
    false,
  );
  assert.equal(validateRecurringInput({ ...valid, interval: "0" }).ok, false);
});
