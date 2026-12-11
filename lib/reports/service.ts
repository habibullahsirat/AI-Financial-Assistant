import "server-only";
import { Prisma, TransactionType } from "@/generated/prisma/client";
import { dateOnlyToDatabaseDate, formatDateOnly } from "@/lib/finance/dates";
import { getPrismaClient } from "@/lib/prisma";
import {
  calculateCategoryAnalytics,
  compareMoney,
  summarizeMoney,
} from "./rules.mjs";
import type { ReportPeriod, ReportFilters } from "./validation";

const ZERO = "0.00";
const dec = (value: Prisma.Decimal | null | undefined) =>
  value?.toFixed(2) ?? ZERO;
type BucketRow = {
  bucket: Date;
  income: Prisma.Decimal;
  expenses: Prisma.Decimal;
  income_count: bigint;
  expense_count: bigint;
};
type GroupRow = {
  categoryId: string;
  _sum: { amount: Prisma.Decimal | null };
  _count: { _all: number };
};
type ReportCategory = {
  id: string;
  name: string;
  color: string;
  amount: string;
  count: number;
  share: string;
  average: string;
};

function transactionWhere(
  userId: string,
  period: ReportPeriod,
  filters: ReportFilters,
): Prisma.TransactionWhereInput {
  return {
    userId,
    transactionDate: {
      gte: dateOnlyToDatabaseDate(period.start),
      lte: dateOnlyToDatabaseDate(period.end),
    },
    ...(filters.type ? { type: filters.type as TransactionType } : {}),
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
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

function bucketSql(rangeDays: number) {
  return Prisma.raw(
    rangeDays <= 62 ? "'day'" : rangeDays <= 120 ? "'week'" : "'month'",
  );
}

async function series(
  userId: string,
  period: ReportPeriod,
  filters: ReportFilters,
): Promise<BucketRow[]> {
  const rangeDays =
    Math.floor(
      (new Date(`${period.end}T00:00:00.000Z`).getTime() -
        new Date(`${period.start}T00:00:00.000Z`).getTime()) /
        86_400_000,
    ) + 1;
  const grouping = bucketSql(rangeDays);
  const conditions: Prisma.Sql[] = [
    Prisma.sql`t.user_id = ${userId}::uuid`,
    Prisma.sql`t.transaction_date >= ${dateOnlyToDatabaseDate(period.start)}`,
    Prisma.sql`t.transaction_date <= ${dateOnlyToDatabaseDate(period.end)}`,
  ];
  if (filters.type)
    conditions.push(Prisma.sql`t.type = ${filters.type}::"TransactionType"`);
  if (filters.categoryId)
    conditions.push(Prisma.sql`t.category_id = ${filters.categoryId}::uuid`);
  if (filters.minAmount)
    conditions.push(
      Prisma.sql`t.amount >= ${new Prisma.Decimal(filters.minAmount)}`,
    );
  if (filters.maxAmount)
    conditions.push(
      Prisma.sql`t.amount <= ${new Prisma.Decimal(filters.maxAmount)}`,
    );
  if (filters.search)
    conditions.push(
      Prisma.sql`(t.description ILIKE ${`%${filters.search}%`} OR c.name ILIKE ${`%${filters.search}%`})`,
    );
  return getPrismaClient().$queryRaw<BucketRow[]>(Prisma.sql`
    SELECT date_trunc(${grouping}, t.transaction_date::timestamp)::date AS bucket,
      COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'INCOME'), 0)::numeric(14,2) AS income,
      COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'EXPENSE'), 0)::numeric(14,2) AS expenses,
      COUNT(*) FILTER (WHERE t.type = 'INCOME')::bigint AS income_count,
      COUNT(*) FILTER (WHERE t.type = 'EXPENSE')::bigint AS expense_count
    FROM public.transactions t JOIN public.categories c ON c.id = t.category_id AND c.user_id = t.user_id
    WHERE ${Prisma.join(conditions, " AND ")}
    GROUP BY bucket ORDER BY bucket ASC
  `);
}

function completeSeries(rows: BucketRow[], period: ReportPeriod): BucketRow[] {
  const start = new Date(`${period.start}T00:00:00.000Z`);
  const end = new Date(`${period.end}T00:00:00.000Z`);
  const days = Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
  const unit = days <= 62 ? "day" : days <= 120 ? "week" : "month";
  const key = (value: Date) => value.toISOString().slice(0, 10);
  const map = new Map(rows.map((row) => [key(row.bucket), row]));
  const result: BucketRow[] = [];
  if (unit === "day") {
    for (let d = start; d <= end; d = new Date(d.getTime() + 86_400_000))
      result.push(
        map.get(key(d)) ?? {
          bucket: new Date(d),
          income: new Prisma.Decimal(0),
          expenses: new Prisma.Decimal(0),
          income_count: BigInt(0),
          expense_count: BigInt(0),
        },
      );
  } else if (unit === "week") {
    const monday = new Date(start);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    for (let d = monday; d <= end; d = new Date(d.getTime() + 7 * 86_400_000))
      result.push(
        map.get(key(d)) ?? {
          bucket: new Date(d),
          income: new Prisma.Decimal(0),
          expenses: new Prisma.Decimal(0),
          income_count: BigInt(0),
          expense_count: BigInt(0),
        },
      );
  } else {
    let d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
    while (d <= end) {
      result.push(
        map.get(key(d)) ?? {
          bucket: new Date(d),
          income: new Prisma.Decimal(0),
          expenses: new Prisma.Decimal(0),
          income_count: BigInt(0),
          expense_count: BigInt(0),
        },
      );
      d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
    }
  }
  return result;
}

async function categories(
  userId: string,
  period: ReportPeriod,
  filters: ReportFilters,
  type: TransactionType,
) {
  if (filters.type && filters.type !== type) return [];
  const rows = (await getPrismaClient().transaction.groupBy({
    by: ["categoryId"],
    where: { ...transactionWhere(userId, period, filters), type },
    _sum: { amount: true },
    _count: { _all: true },
    orderBy: { categoryId: "asc" },
  })) as unknown as GroupRow[];
  const found = rows.length
    ? await getPrismaClient().category.findMany({
        where: { userId, id: { in: rows.map((row) => row.categoryId) } },
        select: { id: true, name: true, color: true },
      })
    : [];
  const categoryMap = new Map(found.map((category) => [category.id, category]));
  const mapped = rows.flatMap((row) => {
    const category = categoryMap.get(row.categoryId);
    return category
      ? [
          {
            id: category.id,
            name: category.name,
            color: category.color,
            amount: dec(row._sum.amount),
            count: row._count._all,
          },
        ]
      : [];
  });
  return mapped;
}

async function budgetComparisons(
  userId: string,
  period: ReportPeriod,
  filters: ReportFilters,
) {
  if (filters.type === "INCOME" || filters.categoryType === "INCOME") return [];
  const conditions: Prisma.Sql[] = [
    Prisma.sql`b.user_id = ${userId}::uuid`,
    Prisma.sql`b.start_date <= ${dateOnlyToDatabaseDate(period.end)}`,
    Prisma.sql`b.end_date >= ${dateOnlyToDatabaseDate(period.start)}`,
  ];
  if (filters.categoryId)
    conditions.push(
      Prisma.sql`(b.scope = 'OVERALL' OR b.category_id = ${filters.categoryId}::uuid)`,
    );
  const txFilters: Prisma.Sql[] = [
    Prisma.sql`t.user_id = b.user_id`,
    Prisma.sql`t.type = 'EXPENSE'`,
    Prisma.sql`t.transaction_date >= GREATEST(b.start_date, ${dateOnlyToDatabaseDate(period.start)})`,
    Prisma.sql`t.transaction_date <= LEAST(b.end_date, ${dateOnlyToDatabaseDate(period.end)})`,
    Prisma.sql`(b.scope = 'OVERALL' OR t.category_id = b.category_id)`,
  ];
  if (filters.categoryId)
    txFilters.push(Prisma.sql`t.category_id = ${filters.categoryId}::uuid`);
  if (filters.minAmount)
    txFilters.push(
      Prisma.sql`t.amount >= ${new Prisma.Decimal(filters.minAmount)}`,
    );
  if (filters.maxAmount)
    txFilters.push(
      Prisma.sql`t.amount <= ${new Prisma.Decimal(filters.maxAmount)}`,
    );
  if (filters.search)
    txFilters.push(
      Prisma.sql`(t.description ILIKE ${`%${filters.search}%`} OR c.name ILIKE ${`%${filters.search}%`})`,
    );
  const rows = await getPrismaClient().$queryRaw<
    Array<{
      id: string;
      name: string;
      scope: string;
      category_name: string | null;
      start_date: Date;
      end_date: Date;
      amount: Prisma.Decimal;
      actual: Prisma.Decimal;
    }>
  >(Prisma.sql`
    SELECT b.id, b.name, b.scope::text AS scope, c.name AS category_name, b.start_date, b.end_date, b.amount,
      COALESCE(SUM(t.amount), 0)::numeric(14,2) AS actual
    FROM public.budgets b LEFT JOIN public.categories c ON c.id = b.category_id AND c.user_id = b.user_id
    LEFT JOIN public.transactions t ON ${Prisma.join(txFilters, " AND ")}
    WHERE ${Prisma.join(conditions, " AND ")}
    GROUP BY b.id, c.name ORDER BY b.start_date DESC, b.id ASC LIMIT 50
  `);
  return rows.map((row) => {
    const amount = dec(row.amount);
    const actual = dec(row.actual);
    const remaining = new Prisma.Decimal(amount).minus(actual).toFixed(2);
    const utilization = new Prisma.Decimal(amount).isZero()
      ? null
      : new Prisma.Decimal(actual)
          .dividedBy(amount)
          .mul(100)
          .toDecimalPlaces(1)
          .toFixed(1);
    return {
      id: row.id,
      name: row.name,
      scope: row.scope,
      category: row.category_name,
      startDate: formatDateOnly(row.start_date),
      endDate: formatDateOnly(row.end_date),
      amount,
      actual,
      remaining,
      utilization,
      over: new Prisma.Decimal(actual).greaterThan(amount)
        ? new Prisma.Decimal(actual).minus(amount).toFixed(2)
        : ZERO,
    };
  });
}

export async function getFinancialReport(
  userId: string,
  period: ReportPeriod,
  comparisonPeriod: ReportPeriod,
  filters: ReportFilters,
) {
  const prisma = getPrismaClient();
  const currentWhere = transactionWhere(userId, period, filters);
  const compareWhere = transactionWhere(userId, comparisonPeriod, filters);
  const [
    summaryRows,
    previousRows,
    expenseGroups,
    incomeGroups,
    trends,
    largestExpense,
    budgets,
  ] = await Promise.all([
    prisma.transaction.groupBy({
      by: ["type"],
      where: currentWhere,
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.transaction.groupBy({
      by: ["type"],
      where: compareWhere,
      _sum: { amount: true },
      _count: { _all: true },
    }),
    categories(userId, period, filters, TransactionType.EXPENSE),
    categories(userId, period, filters, TransactionType.INCOME),
    series(userId, period, filters),
    filters.type === "INCOME"
      ? null
      : prisma.transaction.findFirst({
          where: { ...currentWhere, type: TransactionType.EXPENSE },
          orderBy: [
            { amount: "desc" },
            { transactionDate: "desc" },
            { id: "asc" },
          ],
          select: {
            id: true,
            description: true,
            amount: true,
            transactionDate: true,
            category: { select: { name: true } },
          },
        }),
    budgetComparisons(userId, period, filters),
  ]);
  const get = (rows: typeof summaryRows, type: TransactionType) =>
    rows.find((row) => row.type === type);
  const income = dec(get(summaryRows, TransactionType.INCOME)?._sum.amount);
  const expenses = dec(get(summaryRows, TransactionType.EXPENSE)?._sum.amount);
  const prevIncome = dec(
    get(previousRows, TransactionType.INCOME)?._sum.amount,
  );
  const prevExpenses = dec(
    get(previousRows, TransactionType.EXPENSE)?._sum.amount,
  );
  const net = new Prisma.Decimal(income).minus(expenses).toFixed(2);
  const prevNet = new Prisma.Decimal(prevIncome).minus(prevExpenses).toFixed(2);
  const dayCount =
    Math.floor(
      (new Date(`${period.end}T00:00:00.000Z`).getTime() -
        new Date(`${period.start}T00:00:00.000Z`).getTime()) /
        86_400_000,
    ) + 1;
  const expenseMetrics = calculateCategoryAnalytics(
    expenseGroups,
    expenses,
  ) as ReportCategory[];
  const incomeMetrics = calculateCategoryAnalytics(
    incomeGroups,
    income,
  ) as ReportCategory[];
  const previousCategories = await categories(
    userId,
    comparisonPeriod,
    filters,
    TransactionType.EXPENSE,
  );
  const previousById = new Map(
    previousCategories.map((item) => [item.id, item]),
  );
  const comparedCategories = expenseMetrics.map((item: ReportCategory) => ({
    ...item,
    change: compareMoney(
      item.amount,
      previousById.get(item.id)?.amount ?? ZERO,
    ),
  }));
  const expenseCount =
    get(summaryRows, TransactionType.EXPENSE)?._count._all ?? 0;
  const incomeCount =
    get(summaryRows, TransactionType.INCOME)?._count._all ?? 0;
  const trendRows = completeSeries(trends, period);
  const monthRows = trendRows.filter((row) =>
    formatDateOnly(row.bucket).endsWith("-01"),
  );
  const highestMonth = monthRows.reduce<BucketRow | null>(
    (best, row) =>
      !best || row.expenses.greaterThan(best.expenses) ? row : best,
    null,
  );
  const lowestMonth = monthRows.reduce<BucketRow | null>(
    (best, row) => (!best || row.expenses.lessThan(best.expenses) ? row : best),
    null,
  );
  const monthCount = monthRows.length;
  return {
    period,
    comparisonPeriod,
    dayCount,
    totals: summarizeMoney({
      income,
      expenses,
      incomeCount,
      expenseCount,
      dayCount,
    }),
    previous: {
      income: prevIncome,
      expenses: prevExpenses,
      net: prevNet,
      incomeCount: get(previousRows, TransactionType.INCOME)?._count._all ?? 0,
      expenseCount:
        get(previousRows, TransactionType.EXPENSE)?._count._all ?? 0,
    },
    changes: {
      income: compareMoney(income, prevIncome),
      expenses: compareMoney(expenses, prevExpenses),
      net: compareMoney(net, prevNet),
    },
    categories: comparedCategories.sort((a, b) =>
      new Prisma.Decimal(b.amount).comparedTo(a.amount),
    ),
    incomeCategories: incomeMetrics.sort((a, b) =>
      new Prisma.Decimal(b.amount).comparedTo(a.amount),
    ),
    trends: trendRows.map((row) => ({
      date: formatDateOnly(row.bucket),
      income: dec(row.income),
      expenses: dec(row.expenses),
      incomeCount: Number(row.income_count),
      expenseCount: Number(row.expense_count),
    })),
    monthlyAnalysis:
      monthCount >= 2 && new Prisma.Decimal(expenses).greaterThan(0)
        ? {
            averageExpenses: new Prisma.Decimal(expenses)
              .dividedBy(monthCount)
              .toDecimalPlaces(2)
              .toFixed(2),
            highest: highestMonth
              ? {
                  date: formatDateOnly(highestMonth.bucket),
                  amount: dec(highestMonth.expenses),
                }
              : null,
            lowest: lowestMonth
              ? {
                  date: formatDateOnly(lowestMonth.bucket),
                  amount: dec(lowestMonth.expenses),
                }
              : null,
            months: monthCount,
          }
        : null,
    largestExpense: largestExpense
      ? {
          id: largestExpense.id,
          description: largestExpense.description,
          amount: largestExpense.amount.toFixed(2),
          date: formatDateOnly(largestExpense.transactionDate),
          category: largestExpense.category.name,
        }
      : null,
    budgets,
  };
}

export async function listReportTransactions(
  userId: string,
  period: ReportPeriod,
  filters: ReportFilters,
  take = 50,
) {
  return getPrismaClient().transaction.findMany({
    where: transactionWhere(userId, period, filters),
    orderBy: [
      { transactionDate: "desc" },
      { createdAt: "desc" },
      { id: "desc" },
    ],
    take,
    select: {
      id: true,
      type: true,
      amount: true,
      description: true,
      transactionDate: true,
      category: { select: { name: true } },
    },
  });
}

export async function getAllReportTransactions(
  userId: string,
  period: ReportPeriod,
  filters: ReportFilters,
) {
  const prisma = getPrismaClient();
  const where = transactionWhere(userId, period, filters);
  const total = await prisma.transaction.count({ where });
  const cap = 100_000;
  if (total > cap) throw new Error("EXPORT_LIMIT");
  const results = [];
  for (let skip = 0; skip < total; skip += 1000) {
    const batch = await prisma.transaction.findMany({
      where,
      orderBy: [
        { transactionDate: "asc" },
        { createdAt: "asc" },
        { id: "asc" },
      ],
      skip,
      take: Math.min(1000, total - skip),
      select: {
        type: true,
        amount: true,
        description: true,
        transactionDate: true,
        category: { select: { name: true } },
      },
    });
    results.push(...batch);
  }
  return results;
}
