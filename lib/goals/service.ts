import "server-only";
import {
  Prisma,
  SavingsGoalActivityType,
  SavingsGoalStatus,
} from "@/generated/prisma/client";
import { dateOnlyToDatabaseDate, formatDateOnly } from "@/lib/finance/dates";
import { getPrismaClient } from "@/lib/prisma";
import { calculateGoalProgress } from "./rules.mjs";

const zero = new Prisma.Decimal(0);
const asMoney = (value: Prisma.Decimal | null | undefined) =>
  value?.toFixed(2) ?? "0.00";

async function balanceFor(
  client: Prisma.TransactionClient | ReturnType<typeof getPrismaClient>,
  userId: string,
  goalId: string,
) {
  const rows = await client.savingsGoalActivity.groupBy({
    by: ["type"],
    where: { userId, goalId },
    _sum: { amount: true },
  });
  const contribution =
    rows.find((row) => row.type === SavingsGoalActivityType.CONTRIBUTION)?._sum
      .amount ?? zero;
  const withdrawal =
    rows.find((row) => row.type === SavingsGoalActivityType.WITHDRAWAL)?._sum
      .amount ?? zero;
  return contribution.minus(withdrawal);
}

function presentGoal(
  goal: {
    id: string;
    userId: string;
    name: string;
    description: string | null;
    targetAmount: Prisma.Decimal;
    targetDate: Date | null;
    status: SavingsGoalStatus;
    completedAt: Date | null;
    cancelledAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  },
  saved: Prisma.Decimal,
) {
  const targetAmount = goal.targetAmount.toFixed(2);
  const savedAmount = saved.toFixed(2);
  return {
    ...goal,
    targetAmount,
    targetDate: goal.targetDate ? formatDateOnly(goal.targetDate) : null,
    completedAt: goal.completedAt?.toISOString() ?? null,
    cancelledAt: goal.cancelledAt?.toISOString() ?? null,
    createdAt: goal.createdAt.toISOString(),
    updatedAt: goal.updatedAt.toISOString(),
    savedAmount,
    ...calculateGoalProgress(targetAmount, savedAmount),
  };
}

export async function listGoals(userId: string, status?: SavingsGoalStatus) {
  const prisma = getPrismaClient();
  const goals = await prisma.savingsGoal.findMany({
    where: { userId, ...(status ? { status } : {}) },
    orderBy: [{ status: "asc" }, { targetDate: "asc" }, { createdAt: "desc" }],
    take: 100,
  });
  const totals = await prisma.savingsGoalActivity.groupBy({
    by: ["goalId", "type"],
    where: { userId, goalId: { in: goals.map((goal) => goal.id) } },
    _sum: { amount: true },
  });
  return goals.map((goal) => {
    const contribution =
      totals.find(
        (row) =>
          row.goalId === goal.id &&
          row.type === SavingsGoalActivityType.CONTRIBUTION,
      )?._sum.amount ?? zero;
    const withdrawal =
      totals.find(
        (row) =>
          row.goalId === goal.id &&
          row.type === SavingsGoalActivityType.WITHDRAWAL,
      )?._sum.amount ?? zero;
    return presentGoal(goal, contribution.minus(withdrawal));
  });
}

export async function getGoalDetail(userId: string, goalId: string) {
  const prisma = getPrismaClient();
  const goal = await prisma.savingsGoal.findFirst({
    where: { id: goalId, userId },
  });
  if (!goal) return null;
  const [balance, activities] = await Promise.all([
    balanceFor(prisma, userId, goalId),
    prisma.savingsGoalActivity.findMany({
      where: { userId, goalId },
      orderBy: [
        { activityDate: "desc" },
        { createdAt: "desc" },
        { id: "desc" },
      ],
      take: 100,
    }),
  ]);
  return {
    ...presentGoal(goal, balance),
    activities: activities.map((item) => ({
      id: item.id,
      type: item.type,
      amount: item.amount.toFixed(2),
      date: formatDateOnly(item.activityDate),
      note: item.note,
      createdAt: item.createdAt.toISOString(),
    })),
  };
}

