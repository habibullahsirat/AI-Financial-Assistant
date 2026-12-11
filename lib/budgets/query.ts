import "server-only";

import {
  BudgetPeriodType,
  BudgetScope,
  Prisma,
} from "@/generated/prisma/client";
import { isUuid, parseDateOnly } from "@/lib/transactions/rules.mjs";
import { monthPeriod } from "@/lib/budgets/rules.mjs";

export type BudgetListFilters = {
  scope?: BudgetScope;
  periodType?: BudgetPeriodType;
  categoryId?: string;
  month?: string;
  status?:
    | "NOT_STARTED"
    | "ON_TRACK"
    | "APPROACHING_LIMIT"
    | "EXCEEDED"
    | "COMPLETED";
  search?: string;
  startDate?: string;
  endDate?: string;
  sort: "startDate" | "name" | "amount";
  direction: "asc" | "desc";
  page: number;
  pageSize: number;
};

export type BudgetQueryParams = Record<string, string | string[] | undefined>;

function one(params: BudgetQueryParams, key: string) {
  return typeof params[key] === "string" ? (params[key] as string) : undefined;
}

export function parseBudgetListFilters(params: BudgetQueryParams) {
  const scopeValue = one(params, "scope");
  if (scopeValue && scopeValue !== "OVERALL" && scopeValue !== "CATEGORY")
    return { filters: defaultFilters(), error: "Choose a valid budget scope." };
  const periodValue = one(params, "periodType");
  if (periodValue && periodValue !== "MONTHLY" && periodValue !== "CUSTOM")
    return {
      filters: defaultFilters(),
      error: "Choose a valid budget period.",
    };
  const categoryId = one(params, "category");
  if (categoryId && !isUuid(categoryId))
    return { filters: defaultFilters(), error: "Choose a valid category." };
  const month = one(params, "month");
  if (month && !monthPeriod(month))
    return { filters: defaultFilters(), error: "Choose a valid month." };
  const startDate = one(params, "startDate");
  const endDate = one(params, "endDate");
  if (
    (startDate && !parseDateOnly(startDate)) ||
    (endDate && !parseDateOnly(endDate))
  )
    return { filters: defaultFilters(), error: "Enter valid date boundaries." };
  if (startDate && endDate && startDate > endDate)
    return {
      filters: defaultFilters(),
      error: "Start date must be on or before end date.",
    };
  const status = one(params, "status");
  const validStatuses = [
    "NOT_STARTED",
    "ON_TRACK",
    "APPROACHING_LIMIT",
    "EXCEEDED",
    "COMPLETED",
  ];
  if (status && !validStatuses.includes(status))
    return {
      filters: defaultFilters(),
      error: "Choose a valid budget status.",
    };
  const search = (one(params, "q") ?? "").trim();
  if (search.length > 100)
    return {
      filters: defaultFilters(),
      error: "Search must be 100 characters or fewer.",
    };
  const sort = one(params, "sort") ?? "startDate";
  if (
    !(["startDate", "name", "amount"] as const).includes(
      sort as "startDate" | "name" | "amount",
    )
  )
    return { filters: defaultFilters(), error: "Choose a valid sort field." };
  const direction = one(params, "direction") ?? "desc";
  if (direction !== "asc" && direction !== "desc")
    return {
      filters: defaultFilters(),
      error: "Choose a valid sort direction.",
    };
  const pageText = one(params, "page") ?? "1";
  const pageSizeText = one(params, "pageSize") ?? "10";
  if (!/^\d{1,6}$/.test(pageText) || !/^\d{1,2}$/.test(pageSizeText))
    return {
      filters: defaultFilters(),
      error: "Choose a valid page and page size.",
    };
  const page = Number(pageText);
  const pageSize = Number(pageSizeText);
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    ![10, 20, 50].includes(pageSize)
  )
    return {
      filters: defaultFilters(),
      error: "Choose a valid page and page size.",
    };

  return {
    filters: {
      ...(scopeValue ? { scope: scopeValue as BudgetScope } : {}),
      ...(periodValue ? { periodType: periodValue as BudgetPeriodType } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(month ? { month } : {}),
      ...(status ? { status: status as BudgetListFilters["status"] } : {}),
      ...(search ? { search } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
      sort: sort as BudgetListFilters["sort"],
      direction,
      page: Math.min(page, 100_000),
      pageSize,
    } satisfies BudgetListFilters,
    error: null,
  };
}

function defaultFilters(): BudgetListFilters {
  return { sort: "startDate", direction: "desc", page: 1, pageSize: 10 };
}

export function budgetListSql(
  userId: string,
  filters: BudgetListFilters,
  today: string,
  countOnly = false,
) {
  const conditions: Prisma.Sql[] = [Prisma.sql`b.user_id = ${userId}::uuid`];
  if (filters.scope)
    conditions.push(Prisma.sql`b.scope = ${filters.scope}::"BudgetScope"`);
  if (filters.periodType)
    conditions.push(
      Prisma.sql`b.period_type = ${filters.periodType}::"BudgetPeriodType"`,
    );
  if (filters.categoryId)
    conditions.push(Prisma.sql`b.category_id = ${filters.categoryId}::uuid`);
  if (filters.month) {
    const period = monthPeriod(filters.month)!;
    conditions.push(
      Prisma.sql`b.period_type = 'MONTHLY'::"BudgetPeriodType" AND b.start_date = ${period.startDate}::date`,
    );
  }
  if (filters.startDate)
    conditions.push(Prisma.sql`b.end_date >= ${filters.startDate}::date`);
  if (filters.endDate)
    conditions.push(Prisma.sql`b.start_date <= ${filters.endDate}::date`);
  if (filters.search)
    conditions.push(
      Prisma.sql`b.name ILIKE ${`%${filters.search.replace(/[\\%_]/g, "\\$&")}%`}`,
    );

  const from = Prisma.sql`FROM public.budgets b LEFT JOIN public.categories c ON c.user_id = b.user_id AND c.id = b.category_id LEFT JOIN public.transactions t ON t.user_id = b.user_id AND t.type = 'EXPENSE'::"TransactionType" AND t.transaction_date >= b.start_date AND t.transaction_date <= LEAST(b.end_date, ${today}::date) AND (b.scope = 'OVERALL'::"BudgetScope" OR t.category_id = b.category_id)`;
  const where = Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}`;
  const having = filters.status
    ? Prisma.sql`HAVING ${statusPredicate(filters.status, today)}`
    : Prisma.empty;
  const grouped = Prisma.sql`SELECT b.id FROM public.budgets b LEFT JOIN public.transactions t ON t.user_id = b.user_id AND t.type = 'EXPENSE'::"TransactionType" AND t.transaction_date >= b.start_date AND t.transaction_date <= LEAST(b.end_date, ${today}::date) AND (b.scope = 'OVERALL'::"BudgetScope" OR t.category_id = b.category_id) ${where} GROUP BY b.id ${having}`;
  if (countOnly)
    return Prisma.sql`SELECT COUNT(*)::int AS count FROM (${grouped}) matching`;

  const sortColumns = {
    startDate: Prisma.raw("b.start_date"),
    name: Prisma.raw("b.name"),
    amount: Prisma.raw("b.amount"),
  };
  const sortDirection =
    filters.direction === "asc" ? Prisma.raw("ASC") : Prisma.raw("DESC");
  return Prisma.sql`SELECT b.id, b.user_id AS "userId", b.name, b.scope, b.category_id AS "categoryId", b.period_type AS "periodType", b.start_date AS "startDate", b.end_date AS "endDate", b.amount, b.created_at AS "createdAt", b.updated_at AS "updatedAt", c.name AS "categoryName", c.color AS "categoryColor", COALESCE(SUM(t.amount), 0)::numeric AS spent ${from} ${where} GROUP BY b.id, c.id ${having} ORDER BY ${sortColumns[filters.sort]} ${sortDirection}, b.id DESC LIMIT ${filters.pageSize} OFFSET ${(filters.page - 1) * filters.pageSize}`;
}

function statusPredicate(
  status: NonNullable<BudgetListFilters["status"]>,
  today: string,
) {
  const spent = Prisma.sql`COALESCE(SUM(t.amount), 0)`;
  if (status === "NOT_STARTED")
    return Prisma.sql`MIN(b.start_date) > ${today}::date`;
  if (status === "COMPLETED")
    return Prisma.sql`MAX(b.end_date) < ${today}::date`;
  if (status === "EXCEEDED") return Prisma.sql`${spent} > MAX(b.amount)`;
  if (status === "APPROACHING_LIMIT")
    return Prisma.sql`MIN(b.start_date) <= ${today}::date AND MAX(b.end_date) >= ${today}::date AND ${spent} * 100 >= MAX(b.amount) * 80 AND ${spent} <= MAX(b.amount)`;
  return Prisma.sql`MIN(b.start_date) <= ${today}::date AND MAX(b.end_date) >= ${today}::date AND ${spent} * 100 < MAX(b.amount) * 80`;
}
