import {
  parseMoneyInput,
  decimalToMinorUnits,
  minorUnitsToDecimal,
  subtractMoney,
} from "../finance/money.mjs";
import { isUuid, parseDateOnly } from "../transactions/rules.mjs";

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function monthPeriod(value) {
  const match = MONTH.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 100) return null;
  const days = [
    31,
    year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  const lastDay = days[month - 1];
  return {
    startDate: `${match[1]}-${match[2]}-01`,
    endDate: `${match[1]}-${match[2]}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function validateBudgetFields(input) {
  const name = input.name.trim();
  if (!name || name.length > 100)
    return { ok: false, message: "Enter a budget name up to 100 characters." };
  if (input.scope !== "OVERALL" && input.scope !== "CATEGORY")
    return { ok: false, message: "Choose an overall or category budget." };
  if (input.periodType !== "MONTHLY" && input.periodType !== "CUSTOM")
    return { ok: false, message: "Choose a monthly or custom period." };
  const amount = parseMoneyInput(input.amount);
  if (!amount)
    return {
      ok: false,
      message: "Enter a limit greater than zero with up to two decimal places.",
    };

  let period;
  if (input.periodType === "MONTHLY") {
    period = monthPeriod(input.month);
    if (!period) return { ok: false, message: "Choose a valid month." };
  } else {
    if (!parseDateOnly(input.startDate) || !parseDateOnly(input.endDate))
      return { ok: false, message: "Enter valid start and end dates." };
    if (input.startDate > input.endDate)
      return { ok: false, message: "End date must be on or after start date." };
    period = { startDate: input.startDate, endDate: input.endDate };
  }

  if (input.scope === "CATEGORY" && !isUuid(input.categoryId))
    return { ok: false, message: "Choose an expense category." };
  return {
    ok: true,
    value: {
      name,
      scope: input.scope,
      categoryId: input.scope === "CATEGORY" ? input.categoryId : null,
      periodType: input.periodType,
      ...period,
      amount,
    },
  };
}

export function calculateBudgetProgress({
  amount,
  spent,
  startDate,
  endDate,
  today,
}) {
  const budgetCents = decimalToMinorUnits(amount);
  const spentCents = decimalToMinorUnits(spent);
  const remaining = subtractMoney(amount, spent);
  const percentageTenths =
    (spentCents * 1000n * 2n + budgetCents) / (budgetCents * 2n);
  const percentageText = `${percentageTenths / 10n}.${percentageTenths % 10n}`;
  const periodStatus =
    today < startDate
      ? "NOT_STARTED"
      : today > endDate
        ? "COMPLETED"
        : "ACTIVE";
  const remainingCents = budgetCents - spentCents;
  const spendingStatus =
    spentCents > budgetCents
      ? "EXCEEDED"
      : periodStatus === "ACTIVE" && spentCents * 100n >= budgetCents * 80n
        ? "APPROACHING_LIMIT"
        : "ON_TRACK";
  return {
    spent,
    remaining,
    overAmount:
      remainingCents < 0n ? minorUnitsToDecimal(-remainingCents) : "0.00",
    percentage: percentageText,
    percentageValue: Number(percentageText),
    progressValue: Math.min(100, Number(percentageText)),
    periodStatus,
    spendingStatus,
  };
}

export function sumBudgetExpenses(budget, transactions, today) {
  const throughDate = today < budget.endDate ? today : budget.endDate;
  if (throughDate < budget.startDate) return "0.00";
  let total = 0n;
  for (const transaction of transactions) {
    if (transaction.userId !== budget.userId || transaction.type !== "EXPENSE")
      continue;
    if (
      transaction.transactionDate < budget.startDate ||
      transaction.transactionDate > throughDate
    )
      continue;
    if (
      budget.scope === "CATEGORY" &&
      transaction.categoryId !== budget.categoryId
    )
      continue;
    total += decimalToMinorUnits(transaction.amount);
  }
  return minorUnitsToDecimal(total);
}

export function budgetStatusMatches(progress, status) {
  if (!status) return true;
  if (status === "NOT_STARTED" || status === "COMPLETED")
    return progress.periodStatus === status;
  if (
    (status === "ON_TRACK" || status === "APPROACHING_LIMIT") &&
    progress.periodStatus !== "ACTIVE"
  )
    return false;
  return progress.spendingStatus === status;
}

export function isEligibleBudgetCategory(userId, categoryId, category) {
  return Boolean(
    category &&
    category.userId === userId &&
    category.id === categoryId &&
    category.type === "EXPENSE",
  );
}