export async function createGoal(
  userId: string,
  value: {
    name: string;
    description: string | null;
    targetAmount: string;
    targetDate: string | null;
    initialAmount: string;
    activityDate: string;
    note: string | null;
    requestKey: string;
  },
) {
  const prisma = getPrismaClient();
  try {
    return await prisma.$transaction(async (tx) => {
      const previous = await tx.savingsGoal.findFirst({
        where: { userId, requestKey: value.requestKey },
        select: { id: true },
      });
      if (previous) return previous;
      const goal = await tx.savingsGoal.create({
        data: {
          userId,
          requestKey: value.requestKey,
          name: value.name,
          description: value.description,
          targetAmount: new Prisma.Decimal(value.targetAmount),
          targetDate: value.targetDate
            ? dateOnlyToDatabaseDate(value.targetDate)
            : null,
        },
        select: { id: true },
      });
      if (new Prisma.Decimal(value.initialAmount).greaterThan(0)) {
        await tx.savingsGoalActivity.create({
          data: {
            userId,
            goalId: goal.id,
            requestKey: value.requestKey,
            type: SavingsGoalActivityType.CONTRIBUTION,
            amount: new Prisma.Decimal(value.initialAmount),
            activityDate: dateOnlyToDatabaseDate(value.activityDate),
            note: value.note ?? "Initial saved amount",
          },
        });
        if (
          new Prisma.Decimal(value.initialAmount).greaterThanOrEqualTo(
            value.targetAmount,
          )
        )
          await tx.savingsGoal.update({
            where: { id: goal.id },
            data: {
              status: SavingsGoalStatus.COMPLETED,
              completedAt: new Date(),
            },
          });
      }
      return goal;
    });
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    ) {
      const previous = await prisma.savingsGoal.findFirst({
        where: { userId, requestKey: value.requestKey },
        select: { id: true },
      });
      if (previous) return previous;
    }
    throw error;
  }
}

export async function updateGoal(
  userId: string,
  goalId: string,
  value: {
    name: string;
    description: string | null;
    targetAmount: string;
    targetDate: string | null;
  },
) {
  return getPrismaClient().$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      Array<{
        id: string;
        status: SavingsGoalStatus;
        completed_at: Date | null;
      }>
    >(
      Prisma.sql`SELECT id, status, completed_at FROM public.savings_goals WHERE user_id = ${userId}::uuid AND id = ${goalId}::uuid FOR UPDATE`,
    );
    const goal = locked[0];
    if (!goal) return false;
    const saved = await balanceFor(tx, userId, goalId);
    let status = goal.status;
    let completedAt = goal.completed_at;
    if (
      status !== SavingsGoalStatus.CANCELLED &&
      status !== SavingsGoalStatus.PAUSED
    ) {
      if (saved.greaterThanOrEqualTo(value.targetAmount)) {
        status = SavingsGoalStatus.COMPLETED;
        completedAt ??= new Date();
      } else {
        status = SavingsGoalStatus.ACTIVE;
        completedAt = null;
      }
    }
    await tx.savingsGoal.update({
      where: { id: goalId },
      data: {
        name: value.name,
        description: value.description,
        targetAmount: new Prisma.Decimal(value.targetAmount),
        targetDate: value.targetDate
          ? dateOnlyToDatabaseDate(value.targetDate)
          : null,
        status,
        completedAt,
      },
    });
    return true;
  });
}

export async function recordGoalActivity(
  userId: string,
  goalId: string,
  type: SavingsGoalActivityType,
  amount: string,
  activityDate: string,
  note: string | null,
  requestKey: string,
) {
  try {
    return await getPrismaClient().$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{
          id: string;
          status: SavingsGoalStatus;
          target_amount: Prisma.Decimal;
        }>
      >(
        Prisma.sql`SELECT id, status, target_amount FROM public.savings_goals WHERE user_id = ${userId}::uuid AND id = ${goalId}::uuid FOR UPDATE`,
      );
      const goal = locked[0];
      if (!goal) return "NOT_FOUND" as const;
      const duplicate = await tx.savingsGoalActivity.findFirst({
        where: { userId, requestKey },
        select: { id: true },
      });
      if (duplicate) return "DUPLICATE" as const;
      if (
        goal.status === SavingsGoalStatus.CANCELLED ||
        goal.status === SavingsGoalStatus.PAUSED ||
        (type === SavingsGoalActivityType.CONTRIBUTION &&
          goal.status === SavingsGoalStatus.COMPLETED)
      )
        return "NOT_ALLOWED" as const;
      const current = await balanceFor(tx, userId, goalId);
      const value = new Prisma.Decimal(amount);
      if (
        type === SavingsGoalActivityType.WITHDRAWAL &&
        value.greaterThan(current)
      )
        return "INSUFFICIENT" as const;
      await tx.savingsGoalActivity.create({
        data: {
          userId,
          goalId,
          requestKey,
          type,
          amount: value,
          activityDate: dateOnlyToDatabaseDate(activityDate),
          note,
        },
      });
      const next =
        type === SavingsGoalActivityType.CONTRIBUTION
          ? current.plus(value)
          : current.minus(value);
      if (next.greaterThanOrEqualTo(goal.target_amount))
        await tx.savingsGoal.update({
          where: { id: goalId },
          data: {
            status: SavingsGoalStatus.COMPLETED,
            completedAt: new Date(),
          },
        });
      else if (goal.status === SavingsGoalStatus.COMPLETED)
        await tx.savingsGoal.update({
          where: { id: goalId },
          data: { status: SavingsGoalStatus.ACTIVE, completedAt: null },
        });
      return "OK" as const;
    });
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    )
      return "DUPLICATE" as const;
    throw error;
  }
}

