export type BudgetScopeValue = "OVERALL" | "CATEGORY";
export type BudgetPeriodValue = "MONTHLY" | "CUSTOM";
export type BudgetInputValue = {
  name: string;
  scope: BudgetScopeValue;
  categoryId: string | null;
  periodType: BudgetPeriodValue;
  startDate: string;
  endDate: string;
  amount: string;
};
export function monthPeriod(
  value: string,
): { startDate: string; endDate: string } | null;
export function validateBudgetFields(input: {
  name: string;
  scope: string;
  categoryId: string;
  periodType: string;
  month: string;
  startDate: string;
  endDate: string;
  amount: string;
}): { ok: true; value: BudgetInputValue } | { ok: false; message: string };
export function calculateBudgetProgress(input: {
  amount: string;
  spent: string;
  startDate: string;
  endDate: string;
  today: string;
}): {
  spent: string;
  remaining: string;
  overAmount: string;
  percentage: string;
  percentageValue: number;
  progressValue: number;
  periodStatus: "NOT_STARTED" | "ACTIVE" | "COMPLETED";
  spendingStatus: "ON_TRACK" | "APPROACHING_LIMIT" | "EXCEEDED";
};
export function budgetStatusMatches(
  progress: ReturnType<typeof calculateBudgetProgress>,
  status: string | undefined,
): boolean;
export function isEligibleBudgetCategory(
  userId: string,
  categoryId: string,
  category: { id: string; userId: string; type: string } | null,
): boolean;
