import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { dateOnlyToDatabaseDate, getTodayDateOnly } from "@/lib/finance/dates";
import { getPrismaClient } from "@/lib/prisma";
import {
  firstOccurrenceDate,
  firstOccurrenceOnOrAfter,
  generateDueDates,
} from "./rules.mjs";

type RecurringInput = {
  name: string;
  type: "INCOME" | "EXPENSE";
  amount: string;
  categoryId: string;
  frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  interval: number;
  startDate: string;
  endDate: string | null;
  maxOccurrences: number | null;
  weeklyDay: number | null;
  monthlyDay: number | null;
  endOfMonth: boolean;
};

export async function createRecurringRule(
  userId: string,
  input: RecurringInput,
) {
  return getPrismaClient().recurringRule.create({
    data: {
      userId,
      name: input.name,
      type: input.type,
      amount: new Prisma.Decimal(input.amount),
      categoryId: input.categoryId,
      frequency: input.frequency,
      interval: input.interval,
      startDate: dateOnlyToDatabaseDate(input.startDate),
      endDate: input.endDate ? dateOnlyToDatabaseDate(input.endDate) : null,
      maxOccurrences: input.maxOccurrences,
      weeklyDay: input.weeklyDay,
      monthlyDay: input.monthlyDay,
      endOfMonth: input.endOfMonth,
      nextOccurrenceDate: dateOnlyToDatabaseDate(firstOccurrenceDate(input)),
    },
    select: { id: true },
  });
}

export async function updateRecurringRule(
  userId: string,
  id: string,
  input: RecurringInput,
) {
  return getPrismaClient().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM public.recurring_rules WHERE id = ${id}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
    const current = await tx.recurringRule.findFirst({
      where: { id, userId, status: { in: ["ACTIVE", "PAUSED"] } },
    });
    if (!current) return false;
    const scheduleChanged =
      current.frequency !== input.frequency ||
      current.interval !== input.interval ||
      current.startDate.toISOString().slice(0, 10) !== input.startDate ||
      (current.endDate?.toISOString().slice(0, 10) ?? null) !== input.endDate ||
      current.maxOccurrences !== input.maxOccurrences ||
      current.weeklyDay !== input.weeklyDay ||
      current.monthlyDay !== input.monthlyDay ||
      current.endOfMonth !== input.endOfMonth;
    if (scheduleChanged)
      await tx.recurringOccurrence.updateMany({
        where: { userId, recurringRuleId: id, status: "SCHEDULED" },
        data: { status: "CANCELLED" },
      });
    const counted = scheduleChanged
      ? await tx.recurringOccurrence.count({
          where: { userId, recurringRuleId: id, status: { not: "CANCELLED" } },
        })
      : 0;
    const cursor = scheduleChanged
      ? firstOccurrenceOnOrAfter(input, getTodayDateOnly())
      : null;
    const exhausted =
      scheduleChanged &&
      (!cursor ||
        (input.maxOccurrences !== null && counted >= input.maxOccurrences));
    await tx.recurringRule.update({
      where: { id },
      data: {
        name: input.name,
        type: input.type,
        amount: new Prisma.Decimal(input.amount),
        categoryId: input.categoryId,
        frequency: input.frequency,
        interval: input.interval,
        startDate: dateOnlyToDatabaseDate(input.startDate),
        endDate: input.endDate ? dateOnlyToDatabaseDate(input.endDate) : null,
        maxOccurrences: input.maxOccurrences,
        weeklyDay: input.weeklyDay,
        monthlyDay: input.monthlyDay,
        endOfMonth: input.endOfMonth,
        ...(scheduleChanged
          ? {
              nextOccurrenceDate:
                cursor && !exhausted ? dateOnlyToDatabaseDate(cursor) : null,
              ...(exhausted ? { status: "COMPLETED" as const } : {}),
            }
          : {}),
      },
    });
    return true;
  });
}

export async function listRecurringRules(userId: string) {
  return getPrismaClient().recurringRule.findMany({
    where: { userId },
    orderBy: [
      { status: "asc" },
      { nextOccurrenceDate: "asc" },
      { name: "asc" },
    ],
    include: {
      category: { select: { name: true, color: true } },
      _count: { select: { occurrences: true } },
    },
  });
}

export async function getRecurringRule(userId: string, id: string) {
  return getPrismaClient().recurringRule.findFirst({
    where: { id, userId },
    include: {
      category: { select: { id: true, name: true, color: true } },
      occurrences: {
        orderBy: { scheduledDate: "desc" },
        take: 100,
        include: { transaction: { select: { id: true } } },
      },
    },
  });
}

export async function getDueOccurrences(userId: string, take = 25) {
  return getPrismaClient().recurringOccurrence.findMany({
    where: { userId, status: "SCHEDULED" },
    orderBy: [{ scheduledDate: "asc" }, { id: "asc" }],
    take,
    include: {
      rule: { include: { category: { select: { name: true, color: true } } } },
    },
  });
}