export async function changeGoalStatus(
  userId: string,
  goalId: string,
  action: "pause" | "resume" | "reopen" | "cancel",
) {
  return getPrismaClient().$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      Array<{
        id: string;
        status: SavingsGoalStatus;
        completed_at: Date | null;
        cancelled_at: Date | null;
      }>
    >(
      Prisma.sql`SELECT id,status,completed_at,cancelled_at FROM public.savings_goals WHERE user_id = ${userId}::uuid AND id = ${goalId}::uuid FOR UPDATE`,
    );
    const goal = locked[0];
    if (!goal) return false;
    let status: SavingsGoalStatus;
    if (action === "pause" && goal.status === SavingsGoalStatus.ACTIVE)
      status = SavingsGoalStatus.PAUSED;
    else if (action === "resume" && goal.status === SavingsGoalStatus.PAUSED)
      status = SavingsGoalStatus.ACTIVE;
    else if (action === "reopen" && goal.status === SavingsGoalStatus.COMPLETED)
      status = SavingsGoalStatus.ACTIVE;
    else if (action === "cancel" && goal.status !== SavingsGoalStatus.CANCELLED)
      status = SavingsGoalStatus.CANCELLED;
    else return false;
    await tx.savingsGoal.update({
      where: { id: goalId },
      data: {
        status,
        completedAt: action === "reopen" ? null : goal.completed_at,
        cancelledAt: action === "cancel" ? new Date() : goal.cancelled_at,
      },
    });
    return true;
  });
}

export async function getGoalReport(
  userId: string,
  start: string,
  end: string,
) {
  const prisma = getPrismaClient();
  const rows = await prisma.savingsGoalActivity.groupBy({
    by: ["type"],
    where: {
      userId,
      activityDate: {
        gte: dateOnlyToDatabaseDate(start),
        lte: dateOnlyToDatabaseDate(end),
      },
    },
    _sum: { amount: true },
    _count: { _all: true },
  });
  const contributions = asMoney(
    rows.find((row) => row.type === SavingsGoalActivityType.CONTRIBUTION)?._sum
      .amount,
  );
  const withdrawals = asMoney(
    rows.find((row) => row.type === SavingsGoalActivityType.WITHDRAWAL)?._sum
      .amount,
  );
  const activeGoals = await listGoals(userId, SavingsGoalStatus.ACTIVE);
  return {
    contributions,
    withdrawals,
    net: new Prisma.Decimal(contributions).minus(withdrawals).toFixed(2),
    contributionCount:
      rows.find((row) => row.type === SavingsGoalActivityType.CONTRIBUTION)
        ?._count._all ?? 0,
    withdrawalCount:
      rows.find((row) => row.type === SavingsGoalActivityType.WITHDRAWAL)
        ?._count._all ?? 0,
    activeGoals: activeGoals.length,
    allocated: activeGoals
      .reduce((sum, goal) => sum.plus(goal.savedAmount), zero)
      .toFixed(2),
    goals: activeGoals
      .slice(0, 10)
      .map(({ id, name, targetAmount, savedAmount, percent }) => ({
        id,
        name,
        targetAmount,
        savedAmount,
        percent,
      })),
  };
}

export async function getGoalDashboard(userId: string) {
  const goals = await listGoals(userId, SavingsGoalStatus.ACTIVE);
  return {
    count: goals.length,
    target: goals
      .reduce((sum, goal) => sum.plus(goal.targetAmount), zero)
      .toFixed(2),
    allocated: goals
      .reduce((sum, goal) => sum.plus(goal.savedAmount), zero)
      .toFixed(2),
    goals: goals.slice(0, 3),
  };
}
