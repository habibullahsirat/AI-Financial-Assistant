export type ChatRole = "user" | "assistant";

export type ChatTurn = { role: ChatRole; content: string };

export type FinancialContext = {
  timezone: "Asia/Dhaka";
  currency: "BDT";
  period?: { start: string; end: string; label: string };
  transactions?: {
    income: string;
    expenses: string;
    netCashFlow: string;
    incomeCount: number;
    expenseCount: number;
    previous: { label: string; income: string; expenses: string; netCashFlow: string };
    comparison: {
      incomeDifference: string; incomePercent: string | null; incomeBaseline: string;
      expenseDifference: string; expensePercent: string | null; expenseBaseline: string;
      netDifference: string; netPercent: string | null; netBaseline: string;
    };
    expenseCategories: Array<{ category: string; amount: string; count: number }>;
    incomeCategories: Array<{ category: string; amount: string; count: number }>;
  };
  budgets?: Array<{
    name: string;
    scope: string;
    category: string | null;
    startDate: string;
    endDate: string;
    limit: string;
    actualEligibleExpenses: string;
    remaining: string;
    utilizationPercent: string;
    periodStatus: string;
    spendingStatus: string;
  }>;
  savingsGoals?: Array<{
    name: string;
    target: string;
    allocated: string;
    remaining: string;
    progressPercent: number;
    status: string;
  }>;
  recurring?: {
    activeIncomeSchedules: number;
    activeExpenseSchedules: number;
    nextExpected: Array<{ type: string; amount: string; date: string; frequency: string; interval: number }>;
  };
};
