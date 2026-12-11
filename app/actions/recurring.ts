"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTodayDateOnly } from "@/lib/finance/dates";
import { requireFinanceUser } from "@/lib/finance/context";
import { isUuid } from "@/lib/transactions/rules.mjs";
import { getCategoryForOwner } from "@/lib/transactions/service";
import { validateRecurringInput } from "@/lib/recurring/rules.mjs";
import {
  createRecurringRule,
  materializeDueOccurrences,
  recordOccurrence,
  setRuleStatus,
  skipOccurrence,
  updateRecurringRule,
} from "@/lib/recurring/service";

type RecurringInput = Parameters<typeof createRecurringRule>[1];

const value = (form: FormData, key: string) =>
  String(form.get(key) ?? "").trim();
function refresh() {
  for (const path of [
    "/dashboard",
    "/dashboard/recurring",
    "/dashboard/transactions",
    "/dashboard/budgets",
  ])
    revalidatePath(path);
}

function parsed(form: FormData) {
  return validateRecurringInput({
    name: value(form, "name"),
    type: value(form, "type"),
    amount: value(form, "amount"),
    categoryId: value(form, "categoryId"),
    frequency: value(form, "frequency"),
    interval: value(form, "interval") || "1",
    startDate: value(form, "startDate"),
    endDate: value(form, "endDate"),
    maxOccurrences: value(form, "maxOccurrences"),
    weeklyDay: value(form, "weeklyDay"),
    monthlyDay: value(form, "monthlyDay"),
    endOfMonth: form.get("endOfMonth") === "on",
  });
}

export async function createRecurringRuleAction(form: FormData) {
  const user = await requireFinanceUser();
  const result = parsed(form);
  if (result.ok !== true)
    redirect(
      `/dashboard/recurring/new?error=${encodeURIComponent(String(result.message ?? "Invalid schedule."))}`,
    );
  const input = result.value! as RecurringInput;
  if (!(await getCategoryForOwner(user.id, input.categoryId, input.type)))
    redirect("/dashboard/recurring/new?error=category");
  let ruleId: string;
  try {
    ruleId = (await createRecurringRule(user.id, input)).id;
  } catch {
    redirect("/dashboard/recurring/new?error=save");
  }
  refresh();
  redirect(`/dashboard/recurring/${ruleId}`);
}

export async function updateRecurringRuleAction(form: FormData) {
  const user = await requireFinanceUser();
  const id = value(form, "ruleId");
  if (!isUuid(id)) redirect("/dashboard/recurring?error=notfound");
  const result = parsed(form);
  if (result.ok !== true)
    redirect(
      `/dashboard/recurring/${id}/edit?error=${encodeURIComponent(String(result.message ?? "Invalid schedule."))}`,
    );
  const input = result.value! as RecurringInput;
  if (!(await getCategoryForOwner(user.id, input.categoryId, input.type)))
    redirect(`/dashboard/recurring/${id}/edit?error=category`);
  let updated = false;
  try {
    updated = await updateRecurringRule(user.id, id, input);
  } catch {
    redirect(`/dashboard/recurring/${id}/edit?error=save`);
  }
  if (!updated) redirect("/dashboard/recurring?error=notfound");
  refresh();
  redirect(`/dashboard/recurring/${id}?updated=1`);
}

export async function materializeMyDueAction() {
  const user = await requireFinanceUser();
  await materializeDueOccurrences(getTodayDateOnly(), user.id, 100);
  refresh();
  redirect("/dashboard/recurring?checked=1");
}

export async function recordOccurrenceAction(form: FormData) {
  const user = await requireFinanceUser();
  const id = value(form, "occurrenceId");
  if (!isUuid(id)) redirect("/dashboard/recurring?error=notfound");
  const transactionId = await recordOccurrence(user.id, id, getTodayDateOnly());
  if (!transactionId) redirect("/dashboard/recurring?error=record");
  refresh();
  redirect(`/dashboard/transactions/${transactionId}`);
}

export async function skipOccurrenceAction(form: FormData) {
  const user = await requireFinanceUser();
  const id = value(form, "occurrenceId");
  if (!isUuid(id)) redirect("/dashboard/recurring?error=notfound");
  const result = await skipOccurrence(user.id, id);
  refresh();
  redirect(
    `/dashboard/recurring?${result.count ? "skipped=1" : "error=notfound"}`,
  );
}

export async function changeRecurringStatusAction(form: FormData) {
  const user = await requireFinanceUser();
  const id = value(form, "ruleId");
  const status = value(form, "status");
  if (!isUuid(id) || !["ACTIVE", "PAUSED", "CANCELLED"].includes(status))
    redirect("/dashboard/recurring?error=notfound");
  const done = await setRuleStatus(
    user.id,
    id,
    status as "ACTIVE" | "PAUSED" | "CANCELLED",
  );
  refresh();
  redirect(
    done
      ? `/dashboard/recurring/${id}?updated=1`
      : "/dashboard/recurring?error=notfound",
  );
}
