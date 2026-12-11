import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { TransactionType } from "@/generated/prisma/client";
import { parseMoneyBound } from "@/lib/finance/money.mjs";
import {
  dateOnlyToUtcDate,
  isUuid,
  parseDateOnly,
} from "@/lib/transactions/rules.mjs";

const SORT_FIELDS = [
  "transactionDate",
  "amount",
  "createdAt",
  "description",
] as const;
type SortField = (typeof SORT_FIELDS)[number];
type CategoryOption = { id: string };

export type TransactionListFilters = {
  type?: TransactionType;
  categoryId?: string;
  startDate?: string;
  endDate?: string;
  minAmount?: string;
  maxAmount?: string;
  search?: string;
  page: number;
  pageSize: number;
  sort: SortField;
  direction: "asc" | "desc";
};

export type QueryParamRecord = Record<string, string | string[] | undefined>;

function one(params: QueryParamRecord, key: string): string | undefined {
  const value = params[key];
  return typeof value === "string" ? value : undefined;
}

function validPositiveInteger(
  value: string | undefined,
  fallback: number,
): number | null {
  if (!value) return fallback;
  if (!/^\d{1,7}$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
}

export function parseTransactionListFilters(
  params: QueryParamRecord,
  categories: CategoryOption[],
): { filters: TransactionListFilters; error: string | null } {
  const typeValue = one(params, "type");
  if (typeValue && typeValue !== "INCOME" && typeValue !== "EXPENSE") {
    return {
      filters: defaultFilters(),
      error: "Choose a valid transaction type.",
    };
  }

  const categoryId = one(params, "category");
  if (
    categoryId &&
    (!isUuid(categoryId) ||
      !categories.some((category) => category.id === categoryId))
  ) {
    return {
      filters: defaultFilters(),
      error: "Choose one of your own categories.",
    };
  }

  const startDate = one(params, "startDate");
  const endDate = one(params, "endDate");
  if (
    (startDate && !parseDateOnly(startDate)) ||
    (endDate && !parseDateOnly(endDate))
  ) {
    return {
      filters: defaultFilters(),
      error: "Enter valid start and end dates.",
    };
  }
  if (startDate && endDate && startDate > endDate) {
    return {
      filters: defaultFilters(),
      error: "Start date must be on or before end date.",
    };
  }

  const minRaw = one(params, "minAmount");
  const maxRaw = one(params, "maxAmount");
  const minAmount = minRaw ? parseMoneyBound(minRaw) : null;
  const maxAmount = maxRaw ? parseMoneyBound(maxRaw) : null;
  if ((minRaw && minAmount === null) || (maxRaw && maxAmount === null)) {
    return {
      filters: defaultFilters(),
      error: "Enter valid amounts with up to two decimal places.",
    };
  }
  if (
    minAmount &&
    maxAmount &&
    new Prisma.Decimal(minAmount).greaterThan(maxAmount)
  ) {
    return {
      filters: defaultFilters(),
      error: "Minimum amount must not exceed maximum amount.",
    };
  }

  const rawSearch = one(params, "q") ?? "";
  const search = rawSearch.trim();
  if (search.length > 100)
    return {
      filters: defaultFilters(),
      error: "Search must be 100 characters or fewer.",
    };

  const sortValue = one(params, "sort") ?? "transactionDate";
  if (!SORT_FIELDS.includes(sortValue as SortField)) {
    return { filters: defaultFilters(), error: "Choose a valid sort field." };
  }
  const directionValue = one(params, "direction") ?? "desc";
  if (directionValue !== "asc" && directionValue !== "desc") {
    return {
      filters: defaultFilters(),
      error: "Choose a valid sort direction.",
    };
  }

  const page = validPositiveInteger(one(params, "page"), 1);
  const requestedPageSize = validPositiveInteger(one(params, "pageSize"), 20);
  if (
    !page ||
    !requestedPageSize ||
    ![10, 20, 50].includes(requestedPageSize)
  ) {
    return {
      filters: defaultFilters(),
      error: "Choose a valid page and page size.",
    };
  }

  return {
    filters: {
      ...(typeValue ? { type: typeValue as TransactionType } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
      ...(minAmount ? { minAmount } : {}),
      ...(maxAmount ? { maxAmount } : {}),
      ...(search ? { search } : {}),
      page: Math.min(page, 100_000),
      pageSize: requestedPageSize,
      sort: sortValue as SortField,
      direction: directionValue,
    },
    error: null,
  };
}

function defaultFilters(): TransactionListFilters {
  return { page: 1, pageSize: 20, sort: "transactionDate", direction: "desc" };
}

export function transactionWhere(
  userId: string,
  filters: TransactionListFilters,
): Prisma.TransactionWhereInput {
  return {
    userId,
    ...(filters.type ? { type: filters.type } : {}),
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
    ...(filters.startDate || filters.endDate
      ? {
          transactionDate: {
            ...(filters.startDate
              ? { gte: dateOnlyToUtcDate(filters.startDate)! }
              : {}),
            ...(filters.endDate
              ? { lte: dateOnlyToUtcDate(filters.endDate)! }
              : {}),
          },
        }
      : {}),
    ...(filters.minAmount || filters.maxAmount
      ? {
          amount: {
            ...(filters.minAmount
              ? { gte: new Prisma.Decimal(filters.minAmount) }
              : {}),
            ...(filters.maxAmount
              ? { lte: new Prisma.Decimal(filters.maxAmount) }
              : {}),
          },
        }
      : {}),
    ...(filters.search
      ? {
          OR: [
            { description: { contains: filters.search, mode: "insensitive" } },
            {
              category: {
                is: { name: { contains: filters.search, mode: "insensitive" } },
              },
            },
          ],
        }
      : {}),
  };
}

export function transactionOrderBy(
  filters: TransactionListFilters,
): Prisma.TransactionOrderByWithRelationInput[] {
  return [
    { [filters.sort]: filters.direction },
    { transactionDate: "desc" },
    { createdAt: "desc" },
    { id: "desc" },
  ] as Prisma.TransactionOrderByWithRelationInput[];
}
