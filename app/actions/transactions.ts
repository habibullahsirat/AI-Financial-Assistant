"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { TransactionType } from "@/generated/prisma/client";
import { requireFinanceUser } from "@/lib/finance/context";
import { getPrismaClient } from "@/lib/prisma";
import {
  createTransaction,
  deleteCategory,
  deleteTransaction,
  getCategoryForOwner,
  updateCategory,
  updateTransaction,
  createCategory,
  isReservedDefaultCategory,
} from "@/lib/transactions/service";
import {
  isUuid,
  validateTransactionFields,
} from "@/lib/transactions/rules.mjs";

export type FinanceActionState = { message: string; success?: boolean };
const failure = (message: string): FinanceActionState => ({ message });
const COLORS = new Set([
  "#b75e46",
  "#5876a0",
  "#8266a7",
  "#4c8290",
  "#55917a",
  "#b37b35",
  "#4c7191",
  "#9c6484",
  "#aa755e",
  "#477f8b",
  "#75806e",
  "#398161",
  "#517aa0",
  "#6d8e4d",
  "#846ba7",
  "#a96886",
  "#727f65",
  "#27684f",
]);

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function transactionInput(form: FormData) {
  return validateTransactionFields({
    type: text(form, "type"),
    amount: text(form, "amount"),
    categoryId: text(form, "categoryId"),
    description: text(form, "description"),
    transactionDate: text(form, "transactionDate"),
  });
}

function transactionType(
  value: string,
): typeof TransactionType.INCOME | typeof TransactionType.EXPENSE | null {
  return value === TransactionType.INCOME || value === TransactionType.EXPENSE
    ? value
    : null;
}

function isUniqueConflict(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === "object" &&
    "code" in error &&
    error.code === "P2002",
  );
}

function refreshFinancePages(transactionId?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/transactions");
  revalidatePath("/dashboard/categories");
  revalidatePath("/dashboard/budgets");
  revalidatePath("/dashboard/budgets/[budgetId]", "page");
  revalidatePath("/dashboard/recurring");
  revalidatePath("/dashboard/recurring/[ruleId]", "page");
  if (transactionId) revalidatePath(`/dashboard/transactions/${transactionId}`);
}

export async function createTransactionAction(
  _state: FinanceActionState,
  form: FormData,
): Promise<FinanceActionState> {
  const user = await requireFinanceUser();
  const requestKey = text(form, "requestKey");
  if (!isUuid(requestKey)) return failure("Refresh the form and try again.");
  const parsed = transactionInput(form);
  if (!parsed.ok) return failure(parsed.message);
  const category = await getCategoryForOwner(
    user.id,
    parsed.value.categoryId,
    parsed.value.type,
  );
  if (!category)
    return failure(
      "Choose one of your categories that matches the transaction type.",
    );

  let transactionId: string;
  try {
    const created = await createTransaction(user.id, {
      ...parsed.value,
      requestKey,
      type: parsed.value.type as
        | typeof TransactionType.INCOME
        | typeof TransactionType.EXPENSE,
    });
    transactionId = created.id;
  } catch (error) {
    console.error("FinTrack transaction creation failed", {
      errorType: error instanceof Error ? error.name : "unknown",
      code:
        error && typeof error === "object" && "code" in error
          ? error.code
          : "unknown",
    });
    return failure(
      "The transaction could not be saved. Check the category and try again.",
    );
  }
  refreshFinancePages(transactionId);
  redirect(`/dashboard/transactions/${transactionId}`);
}

