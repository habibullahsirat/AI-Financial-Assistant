import "server-only";

import { randomUUID } from "node:crypto";
import { Prisma, TransactionType } from "@/generated/prisma/client";
import { subtractMoney } from "@/lib/finance/money.mjs";
import {
  dateOnlyToDatabaseDate,
  getCurrentMonthRange,
} from "@/lib/finance/dates";
import { getPrismaClient } from "@/lib/prisma";
import {
  categoryDeletionBlock,
  categoryMatchesTransaction,
} from "@/lib/transactions/rules.mjs";
import {
  transactionOrderBy,
  transactionWhere,
  type TransactionListFilters,
} from "@/lib/transactions/query";

const DEFAULT_CATEGORIES = [
  { name: "Food & Dining", type: TransactionType.EXPENSE, color: "#b75e46" },
  { name: "Transportation", type: TransactionType.EXPENSE, color: "#5876a0" },
  { name: "Housing", type: TransactionType.EXPENSE, color: "#8266a7" },
  { name: "Utilities", type: TransactionType.EXPENSE, color: "#4c8290" },
  { name: "Healthcare", type: TransactionType.EXPENSE, color: "#55917a" },
  { name: "Shopping", type: TransactionType.EXPENSE, color: "#b37b35" },
  { name: "Education", type: TransactionType.EXPENSE, color: "#4c7191" },
  { name: "Entertainment", type: TransactionType.EXPENSE, color: "#9c6484" },
  { name: "Personal Care", type: TransactionType.EXPENSE, color: "#aa755e" },
  { name: "Travel", type: TransactionType.EXPENSE, color: "#477f8b" },
  { name: "Other Expenses", type: TransactionType.EXPENSE, color: "#75806e" },
  { name: "Salary", type: TransactionType.INCOME, color: "#398161" },
  { name: "Freelance", type: TransactionType.INCOME, color: "#517aa0" },
  { name: "Business", type: TransactionType.INCOME, color: "#6d8e4d" },
  { name: "Investments", type: TransactionType.INCOME, color: "#846ba7" },
  { name: "Gifts", type: TransactionType.INCOME, color: "#a96886" },
  { name: "Other Income", type: TransactionType.INCOME, color: "#727f65" },
] as const;

export function isReservedDefaultCategory(
  type: TransactionType,
  name: string,
): boolean {
  const normalizedName = name.trim().toLowerCase();
  return DEFAULT_CATEGORIES.some(
    (category) =>
      category.type === type && category.name.toLowerCase() === normalizedName,
  );
}

export async function ensureDefaultCategories(userId: string): Promise<void> {
  const prisma = getPrismaClient();
  const existing = await prisma.category.findMany({
    where: { userId, isDefault: true },
    select: { type: true, normalizedName: true },
  });
  const existingKeys = new Set(
    existing.map((category) => `${category.type}:${category.normalizedName}`),
  );
  const missing = DEFAULT_CATEGORIES.filter(
    (category) =>
      !existingKeys.has(`${category.type}:${category.name.toLowerCase()}`),
  );
  if (missing.length === 0) return;

  const now = new Date();
  const data = missing.map((category) => ({
    id: randomUUID(),
    userId,
    name: category.name,
    normalizedName: category.name.toLowerCase(),
    type: category.type,
    color: category.color,
    isDefault: true,
    createdAt: now,
    updatedAt: now,
  }));

  try {
    await prisma.category.createMany({ data, skipDuplicates: true });
  } catch (error) {
    console.error("FinTrack category initialization failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    throw new Error(
      "Categories are temporarily unavailable. Please try again.",
    );
  }
}

export async function listCategories(userId: string) {
  await ensureDefaultCategories(userId);
  return getPrismaClient().category.findMany({
    where: { userId },
    orderBy: [{ type: "asc" }, { isDefault: "desc" }, { name: "asc" }],
    include: { _count: { select: { transactions: true, budgets: true } } },
  });
}

