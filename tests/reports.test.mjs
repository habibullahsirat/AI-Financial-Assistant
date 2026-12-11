import test from "node:test";
import assert from "node:assert/strict";
import { calendarMonth, calendarYear, calculateCategoryAnalytics, compareMoney, comparisonRange, dateDays, dateRangeForReport, reportFilterRules, summarizeMoney } from "../lib/reports/rules.mjs";
import { reportCsv, csvCell } from "../lib/reports/csv.mjs";

test("calendar periods include month ends, leap days, and whole calendar years", () => {
  assert.deepEqual(calendarMonth("2024-02"), { start: "2024-02-01", end: "2024-02-29", label: "2024-02" });
  assert.equal(calendarMonth("2025-02").end, "2025-02-28");
  assert.equal(calendarYear("2024").end, "2024-12-31");
  assert.equal(calendarMonth("2026-13"), null);
});

test("report ranges use calendar month/year boundaries and bounded custom dates", () => {
  assert.deepEqual(dateRangeForReport({ period: "previous-month" }, "2026-01-07"), { start: "2025-12-01", end: "2025-12-31", label: "2025-12", mode: "previous-month" });
  assert.deepEqual(dateRangeForReport({ period: "this-month" }, "2026-03-20"), { start: "2026-03-01", end: "2026-03-31", label: "2026-03", mode: "this-month" });
  assert.deepEqual(dateRangeForReport({ period: "custom", startDate: "2024-12-31", endDate: "2025-01-01" }, "2026-03-20"), { start: "2024-12-31", end: "2025-01-01", label: "2024-12-31 – 2025-01-01", mode: "custom" });
  assert.deepEqual(dateRangeForReport({ period: "year", year: "2026" }, "2026-03-20"), { start: "2026-01-01", end: "2026-03-20", label: "2026 year to date", mode: "year" });
  assert.deepEqual(dateRangeForReport({ period: "year", year: "2025" }, "2026-03-20"), { start: "2025-01-01", end: "2025-12-31", label: "2025", mode: "year" });
  assert.equal(dateRangeForReport({ period: "custom", startDate: "2025-02-30", endDate: "2025-03-01" }, "2026-03-20"), null);
  assert.equal(dateRangeForReport({ period: "custom", startDate: "2010-01-01", endDate: "2025-01-01" }, "2026-03-20"), null);
  assert.equal(dateDays("2024-02-28", "2024-03-01"), 3);
});

test("comparison rules use the prior calendar period or equal-length custom dates", () => {
  assert.equal(comparisonRange({ start: "2026-03-01", end: "2026-03-31", mode: "month" }).start, "2026-02-01");
  assert.equal(comparisonRange({ start: "2026-01-01", end: "2026-12-31", mode: "year" }).end, "2025-12-31");
  assert.deepEqual(comparisonRange({ start: "2026-03-01", end: "2026-03-07", mode: "custom" }), { start: "2026-02-22", end: "2026-02-28", label: "2026-02-22 – 2026-02-28", days: 7, mode: "comparison" });
  assert.equal(comparisonRange({ start: "2026-01-01", end: "2026-12-31", mode: "this-year" }, { today: "2026-03-20" }).end, "2025-03-20");
});

test("summary uses exact minor units and preserves negative net cash flow", () => {
  assert.deepEqual(summarizeMoney({ income: "100.05", expenses: "100.10", incomeCount: 2, expenseCount: 3, dayCount: 2 }), { income: "100.05", expenses: "100.10", net: "-0.05", incomeCount: 2, expenseCount: 3, averageDailyExpenses: "50.05" });
  assert.equal(summarizeMoney({ income: "0.00", expenses: "0.00", incomeCount: 0, expenseCount: 0, dayCount: 0 }).averageDailyExpenses, "0.00");
});

test("comparisons handle positive, negative, and zero baselines without fake percentages", () => {
  assert.deepEqual(compareMoney("125.00", "100.00"), { difference: "25.00", percent: "25.00", baseline: "comparable" });
  assert.deepEqual(compareMoney("75.00", "100.00"), { difference: "-25.00", percent: "-25.00", baseline: "comparable" });
  assert.deepEqual(compareMoney("25.00", "0.00"), { difference: "25.00", percent: null, baseline: "new-activity" });
  assert.deepEqual(compareMoney("0.00", "0.00"), { difference: "0.00", percent: null, baseline: "no-activity" });
});

test("category analytics compute shares and exact rounded transaction averages", () => {
  assert.deepEqual(calculateCategoryAnalytics([{ id: "a", amount: "1.01", count: 2 }, { id: "b", amount: "2.00", count: 1 }], "3.01"), [
    { id: "a", amount: "1.01", count: 2, share: "33.55", average: "0.51" },
    { id: "b", amount: "2.00", count: 1, share: "66.44", average: "2.00" },
  ]);
  assert.equal(calculateCategoryAnalytics([{ id: "a", amount: "0.00", count: 0 }], "0.00")[0].share, "0.00");
});

test("report filters validate exact money and search bounds", () => {
  assert.equal(reportFilterRules({ type: "EXPENSE", minAmount: "1.20", maxAmount: "1.21", q: "Rent" }).value.type, "EXPENSE");
  assert.equal(reportFilterRules({ minAmount: "2", maxAmount: "1.99" }).error, "Minimum amount must not exceed maximum amount.");
  assert.ok(reportFilterRules({ type: "OTHER" }).error);
  assert.ok(reportFilterRules({ q: "x".repeat(101) }).error);
});

test("CSV quotes delimiters, preserves UTF-8, and neutralizes spreadsheet formulas", () => {
  assert.equal(csvCell('=1+1,"x"'), `"'=1+1,""x"""`);
  assert.equal(csvCell("hello\nworld"), `"hello\nworld"`);
  const csv = reportCsv([{ date: "2026-01-01", description: "বাংলা, item", type: "EXPENSE", category: "Food", amount: "2.00" }]);
  assert.ok(csv.startsWith("\uFEFF\"Transaction date\""));
  assert.match(csv, /বাংলা, item/);
  assert.match(csv, /\r\n/);
});
