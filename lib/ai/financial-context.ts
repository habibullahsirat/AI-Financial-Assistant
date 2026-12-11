import "server-only";
import { dateRangeForReport, comparisonRange } from "@/lib/reports/rules.mjs";
import { getFinancialReport } from "@/lib/reports/service";
import { listCurrentBudgets } from "@/lib/budgets/service";
import { listGoals } from "@/lib/goals/service";
import { listRecurringRules } from "@/lib/recurring/service";
import { getTodayDateOnly } from "@/lib/finance/dates";
import { parseDateOnly } from "@/lib/transactions/rules.mjs";
import type { ChatTurn, FinancialContext } from "./types";

function selectedPeriod(question: string, today: string, history: ChatTurn[]) {
  const dates = question.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
  if (dates.length === 2 && parseDateOnly(dates[0]) && parseDateOnly(dates[1]) && dates[0] <= dates[1]) {
    const period = dateRangeForReport({ period: "custom", startDate: dates[0], endDate: dates[1] }, today);
    if (period) return period;
  }
  const currentHasPeriod = /\b(this|current|previous|last|prior)\s+month\b|\bmonth before\b|\b\d{4}-\d{2}-\d{2}\b/i.test(question);
  const inheritedQuestion = currentHasPeriod ? "" : history.filter((turn) => turn.role === "user").at(-1)?.content ?? "";
  const inheritedDates = inheritedQuestion.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
  if (inheritedDates.length === 2 && parseDateOnly(inheritedDates[0]) && parseDateOnly(inheritedDates[1]) && inheritedDates[0] <= inheritedDates[1]) {
    const period = dateRangeForReport({ period: "custom", startDate: inheritedDates[0], endDate: inheritedDates[1] }, today);
    if (period) return period;
  }
  const periodQuestion = currentHasPeriod ? question : inheritedQuestion;
  const mode = /\b(previous|last|prior)\s+month\b|\bmonth before\b/i.test(periodQuestion) ? "previous-month" : "this-month";
  return dateRangeForReport({ period: mode }, today)!;
}

export async function getFinancialContext(userId: string, question: string, history: ChatTurn[] = []): Promise<FinancialContext> {
  const today = getTodayDateOnly();
  const period = selectedPeriod(question, today, history);
  const comparison = comparisonRange(period, { today })!;
  const recentQuestions = [...history.filter((turn) => turn.role === "user").map((turn) => turn.content), question].join(" ");
  const broad = /\b(summar(y|ize)|overall|financial performance|how am i doing|everything)\b/i.test(recentQuestions);
  const wantsBudget = broad || /\b(budget|budgets|limit|limits|approaching|exceeded)\b/i.test(recentQuestions);
  const wantsGoals = broad || /\b(goal|goals|saving|savings|allocated|allocation)\b/i.test(recentQuestions);
  const wantsRecurring = broad || /\b(recurring|schedule|schedules|expected|upcoming|due)\b/i.test(recentQuestions);
  const wantsTransactions = broad || (!wantsBudget && !wantsGoals && !wantsRecurring) || /\b(spend|spent|spending|expense|expenses|income|cash flow|transaction|transactions|category|categories|compare|month)\b/i.test(recentQuestions);
  const noFilters = { type: "", categoryId: "", minAmount: "", maxAmount: "", search: "" };
  const [report, currentBudgets, goals, recurring] = await Promise.all([
    wantsTransactions ? getFinancialReport(userId, period, comparison, noFilters) : null,
    wantsBudget ? listCurrentBudgets(userId, today) : null,
    wantsGoals ? listGoals(userId) : null,
    wantsRecurring ? listRecurringRules(userId) : null,
  ]);

  const activeRecurring = (recurring ?? []).filter((rule) => rule.status === "ACTIVE");
  return {
    timezone: "Asia/Dhaka",
    currency: "BDT",
    ...(report ? { period: { start: period.start, end: period.end, label: period.label } } : {}),
    ...(report ? { transactions: {
      income: report.totals.income,
      expenses: report.totals.expenses,
      netCashFlow: report.totals.net,
      incomeCount: report.totals.incomeCount,
      expenseCount: report.totals.expenseCount,
      previous: {
        label: comparison.label,
        income: report.previous.income,
        expenses: report.previous.expenses,
        netCashFlow: report.previous.net,
      },
      comparison: {
        incomeDifference: report.changes.income.difference,
        incomePercent: report.changes.income.percent,
        incomeBaseline: report.changes.income.baseline,
        expenseDifference: report.changes.expenses.difference,
        expensePercent: report.changes.expenses.percent,
        expenseBaseline: report.changes.expenses.baseline,
        netDifference: report.changes.net.difference,
        netPercent: report.changes.net.percent,
        netBaseline: report.changes.net.baseline,
      },
      expenseCategories: report.categories.slice(0, 20).map((item) => ({ category: item.name, amount: item.amount, count: item.count })),
      incomeCategories: report.incomeCategories.slice(0, 20).map((item) => ({ category: item.name, amount: item.amount, count: item.count })),
    } } : {}),
    ...(currentBudgets ? { budgets: currentBudgets.rows.map((budget) => ({
      name: budget.name,
      scope: budget.scope,
      category: budget.category?.name ?? null,
      startDate: budget.startDate,
      endDate: budget.endDate,
      limit: budget.amount,
      actualEligibleExpenses: budget.spent,
      remaining: budget.remaining,
      utilizationPercent: budget.percentage,
      periodStatus: budget.periodStatus,
      spendingStatus: budget.spendingStatus,
    })) } : {}),
    ...(goals ? { savingsGoals: goals.filter((goal) => goal.status !== "CANCELLED").slice(0, 20).map((goal) => ({
      name: goal.name,
      target: goal.targetAmount,
      allocated: goal.savedAmount,
      remaining: goal.remaining,
      progressPercent: goal.percent,
      status: goal.status,
    })) } : {}),
    ...(recurring ? { recurring: {
      activeIncomeSchedules: activeRecurring.filter((rule) => rule.type === "INCOME").length,
      activeExpenseSchedules: activeRecurring.filter((rule) => rule.type === "EXPENSE").length,
      nextExpected: activeRecurring
        .filter((rule) => rule.nextOccurrenceDate)
        .sort((a, b) => (a.nextOccurrenceDate?.getTime() ?? 0) - (b.nextOccurrenceDate?.getTime() ?? 0))
        .slice(0, 8)
        .map((rule) => ({ type: rule.type, amount: rule.amount.toFixed(2), date: rule.nextOccurrenceDate!.toISOString().slice(0, 10), frequency: rule.frequency, interval: rule.interval })),
    } } : {}),
  };
}