export async function getCategoryForOwner(
  userId: string,
  categoryId: string,
  type: string,
) {
  const category = await getPrismaClient().category.findFirst({
    where: { id: categoryId, userId },
  });
  if (!categoryMatchesTransaction(userId, type, category)) return null;
  return category;
}

export async function createCategory(
  userId: string,
  input: {
    name: string;
    type: TransactionType;
    color: string;
  },
) {
  return getPrismaClient().category.create({
    data: {
      userId,
      name: input.name,
      normalizedName: input.name.toLowerCase(),
      type: input.type,
      color: input.color,
      isDefault: false,
    },
  });
}

export async function updateCategory(
  userId: string,
  categoryId: string,
  input: {
    name: string;
    color: string;
  },
) {
  const result = await getPrismaClient().category.updateMany({
    where: { id: categoryId, userId, isDefault: false },
    data: {
      name: input.name,
      normalizedName: input.name.toLowerCase(),
      color: input.color,
    },
  });
  return result.count;
}

export async function deleteCategory(
  userId: string,
  categoryId: string,
): Promise<string | null> {
  const prisma = getPrismaClient();
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
    select: {
      id: true,
      isDefault: true,
      _count: {
        select: { transactions: true, budgets: true, recurringRules: true },
      },
    },
  });
  if (!category) return "Category was not found.";

  const blocked = categoryDeletionBlock({
    isDefault: category.isDefault,
    transactionCount: category._count.transactions,
    budgetCount: category._count.budgets,
    recurringRuleCount: category._count.recurringRules,
  });
  if (blocked) return blocked;

  try {
    const result = await prisma.category.deleteMany({
      where: { id: categoryId, userId, isDefault: false },
    });
    if (result.count === 0) return "Category was not found.";
    return null;
  } catch {
    // The database RESTRICT foreign key closes the race with concurrent writes.
    return "This category is in use. Reassign or delete its transactions and budgets first.";
  }
}

export async function createTransaction(
  userId: string,
  input: {
    type: TransactionType;
    amount: string;
    categoryId: string;
    description: string;
    transactionDate: string;
    requestKey?: string;
  },
) {
  const prisma = getPrismaClient();
  if (input.requestKey) {
    const previous = await prisma.transaction.findFirst({
      where: { userId, requestKey: input.requestKey },
      select: { id: true },
    });
    if (previous) return previous;
  }
  try {
    return await prisma.transaction.create({
      data: {
        userId,
        ...(input.requestKey ? { requestKey: input.requestKey } : {}),
        categoryId: input.categoryId,
        type: input.type,
        amount: new Prisma.Decimal(input.amount),
        description: input.description,
        transactionDate: dateOnlyToDatabaseDate(input.transactionDate),
      },
      select: { id: true },
    });
  } catch (error) {
    if (
      input.requestKey &&
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    ) {
      const previous = await prisma.transaction.findFirst({
        where: { userId, requestKey: input.requestKey },
        select: { id: true },
      });
      if (previous) return previous;
    }
    throw error;
  }
}

export async function getTransactionForOwner(
  userId: string,
  transactionId: string,
) {
  return getPrismaClient().transaction.findFirst({
    where: { id: transactionId, userId },
    include: {
      category: { select: { id: true, name: true, type: true, color: true } },
    },
  });
}

export async function listTransactions(
  userId: string,
  filters: TransactionListFilters,
) {
  const prisma = getPrismaClient();
  const where = transactionWhere(userId, filters);
  const totalCount = await prisma.transaction.count({ where });
  const pageCount = Math.max(1, Math.ceil(totalCount / filters.pageSize));
  const page = Math.min(filters.page, pageCount);
  const rows = await prisma.transaction.findMany({
    where,
    orderBy: transactionOrderBy(filters),
    skip: (page - 1) * filters.pageSize,
    take: filters.pageSize,
    select: {
      id: true,
      type: true,
      amount: true,
      description: true,
      transactionDate: true,
      createdAt: true,
      category: { select: { id: true, name: true, color: true } },
    },
  });
  return { rows, totalCount, pageCount, page, pageSize: filters.pageSize };
}

