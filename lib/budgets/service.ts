import "server-only";

import {
  BudgetPeriodType,
  BudgetScope,
  Prisma,
  TransactionType,
} from "@/generated/prisma/client";
import { calculateBudgetProgress } from "@/lib/budgets/rules.mjs";
import { budgetListSql, type BudgetListFilters } from "@/lib/budgets/query";
import { formatDateOnly } from "@/lib/finance/dates";
import { getPrismaClient } from "@/lib/prisma";

type BudgetRow = {
  id: string;
  userId: string;
  name: string;
  scope: BudgetScope;
  categoryId: string | null;
  periodType: BudgetPeriodType;
  startDate: Date;
  endDate: Date;
  amount: Prisma.Decimal;
  createdAt: Date;
  updatedAt: Date;
  categoryName: string | null;
  categoryColor: string | null;
  spent: Prisma.Decimal | string | number;
};

function presentBudget(row: BudgetRow, today: string) {
  const startDate = formatDateOnly(row.startDate);
  const endDate = formatDateOnly(row.endDate);
  const amount = row.amount.toFixed(2);
  const progress = calculateBudgetProgress({
    amount,
    spent: new Prisma.Decimal(String(row.spent)).toFixed(2),
    startDate,
    endDate,
    today,
  });
  return {
    ...row,
    startDate,
    endDate,
    amount,
    category: row.categoryId
      ? {
          id: row.categoryId,
          name: row.categoryName ?? "Category unavailable",
          color: row.categoryColor ?? "#27684f",
        }
      : null,
    ...progress,
  };
}

export async function listBudgets(
  userId: string,
  filters: BudgetListFilters,
  today: string,
) {
  const prisma = getPrismaClient();
  const countRows = await prisma.$queryRaw<Array<{ count: number }>>(
    budgetListSql(userId, filters, today, true),
  );
  const totalCount = countRows[0]?.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(totalCount / filters.pageSize));
  const page = Math.min(filters.page, pageCount);
  const rows = await prisma.$queryRaw<BudgetRow[]>(
    budgetListSql(userId, { ...filters, page }, today),
  );
  return {
    rows: rows.map((row) => presentBudget(row, today)),
    totalCount,
    pageCount,
    page,
    pageSize: filters.pageSize,
  };
}

export async function listCurrentBudgets(userId: string, today: string) {
  return listBudgets(
    userId,
    {
      startDate: today,
      endDate: today,
      sort: "startDate",
      direction: "desc",
      page: 1,
      pageSize: 50,
    },
    today,
  );
}

export async function getBudgetForOwner(userId: string, budgetId: string) {
  return getPrismaClient().budget.findFirst({
    where: { userId, id: budgetId },
    include: { category: { select: { id: true, name: true, color: true } } },
  });
}

export async function getBudgetDetail(
  userId: string,
  budgetId: string,
  today: string,
) {
  const prisma = getPrismaClient();
  const budget = await getBudgetForOwner(userId, budgetId);
  if (!budget) return null;
  const todayDate = new Date(`${today}T00:00:00.000Z`);
  const spendingEnd = budget.endDate < todayDate ? budget.endDate : todayDate;
  const [aggregate, transactions] = await Promise.all([
    prisma.transaction.aggregate({
      where: {
        userId,
        type: TransactionType.EXPENSE,
        transactionDate: { gte: budget.startDate, lte: spendingEnd },
        ...(budget.scope === BudgetScope.CATEGORY && budget.categoryId
          ? { categoryId: budget.categoryId }
          : {}),
      },
      _sum: { amount: true },
    }),
    prisma.transaction.findMany({
      where: {
        userId,
        type: TransactionType.EXPENSE,
        transactionDate: { gte: budget.startDate, lte: spendingEnd },
        ...(budget.scope === BudgetScope.CATEGORY && budget.categoryId
          ? { categoryId: budget.categoryId }
          : {}),
      },
      orderBy: [
        { transactionDate: "desc" },
        { createdAt: "desc" },
        { id: "desc" },
      ],
      take: 50,
      select: {
        id: true,
        description: true,
        amount: true,
        transactionDate: true,
        category: { select: { name: true, color: true } },
      },
    }),
  ]);
  const startDate = formatDateOnly(budget.startDate);
  const endDate = formatDateOnly(budget.endDate);
  const amount = budget.amount.toFixed(2);
  const spent = (aggregate._sum.amount ?? new Prisma.Decimal(0)).toFixed(2);
  return {
    ...budget,
    startDate,
    endDate,
    amount,
    ...calculateBudgetProgress({ amount, spent, startDate, endDate, today }),
    transactions: transactions.map((transaction) => ({
      ...transaction,
      amount: transaction.amount.toFixed(2),
    })),
  };
}

export async function createBudget(
  userId: string,
  value: {
    name: string;
    scope: BudgetScope;
    categoryId: string | null;
    periodType: BudgetPeriodType;
    startDate: string;
    endDate: string;
    amount: string;
  },
) {
  return getPrismaClient().budget.create({
    data: {
      userId,
      name: value.name,
      scope: value.scope,
      categoryId: value.categoryId,
      periodType: value.periodType,
      startDate: new Date(`${value.startDate}T00:00:00.000Z`),
      endDate: new Date(`${value.endDate}T00:00:00.000Z`),
      amount: new Prisma.Decimal(value.amount),
    },
    select: { id: true },
  });
}

export async function updateBudget(
  userId: string,
  budgetId: string,
  value: {
    name: string;
    periodType: BudgetPeriodType;
    startDate: string;
    endDate: string;
    amount: string;
  },
) {
  return getPrismaClient().budget.updateMany({
    where: { id: budgetId, userId },
    data: {
      name: value.name,
      periodType: value.periodType,
      startDate: new Date(`${value.startDate}T00:00:00.000Z`),
      endDate: new Date(`${value.endDate}T00:00:00.000Z`),
      amount: new Prisma.Decimal(value.amount),
    },
  });
}

export async function deleteBudget(userId: string, budgetId: string) {
  return getPrismaClient().budget.deleteMany({
    where: { id: budgetId, userId },
  });
}