export async function updateTransactionAction(
  _state: FinanceActionState,
  form: FormData,
): Promise<FinanceActionState> {
  const user = await requireFinanceUser();
  const transactionId = text(form, "transactionId");
  if (!isUuid(transactionId))
    return failure("This transaction could not be found.");
  const parsed = transactionInput(form);
  if (!parsed.ok) return failure(parsed.message);

  const existing = await getCategoryForOwner(
    user.id,
    parsed.value.categoryId,
    parsed.value.type,
  );
  if (!existing)
    return failure(
      "Choose one of your categories that matches the transaction type.",
    );

  try {
    const count = await updateTransaction(user.id, transactionId, {
      ...parsed.value,
      type: parsed.value.type as
        | typeof TransactionType.INCOME
        | typeof TransactionType.EXPENSE,
    });
    if (!count) return failure("This transaction could not be found.");
  } catch (error) {
    console.error("FinTrack transaction update failed", {
      errorType: error instanceof Error ? error.name : "unknown",
      code:
        error && typeof error === "object" && "code" in error
          ? error.code
          : "unknown",
    });
    return failure(
      "The transaction could not be updated. Check the category and try again.",
    );
  }
  refreshFinancePages(transactionId);
  redirect(`/dashboard/transactions/${transactionId}`);
}

export async function deleteTransactionAction(
  _state: FinanceActionState,
  form: FormData,
): Promise<FinanceActionState> {
  const user = await requireFinanceUser();
  const transactionId = text(form, "transactionId");
  if (!isUuid(transactionId))
    return failure("This transaction could not be found.");
  try {
    const count = await deleteTransaction(user.id, transactionId);
    if (!count) return failure("This transaction could not be found.");
  } catch (error) {
    console.error("FinTrack transaction deletion failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    return failure("The transaction could not be deleted. Please try again.");
  }
  refreshFinancePages(transactionId);
  redirect("/dashboard/transactions?status=deleted");
}

export async function createCategoryAction(
  _state: FinanceActionState,
  form: FormData,
): Promise<FinanceActionState> {
  const user = await requireFinanceUser();
  const name = text(form, "name");
  const type = transactionType(text(form, "type"));
  const color = text(form, "color");
  if (!name || name.length > 80)
    return failure("Enter a category name up to 80 characters.");
  if (!type) return failure("Choose income or expense.");
  if (!COLORS.has(color)) return failure("Choose a supported category color.");
  if (isReservedDefaultCategory(type, name))
    return failure("That name is reserved for a protected default category.");
  try {
    await createCategory(user.id, { name, type, color });
  } catch (error) {
    if (isUniqueConflict(error))
      return failure("You already have a category with that name and type.");
    console.error("FinTrack category creation failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    return failure("The category could not be created. Please try again.");
  }
  refreshFinancePages();
  return { message: "Category created.", success: true };
}

export async function updateCategoryAction(
  _state: FinanceActionState,
  form: FormData,
): Promise<FinanceActionState> {
  const user = await requireFinanceUser();
  const categoryId = text(form, "categoryId");
  const name = text(form, "name");
  const color = text(form, "color");
  if (!isUuid(categoryId)) return failure("This category could not be found.");
  if (!name || name.length > 80)
    return failure("Enter a category name up to 80 characters.");
  if (!COLORS.has(color)) return failure("Choose a supported category color.");
  try {
    const current = await getPrismaClient().category.findFirst({
      where: { id: categoryId, userId: user.id },
      select: { type: true, isDefault: true },
    });
    if (!current || current.isDefault)
      return failure(
        "Default categories cannot be edited, or this category was not found.",
      );
    if (isReservedDefaultCategory(current.type, name))
      return failure("That name is reserved for a protected default category.");
    const count = await updateCategory(user.id, categoryId, { name, color });
    if (!count)
      return failure(
        "Default categories cannot be edited, or this category was not found.",
      );
  } catch (error) {
    if (isUniqueConflict(error))
      return failure("You already have a category with that name and type.");
    console.error("FinTrack category update failed", {
      errorType: error instanceof Error ? error.name : "unknown",
    });
    return failure("The category could not be updated. Please try again.");
  }
  refreshFinancePages();
  return { message: "Category saved.", success: true };
}

export async function deleteCategoryAction(
  _state: FinanceActionState,
  form: FormData,
): Promise<FinanceActionState> {
  const user = await requireFinanceUser();
  const categoryId = text(form, "categoryId");
  if (!isUuid(categoryId)) return failure("This category could not be found.");
  const message = await deleteCategory(user.id, categoryId);
  if (message) return failure(message);
  refreshFinancePages();
  return { message: "Category deleted.", success: true };
}
