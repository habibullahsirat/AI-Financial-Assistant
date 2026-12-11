import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { formatDateOnly } from "@/lib/finance/dates";
import { getPrismaClient } from "@/lib/prisma";
import {
  EXPORT_DATASETS,
  tableCsv,
  versionedExportEnvelope,
} from "./rules.mjs";

const JSON_EXPORT_ROW_LIMIT = 50_000;
const CSV_EXPORT_ROW_LIMIT = 100_000;
const csvDate = (value: Date | null) => (value ? formatDateOnly(value) : "");
const csvTime = (value: Date | null) => value?.toISOString() ?? "";
type Dataset = (typeof EXPORT_DATASETS)[number];

async function loadSnapshot(userId: string, onlyDataset?: Dataset) {
  return getPrismaClient().$transaction(
    async (tx) => {
      const [
        categoryCount,
        transactionCount,
        budgetCount,
        ruleCount,
        occurrenceCount,
        goalCount,
        activityCount,
      ] = await Promise.all([
        tx.category.count({ where: { userId } }),
        tx.transaction.count({ where: { userId } }),
        tx.budget.count({ where: { userId } }),
        tx.recurringRule.count({ where: { userId } }),
        tx.recurringOccurrence.count({ where: { userId } }),
        tx.savingsGoal.count({ where: { userId } }),
        tx.savingsGoalActivity.count({ where: { userId } }),
      ]);
      const counts = {
        categories: categoryCount,
        transactions: transactionCount,
        budgets: budgetCount,
        "recurring-rules": ruleCount,
        "recurring-occurrences": occurrenceCount,
        "savings-goals": goalCount,
        "savings-goal-activities": activityCount,
      };
      const total = onlyDataset
        ? counts[onlyDataset]
        : Object.values(counts).reduce((sum, count) => sum + count, 0);
      if (total > (onlyDataset ? CSV_EXPORT_ROW_LIMIT : JSON_EXPORT_ROW_LIMIT))
        throw new Error("EXPORT_LIMIT");
      const include = (dataset: Dataset) =>
        !onlyDataset || onlyDataset === dataset;
      const [
        profile,
        categories,
        transactions,
        budgets,
        recurringRules,
        recurringOccurrences,
        savingsGoals,
        savingsGoalActivities,
      ] = await Promise.all([
        onlyDataset
          ? Promise.resolve(null)
          : tx.profile.findUnique({
              where: { id: userId },
              select: { fullName: true, createdAt: true, updatedAt: true },
            }),
        include("categories")
          ? tx.category.findMany({
              where: { userId },
              orderBy: [{ type: "asc" }, { name: "asc" }],
              select: {
                id: true,
                name: true,
                normalizedName: true,
                type: true,
                color: true,
                isDefault: true,
                createdAt: true,
                updatedAt: true,
              },
            })
          : Promise.resolve([]),
        include("transactions")
          ? tx.transaction.findMany({
              where: { userId },
              orderBy: [
                { transactionDate: "asc" },
                { createdAt: "asc" },
                { id: "asc" },
              ],
              select: {
                id: true,
                categoryId: true,
                category: { select: { name: true } },
                type: true,
                amount: true,
                description: true,
                transactionDate: true,
                recurringOccurrenceId: true,
                createdAt: true,
                updatedAt: true,
              },
            })
          : Promise.resolve([]),
        include("budgets")
          ? tx.budget.findMany({
              where: { userId },
              orderBy: [{ startDate: "asc" }, { id: "asc" }],
              select: {
                id: true,
                name: true,
                scope: true,
                categoryId: true,
                periodType: true,
                startDate: true,
                endDate: true,
                amount: true,
                createdAt: true,
                updatedAt: true,
              },
            })
          : Promise.resolve([]),
        include("recurring-rules")
          ? tx.recurringRule.findMany({
              where: { userId },
              orderBy: [{ createdAt: "asc" }, { id: "asc" }],
              select: {
                id: true,
                name: true,
                type: true,
                amount: true,
                categoryId: true,
                frequency: true,
                interval: true,
                startDate: true,
                endDate: true,
                maxOccurrences: true,
                weeklyDay: true,
                monthlyDay: true,
                endOfMonth: true,
                status: true,
                nextOccurrenceDate: true,
                createdAt: true,
                updatedAt: true,
              },
            })
          : Promise.resolve([]),
        include("recurring-occurrences")
          ? tx.recurringOccurrence.findMany({
              where: { userId },
              orderBy: [{ scheduledDate: "asc" }, { id: "asc" }],
              select: {
                id: true,
                recurringRuleId: true,
                scheduledDate: true,
                status: true,
                processedAt: true,
                createdAt: true,
                updatedAt: true,
                transaction: { select: { id: true } },
              },
            })
          : Promise.resolve([]),
        include("savings-goals")
          ? tx.savingsGoal.findMany({
              where: { userId },
              orderBy: [{ createdAt: "asc" }, { id: "asc" }],
              select: {
                id: true,
                name: true,
                description: true,
                targetAmount: true,
                targetDate: true,
                status: true,
                completedAt: true,
                cancelledAt: true,
                createdAt: true,
                updatedAt: true,
              },
            })
          : Promise.resolve([]),
        include("savings-goal-activities")
          ? tx.savingsGoalActivity.findMany({
              where: { userId },
              orderBy: [
                { activityDate: "asc" },
                { createdAt: "asc" },
                { id: "asc" },
              ],
              select: {
                id: true,
                goalId: true,
                type: true,
                amount: true,
                activityDate: true,
                note: true,
                createdAt: true,
              },
            })
          : Promise.resolve([]),
      ]);
      return {
        profile: profile
          ? {
              fullName: profile.fullName,
              createdAt: profile.createdAt.toISOString(),
              updatedAt: profile.updatedAt.toISOString(),
            }
          : null,
        categories: categories.map((x) => ({
          ...x,
          createdAt: x.createdAt.toISOString(),
          updatedAt: x.updatedAt.toISOString(),
        })),
        transactions: transactions.map((x) => ({
          id: x.id,
          categoryId: x.categoryId,
          categoryName: x.category.name,
          type: x.type,
          amount: x.amount.toFixed(2),
          description: x.description,
          transactionDate: formatDateOnly(x.transactionDate),
          recurringOccurrenceId: x.recurringOccurrenceId,
          createdAt: x.createdAt.toISOString(),
          updatedAt: x.updatedAt.toISOString(),
        })),
        budgets: budgets.map((x) => ({
          ...x,
          startDate: formatDateOnly(x.startDate),
          endDate: formatDateOnly(x.endDate),
          amount: x.amount.toFixed(2),
          createdAt: x.createdAt.toISOString(),
          updatedAt: x.updatedAt.toISOString(),
        })),
        recurringRules: recurringRules.map((x) => ({
          ...x,
          amount: x.amount.toFixed(2),
          startDate: formatDateOnly(x.startDate),
          endDate: csvDate(x.endDate),
          nextOccurrenceDate: csvDate(x.nextOccurrenceDate),
          createdAt: x.createdAt.toISOString(),
          updatedAt: x.updatedAt.toISOString(),
        })),
        recurringOccurrences: recurringOccurrences.map((x) => ({
          id: x.id,
          recurringRuleId: x.recurringRuleId,
          scheduledDate: formatDateOnly(x.scheduledDate),
          status: x.status,
          processedAt: csvTime(x.processedAt),
          transactionId: x.transaction?.id ?? null,
          createdAt: x.createdAt.toISOString(),
          updatedAt: x.updatedAt.toISOString(),
        })),
        savingsGoals: savingsGoals.map((x) => ({
          ...x,
          targetAmount: x.targetAmount.toFixed(2),
          targetDate: csvDate(x.targetDate),
          completedAt: csvTime(x.completedAt),
          cancelledAt: csvTime(x.cancelledAt),
          createdAt: x.createdAt.toISOString(),
          updatedAt: x.updatedAt.toISOString(),
        })),
        savingsGoalActivities: savingsGoalActivities.map((x) => ({
          ...x,
          amount: x.amount.toFixed(2),
          activityDate: formatDateOnly(x.activityDate),
          createdAt: x.createdAt.toISOString(),
        })),
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      timeout: 30_000,
    },
  );
}

export async function getPersonalDataExport(
  userId: string,
  email: string | null,
) {
  const data = await loadSnapshot(userId);
  return versionedExportEnvelope(data, email, new Date().toISOString());
}

type ExportSnapshot = Awaited<ReturnType<typeof loadSnapshot>>;
const csvDefinitions: Record<
  Dataset,
  { headers: string[]; rows: (data: ExportSnapshot) => string[][] }
> = {
  categories: {
    headers: [
      "ID",
      "Name",
      "Normalized name",
      "Type",
      "Color",
      "Default",
      "Created at (UTC)",
      "Updated at (UTC)",
    ],
    rows: (x) =>
      x.categories.map((r) => [
        r.id,
        r.name,
        r.normalizedName,
        r.type,
        r.color,
        String(r.isDefault),
        r.createdAt,
        r.updatedAt,
      ]),
  },
  transactions: {
    headers: [
      "ID",
      "Transaction date",
      "Type",
      "Amount (BDT)",
      "Description",
      "Category ID",
      "Category name",
      "Recurring occurrence ID",
      "Created at (UTC)",
    ],
    rows: (x) =>
      x.transactions.map((r) => [
        r.id,
        r.transactionDate,
        r.type,
        r.amount,
        r.description,
        r.categoryId,
        r.categoryName,
        r.recurringOccurrenceId ?? "",
        r.createdAt,
      ]),
  },
  budgets: {
    headers: [
      "ID",
      "Name",
      "Scope",
      "Category ID",
      "Period type",
      "Start date",
      "End date",
      "Amount (BDT)",
      "Created at (UTC)",
    ],
    rows: (x) =>
      x.budgets.map((r) => [
        r.id,
        r.name,
        r.scope,
        r.categoryId ?? "",
        r.periodType,
        r.startDate,
        r.endDate,
        r.amount,
        r.createdAt,
      ]),
  },
  "recurring-rules": {
    headers: [
      "ID",
      "Name",
      "Type",
      "Amount (BDT)",
      "Category ID",
      "Frequency",
      "Interval",
      "Start date",
      "End date",
      "Maximum occurrences",
      "Weekly day",
      "Monthly day",
      "End of month",
      "Status",
      "Next occurrence date",
      "Created at (UTC)",
    ],
    rows: (x) =>
      x.recurringRules.map((r) => [
        r.id,
        r.name,
        r.type,
        r.amount,
        r.categoryId,
        r.frequency,
        String(r.interval),
        r.startDate,
        r.endDate ?? "",
        r.maxOccurrences === null ? "" : String(r.maxOccurrences),
        r.weeklyDay === null ? "" : String(r.weeklyDay),
        r.monthlyDay === null ? "" : String(r.monthlyDay),
        String(r.endOfMonth),
        r.status,
        r.nextOccurrenceDate ?? "",
        r.createdAt,
      ]),
  },
  "recurring-occurrences": {
    headers: [
      "ID",
      "Recurring rule ID",
      "Scheduled date",
      "Status",
      "Processed at (UTC)",
      "Transaction ID",
      "Created at (UTC)",
    ],
    rows: (x) =>
      x.recurringOccurrences.map((r) => [
        r.id,
        r.recurringRuleId,
        r.scheduledDate,
        r.status,
        r.processedAt ?? "",
        r.transactionId ?? "",
        r.createdAt,
      ]),
  },
  "savings-goals": {
    headers: [
      "ID",
      "Name",
      "Description",
      "Target amount (BDT)",
      "Target date",
      "Status",
      "Completed at (UTC)",
      "Cancelled at (UTC)",
      "Created at (UTC)",
    ],
    rows: (x) =>
      x.savingsGoals.map((r) => [
        r.id,
        r.name,
        r.description ?? "",
        r.targetAmount,
        r.targetDate ?? "",
        r.status,
        r.completedAt ?? "",
        r.cancelledAt ?? "",
        r.createdAt,
      ]),
  },
  "savings-goal-activities": {
    headers: [
      "ID",
      "Goal ID",
      "Type",
      "Amount (BDT)",
      "Activity date",
      "Note",
      "Created at (UTC)",
    ],
    rows: (x) =>
      x.savingsGoalActivities.map((r) => [
        r.id,
        r.goalId,
        r.type,
        r.amount,
        r.activityDate,
        r.note ?? "",
        r.createdAt,
      ]),
  },
};

export async function getPersonalDataCsv(
  userId: string,
  email: string | null,
  dataset: Dataset,
) {
  void email;
  const data = await loadSnapshot(userId, dataset);
  const definition = csvDefinitions[dataset];
  return tableCsv(definition.headers, definition.rows(data));
}