export async function materializeDueOccurrences(
  today: string,
  ownerId?: string,
  maxRows = 100,
) {
  const prisma = getPrismaClient();
  const dueRules = await prisma.recurringRule.findMany({
    where: {
      status: "ACTIVE",
      nextOccurrenceDate: { lte: dateOnlyToDatabaseDate(today) },
      ...(ownerId ? { userId: ownerId } : {}),
    },
    orderBy: [{ nextOccurrenceDate: "asc" }, { id: "asc" }],
    take: 50,
  });
  let created = 0;
  for (const candidate of dueRules) {
    if (created >= maxRows) break;
    try {
      const result = await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<
          Array<{ id: string }>
        >`SELECT id FROM public.recurring_rules WHERE id = ${candidate.id}::uuid AND status = 'ACTIVE' AND next_occurrence_date <= ${dateOnlyToDatabaseDate(today)} FOR UPDATE SKIP LOCKED`;
        if (!locked.length) return 0;
        const rule = await tx.recurringRule.findUnique({
          where: { id: candidate.id },
        });
        if (!rule?.nextOccurrenceDate) return 0;
        const existingCount = await tx.recurringOccurrence.count({
          where: { recurringRuleId: rule.id, status: { not: "CANCELLED" } },
        });
        const generated = generateDueDates(
          {
            ...rule,
            startDate: rule.startDate.toISOString().slice(0, 10),
            endDate: rule.endDate?.toISOString().slice(0, 10) ?? null,
          },
          rule.nextOccurrenceDate.toISOString().slice(0, 10),
          today,
          maxRows - created,
          existingCount,
        );
        if (generated.dates.length)
          await tx.recurringOccurrence.createMany({
            data: generated.dates.map((date) => ({
              userId: rule.userId,
              recurringRuleId: rule.id,
              scheduledDate: dateOnlyToDatabaseDate(date),
            })),
            skipDuplicates: true,
          });
        const cursor = generated.nextDate;
        const exhausted =
          generated.completed ||
          (rule.maxOccurrences !== null &&
            existingCount + generated.dates.length >= rule.maxOccurrences);
        await tx.recurringRule.update({
          where: { id: rule.id },
          data: {
            nextOccurrenceDate: cursor ? dateOnlyToDatabaseDate(cursor) : null,
            status: exhausted ? "COMPLETED" : rule.status,
          },
        });
        return generated.dates.length;
      });
      created += result;
    } catch (error) {
      console.error("Recurring occurrence batch failed", {
        errorType: error instanceof Error ? error.name : "unknown",
      });
    }
  }
  return {
    created,
    considered: dueRules.length,
    hasMore: dueRules.length === 50 || created >= maxRows,
  };
}

export async function recordOccurrence(
  userId: string,
  occurrenceId: string,
  today: string,
) {
  return getPrismaClient().$transaction(async (tx) => {
    const preliminary = await tx.recurringOccurrence.findFirst({
      where: { id: occurrenceId, userId },
      select: { recurringRuleId: true },
    });
    if (!preliminary) return null;
    const ruleLock = await tx.$queryRaw<
      Array<{ id: string }>
    >`SELECT id FROM public.recurring_rules WHERE id = ${preliminary.recurringRuleId}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
    if (!ruleLock.length) return null;
    const locked = await tx.$queryRaw<
      Array<{ id: string }>
    >`SELECT id FROM public.recurring_occurrences WHERE id = ${occurrenceId}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
    if (!locked.length) return null;
    const occurrence = await tx.recurringOccurrence.findFirst({
      where: { id: occurrenceId, userId },
      include: { rule: true, transaction: { select: { id: true } } },
    });
    if (!occurrence) return null;
    if (occurrence.status === "PROCESSED")
      return occurrence.transaction?.id ?? null;
    if (
      occurrence.status !== "SCHEDULED" ||
      occurrence.scheduledDate.toISOString().slice(0, 10) > today ||
      occurrence.rule.status !== "ACTIVE"
    )
      return null;
    const transaction = await tx.transaction.create({
      data: {
        userId,
        categoryId: occurrence.rule.categoryId,
        type: occurrence.rule.type,
        amount: occurrence.rule.amount,
        description: occurrence.rule.name,
        transactionDate: occurrence.scheduledDate,
        recurringOccurrenceId: occurrence.id,
      },
      select: { id: true },
    });
    await tx.recurringOccurrence.update({
      where: { id: occurrence.id },
      data: { status: "PROCESSED", processedAt: new Date() },
    });
    return transaction.id;
  });
}

export async function skipOccurrence(userId: string, id: string) {
  return getPrismaClient().recurringOccurrence.updateMany({
    where: { id, userId, status: "SCHEDULED" },
    data: { status: "SKIPPED" },
  });
}

export async function setRuleStatus(
  userId: string,
  id: string,
  status: "PAUSED" | "ACTIVE" | "CANCELLED",
) {
  return getPrismaClient().$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      Array<{ id: string }>
    >`SELECT id FROM public.recurring_rules WHERE id = ${id}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
    if (!locked.length) return false;
    const rule = await tx.recurringRule.findFirst({
      where: { id, userId },
      select: { status: true, nextOccurrenceDate: true },
    });
    if (
      !rule ||
      (status === "ACTIVE" && rule.status !== "PAUSED") ||
      (status === "PAUSED" && rule.status !== "ACTIVE") ||
      (status === "CANCELLED" && !["ACTIVE", "PAUSED"].includes(rule.status))
    )
      return false;
    if (status === "CANCELLED") {
      await tx.recurringOccurrence.updateMany({
        where: { userId, recurringRuleId: id, status: "SCHEDULED" },
        data: { status: "CANCELLED" },
      });
      await tx.recurringRule.update({
        where: { id },
        data: { status, nextOccurrenceDate: null },
      });
    } else {
      const next =
        status === "ACTIVE" && !rule.nextOccurrenceDate
          ? dateOnlyToDatabaseDate(new Date().toISOString().slice(0, 10))
          : rule.nextOccurrenceDate;
      await tx.recurringRule.update({
        where: { id },
        data: { status, nextOccurrenceDate: next },
      });
    }
    return true;
  });
}
