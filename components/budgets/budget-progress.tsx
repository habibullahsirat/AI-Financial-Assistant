import { formatBdt } from "@/lib/finance/money.mjs";

type ProgressBudget = {
  amount: string; spent: string; remaining: string; overAmount: string; percentage: string;
  progressValue: number; periodStatus: string; spendingStatus: string;
};

export function BudgetProgress({ budget }: { budget: ProgressBudget }) {
  const periodLabel = budget.periodStatus === "NOT_STARTED" ? "Not started" : budget.periodStatus === "COMPLETED" ? "Completed" : "Active";
  const spendingLabel = budget.spendingStatus === "EXCEEDED" ? "Over budget" : budget.spendingStatus === "APPROACHING_LIMIT" ? "Approaching limit" : "On track";
  const tone = budget.spendingStatus === "EXCEEDED" ? "exceeded" : budget.spendingStatus === "APPROACHING_LIMIT" ? "approaching" : "on-track";
  return <div className={`budget-progress ${tone}`}>
    <div className="budget-progress-heading"><span>{formatBdt(budget.spent)} spent of {formatBdt(budget.amount)}</span><strong>{budget.percentage}%</strong></div>
    <progress max={100} value={budget.progressValue} aria-label={`${budget.percentage}% of budget spent`} />
    <div className="budget-progress-footer"><span>{budget.remaining.startsWith("-") ? `${formatBdt(budget.overAmount)} over budget` : `${formatBdt(budget.remaining)} remaining`}</span><span>{periodLabel} · {spendingLabel}</span></div>
  </div>;
}
