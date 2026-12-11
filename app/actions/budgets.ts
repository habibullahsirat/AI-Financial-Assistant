"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { BudgetPeriodType, BudgetScope } from "@/generated/prisma/client";
import {
  isEligibleBudgetCategory,
  validateBudgetFields,
} from "@/lib/budgets/rules.mjs";
import { requireFinanceUser } from "@/lib/finance/context";
import { getPrismaClient } from "@/lib/prisma";
import {
  createBudget,
  deleteBudget,
  getBudgetForOwner,
  updateBudget,
} from "@/lib/budgets/service";
import { isUuid } from "@/lib/transactions/rules.mjs";

export type BudgetActionState = { message: string; success?: boolean };
const failure = (message: string): BudgetActionState => ({ message });

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function budgetInput(form: FormData, scope: string, categoryId: string) {
  return validateBudgetFields({
    name: text(form, "name"),
    scope,
    categoryId,
    periodType: text(form, "periodType"),
    month: text(form, "month"),
    startDate: text(form, "startDate"),
    endDate: text(form, "endDate"),
    amount: text(form, "amount"),
  });
}

function isUniqueConflict(error: unknown) {
  return Boolean(
    error &&
    typeof error === "object" &&
    "code" in error &&
    error.code === "P2002",
  );
}

function refreshBudgetPages(budgetId?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/budgets");
  revalidatePath("/dashboard/categories");
  if (budgetId) revalidatePath(`/dashboard/budgets/${budgetId}`);
  revalidatePath("/dashboard/budgets/[budgetId]", "page");
  revalidatePath("/dashboard/budgets/[budgetId]/edit", "page");
}

async function validateExpenseCategory(
  userId: string,
  categoryId: string | null,
) {
  if (!categoryId) return false;
  const category = await getPrismaClient().category.findFirst({
    where: { id: categoryId, userId },
    select: { id: true, userId: true, type: true },
  });
  return isEligibleBudgetCategory(userId, categoryId, category);
}

export async function createBudgetAction(
  _state: BudgetActionState,
  form: FormData,
): Promise<BudgetActionState> {
  const user = await requireFinanceUser();
  const scope = text(form, "scope");
  const categoryId =
    scope === BudgetScope.CATEGORY ? text(form, "categoryId") : "";
  const parsed = budgetInput(form, scope, categoryId);
  if (!parsed.ok) return failure(parsed.message);
  if (
    parsed.value.scope === BudgetScope.CATEGORY &&
    !(await validateExpenseCategory(user.id, parsed.value.categoryId))
  ) {
    return failure("Choose one of your own expense categories.");
  }
  let budgetId: string;
  try {
    const created = await createBudget(user.id, {
      ...parsed.value,
      scope: parsed.value.scope as BudgetScope,
      periodType: parsed.value.periodType as BudgetPeriodType,
    });
    budgetId = created.id;
  } catch (error) {
    if (isUniqueConflict(error))
      return failure(
        "A budget already exists for this scope and exact period.",
      );
    console.error("FinTrack budget creation failed", {
      errorType: error instanceof Error ? error.name : "unknown",
      code:
        error && typeof error === "object" && "code" in error
          ? error.code
          : "unknown",
    });
    return failure("The budget could not be saved. Please try again.");
  }
  refreshBudgetPages(budgetId);
  redirect(`/dashboard/budgets/${budgetId}?created=1`);
}

export async function updateBudgetAction(
  _state: BudgetActionState,
  form: FormData,
): Promise<BudgetActionState> {
  const user = await requireFinanceUser();
  const budgetId = text(form, "budgetId");
  if (!isUuid(budgetId)) return failure("This budget could not be found.");
  const existing = await getBudgetForOwner(user.id, budgetId);
  if (!existing) return failure("This budget could not be found.");
  const parsed = budgetInput(form, existing.scope, existing.categoryId ?? "");
  if (!parsed.ok) return failure(parsed.message);
  if (
    existing.scope === BudgetScope.CATEGORY &&
    !(await validateExpenseCategory(user.id, existing.categoryId))
  ) {
    return failure("The selected expense category is no longer available.");
  }
  try {
    const result = await updateBudget(user.id, budgetId, {
      name: parsed.value.name,
      periodType: parsed.value.periodType as BudgetPeriodType,
      startDate: parsed.value.startDate,
      endDate: parsed.value.endDate,
      amount: parsed.value.amount,
    });
    if (!result.count) return failure("This budget could not be found.");
  } catch (error) {
    if (isUniqueConflict(error))
      return failure(
        "A budget already exists for this scope and exact period.",
      );
    console.error("FinTrack budget update failed", {
      errorType: error instanceof Error ? error.name : "unknown",
      code:
        error && typeof error === "object" && "code" in error
          ? error.code
          : "unknown",
    });
    return failure("The budget could not be updated. Please try again.");
  }
  refreshBudgetPages(budgetId);
  redirect(`/dashboard/budgets/${budgetId}?updated=1`);
}

export async function deleteBudgetAction(
  _state: BudgetActionState,
  form: FormData,
): Promise<BudgetActionState> {
  const user = await requireFinanceUser();
  const budgetId = text(form, "budgetId");
  if (!isUuid(budgetId)) return failure("This budget could not be found.");
  try {
    const result = await deleteBudget(user.id, budgetId);
    if (!result.count) return failure("This budget could not be found.");
  } catch (error) {
    console.error("FinTrack budget deletion failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    return failure("The budget could not be deleted. Please try again.");
  }
  refreshBudgetPages();
  redirect("/dashboard/budgets?status=deleted");
}
