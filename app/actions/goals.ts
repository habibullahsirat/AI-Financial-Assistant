"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { SavingsGoalActivityType } from "@/generated/prisma/client";
import { requireFinanceUser } from "@/lib/finance/context";
import {
  createGoal,
  updateGoal,
  recordGoalActivity,
  changeGoalStatus,
} from "@/lib/goals/service";
import {
  validateGoalActivity,
  validateGoalFields,
} from "@/lib/goals/validation.mjs";
import { isUuid } from "@/lib/transactions/rules.mjs";
import { getTodayDateOnly } from "@/lib/finance/dates";

const field = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};
function refresh(id?: string) {
  for (const path of ["/dashboard", "/dashboard/goals", "/dashboard/reports"])
    revalidatePath(path);
  if (id) revalidatePath(`/dashboard/goals/${id}`);
}

export async function createGoalAction(form: FormData) {
  const user = await requireFinanceUser();
  const requestKey = field(form, "requestKey");
  if (!isUuid(requestKey))
    redirect(
      "/dashboard/goals/new?error=Refresh%20the%20page%20and%20try%20again.",
    );
  const parsed = validateGoalFields({
    name: field(form, "name"),
    description: field(form, "description"),
    targetAmount: field(form, "targetAmount"),
    targetDate: field(form, "targetDate"),
    initialAmount: field(form, "initialAmount"),
    activityDate: field(form, "activityDate"),
    note: field(form, "note"),
  });
  if (!parsed.ok)
    redirect(
      `/dashboard/goals/new?error=${encodeURIComponent(parsed.message)}`,
    );
  let goal: Awaited<ReturnType<typeof createGoal>>;
  try {
    goal = await createGoal(user.id, { ...parsed.value, requestKey });
  } catch (error) {
    console.error("Savings goal creation failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    redirect(
      "/dashboard/goals/new?error=The%20goal%20could%20not%20be%20saved.",
    );
  }
  refresh(goal.id);
  redirect(`/dashboard/goals/${goal.id}?created=1`);
}

export async function updateGoalAction(form: FormData) {
  const user = await requireFinanceUser();
  const id = field(form, "goalId");
  if (!isUuid(id)) redirect("/dashboard/goals?error=not-found");
  const parsed = validateGoalFields({
    name: field(form, "name"),
    description: field(form, "description"),
    targetAmount: field(form, "targetAmount"),
    targetDate: field(form, "targetDate"),
    initialAmount: "",
    activityDate: getTodayDateOnly(),
    note: "",
  });
  if (!parsed.ok)
    redirect(
      `/dashboard/goals/${id}/edit?error=${encodeURIComponent(parsed.message)}`,
    );
  await updateGoal(user.id, id, {
    name: parsed.value.name,
    description: parsed.value.description,
    targetAmount: parsed.value.targetAmount,
    targetDate: parsed.value.targetDate,
  });
  refresh(id);
  redirect(`/dashboard/goals/${id}?updated=1`);
}

async function activity(form: FormData, type: SavingsGoalActivityType) {
  const user = await requireFinanceUser();
  const id = field(form, "goalId");
  if (!isUuid(id)) redirect("/dashboard/goals?error=not-found");
  const parsed = validateGoalActivity({
    amount: field(form, "amount"),
    activityDate: field(form, "activityDate"),
    note: field(form, "note"),
  });
  if (!parsed.ok)
    redirect(
      `/dashboard/goals/${id}?error=${encodeURIComponent(parsed.message)}`,
    );
  const requestKey = field(form, "requestKey");
  if (!isUuid(requestKey))
    redirect(
      `/dashboard/goals/${id}?error=Refresh%20the%20page%20and%20try%20again.`,
    );
  const result = await recordGoalActivity(
    user.id,
    id,
    type,
    parsed.value.amount,
    parsed.value.activityDate,
    parsed.value.note,
    requestKey,
  );
  if (result === "NOT_FOUND") redirect("/dashboard/goals?error=not-found");
  if (result === "INSUFFICIENT")
    redirect(
      `/dashboard/goals/${id}?error=Withdrawal%20exceeds%20the%20recorded%20saved%20amount.`,
    );
  if (result === "NOT_ALLOWED")
    redirect(
      `/dashboard/goals/${id}?error=This%20goal%20does%20not%20allow%20that%20activity%20while%20in%20its%20current%20status.`,
    );
  if (result === "DUPLICATE")
    redirect(`/dashboard/goals/${id}?activity=already-recorded`);
  refresh(id);
  redirect(`/dashboard/goals/${id}?activity=recorded`);
}
export async function contributeGoalAction(form: FormData) {
  return activity(form, SavingsGoalActivityType.CONTRIBUTION);
}
export async function withdrawGoalAction(form: FormData) {
  return activity(form, SavingsGoalActivityType.WITHDRAWAL);
}

export async function changeGoalStatusAction(form: FormData) {
  const user = await requireFinanceUser();
  const id = field(form, "goalId");
  const action = field(form, "statusAction") as
    | "pause"
    | "resume"
    | "reopen"
    | "cancel";
  if (!isUuid(id) || !["pause", "resume", "reopen", "cancel"].includes(action))
    redirect("/dashboard/goals?error=not-found");
  if (!(await changeGoalStatus(user.id, id, action)))
    redirect(
      `/dashboard/goals/${id}?error=The%20status%20could%20not%20be%20changed.`,
    );
  refresh(id);
  redirect(`/dashboard/goals/${id}?status=updated`);
}
