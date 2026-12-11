import { parseMoneyInput } from "../finance/money.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const TRANSACTION_TYPES = new Set(["INCOME", "EXPENSE"]);

/** @param {string} value */
export function isUuid(value) {
  return UUID.test(value);
}

/** @param {string} value */
export function parseDateOnly(value) {
  const match = DATE_ONLY.exec(value);
  if (!match) return null;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;
  return value;
}

/** @param {string} value */
export function dateOnlyToUtcDate(value) {
  if (!parseDateOnly(value)) return null;
  return new Date(`${value}T00:00:00.000Z`);
}

/** @param {{type:string,amount:string,categoryId:string,description:string,transactionDate:string}} input */
export function validateTransactionFields(input) {
  if (!TRANSACTION_TYPES.has(input.type))
    return { ok: false, message: "Choose income or expense." };
  const amount = parseMoneyInput(input.amount);
  if (!amount)
    return {
      ok: false,
      message:
        "Enter an amount greater than zero with up to two decimal places.",
    };
  if (!isUuid(input.categoryId))
    return { ok: false, message: "Choose a valid category." };
  const description = input.description.trim();
  if (!description || description.length > 200)
    return { ok: false, message: "Enter a description up to 200 characters." };
  const transactionDate = parseDateOnly(input.transactionDate);
  if (!transactionDate)
    return { ok: false, message: "Enter a valid transaction date." };
  return {
    ok: true,
    value: {
      type: input.type,
      amount,
      categoryId: input.categoryId,
      description,
      transactionDate,
    },
  };
}

/** @param {string} userId @param {string} type @param {{userId:string,type:string}|null} category */
export function categoryMatchesTransaction(userId, type, category) {
  return Boolean(
    category && category.userId === userId && category.type === type,
  );
}

/** @param {{isDefault:boolean,transactionCount:number,budgetCount?:number,recurringRuleCount?:number}} category */
export function categoryDeletionBlock(category) {
  if (category.isDefault) return "Default categories are protected.";
  if ((category.recurringRuleCount ?? 0) > 0)
    return "Reassign or cancel its recurring schedules before deleting this category.";
  if ((category.budgetCount ?? 0) > 0)
    return "Delete or reassign its budgets before deleting this category.";
  if (category.transactionCount > 0)
    return "Reassign or delete its transactions before deleting this category.";
  return null;
}