export async function getDashboardSummary(userId: string) {
  const prisma = getPrismaClient();
  const month = getCurrentMonthRange();
  const baseWhere = {
    userId,
    transactionDate: {
      gte: dateOnlyToDatabaseDate(month.start),
      lte: dateOnlyToDatabaseDate(month.end),
    },
  };

  const [incomeAggregate, expenseAggregate, count, expenseGroups, recent] =
    await Promise.all([
      prisma.transaction.aggregate({
        where: { ...baseWhere, type: TransactionType.INCOME },
        _sum: { amount: true },
      }),
      prisma.transaction.aggregate({
        where: { ...baseWhere, type: TransactionType.EXPENSE },
        _sum: { amount: true },
      }),
      prisma.transaction.count({ where: baseWhere }),
      prisma.transaction.groupBy({
        by: ["categoryId"],
        where: { ...baseWhere, type: TransactionType.EXPENSE },
        _sum: { amount: true },
        orderBy: { categoryId: "asc" },
      }),
      prisma.transaction.findMany({
        where: { userId },
        orderBy: [
          { transactionDate: "desc" },
          { createdAt: "desc" },
          { id: "desc" },
        ],
        take: 5,
        select: {
          id: true,
          type: true,
          amount: true,
          description: true,
          transactionDate: true,
          category: { select: { name: true, color: true } },
        },
      }),
    ]);

  const income = incomeAggregate._sum.amount ?? new Prisma.Decimal(0);
  const expenses = expenseAggregate._sum.amount ?? new Prisma.Decimal(0);
  const expenseCategoryIds = expenseGroups.map((group) => group.categoryId);
  const categories = expenseCategoryIds.length
    ? await prisma.category.findMany({
        where: { userId, id: { in: expenseCategoryIds } },
        select: { id: true, name: true, color: true },
      })
    : [];
  const categoryMap = new Map(
    categories.map((category) => [category.id, category]),
  );

  return {
    period: month,
    income: income.toFixed(2),
    expenses: expenses.toFixed(2),
    net: subtractMoney(income.toFixed(2), expenses.toFixed(2)),
    count,
    categoryExpenses: expenseGroups.flatMap((group) => {
      const category = categoryMap.get(group.categoryId);
      return category && group._sum.amount
        ? [{ ...category, amount: group._sum.amount.toFixed(2) }]
        : [];
    }),
    recent: recent.map((transaction) => ({
      ...transaction,
      amount: transaction.amount.toFixed(2),
    })),
  };
}

export async function updateTransaction(
  userId: string,
  transactionId: string,
  input: {
    type: TransactionType;
    amount: string;
    categoryId: string;
    description: string;
    transactionDate: string;
  },
) {
  return getPrismaClient().$transaction(async (tx) => {
    const update = await tx.transaction.updateMany({
      where: { id: transactionId, userId },
      data: {
        type: input.type,
        amount: new Prisma.Decimal(input.amount),
        categoryId: input.categoryId,
        description: input.description,
        transactionDate: dateOnlyToDatabaseDate(input.transactionDate),
      },
    });
    return update.count;
  });
}

export async function deleteTransaction(userId: string, transactionId: string) {
  return getPrismaClient().$transaction(async (tx) => {
    const transaction = await tx.transaction.findFirst({
      where: { id: transactionId, userId },
      select: { recurringOccurrenceId: true },
    });
    if (!transaction) return 0;
    if (transaction.recurringOccurrenceId) {
      await tx.recurringOccurrence.updateMany({
        where: {
          id: transaction.recurringOccurrenceId,
          userId,
          status: "PROCESSED",
        },
        data: { status: "SCHEDULED", processedAt: null },
      });
    }
    return (
      await tx.transaction.deleteMany({ where: { id: transactionId, userId } })
    ).count;
  });
}
