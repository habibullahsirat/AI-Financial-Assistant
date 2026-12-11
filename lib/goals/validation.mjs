import { parseMoneyBound, parseMoneyInput } from "../finance/money.mjs";
import { parseDateOnly } from "../transactions/rules.mjs";

export function validateGoalFields(input) {
  const name = input.name.trim();
  if (!name || name.length > 100)
    return { ok: false, message: "Enter a goal name up to 100 characters." };
  const targetAmount = parseMoneyInput(input.targetAmount);
  if (!targetAmount)
    return {
      ok: false,
      message:
        "Enter a target amount greater than zero with up to two decimal places.",
    };
  if (input.targetDate && !parseDateOnly(input.targetDate))
    return { ok: false, message: "Enter a valid target date." };
  const initialAmount =
    input.initialAmount === "" ? "0.00" : parseMoneyBound(input.initialAmount);
  if (!initialAmount)
    return {
      ok: false,
      message:
        "Initial saved amount must be zero or a positive amount with up to two decimal places.",
    };
  if (input.description.length > 500 || input.note.length > 240)
    return { ok: false, message: "Description or note is too long." };
  if (input.activityDate && !parseDateOnly(input.activityDate))
    return { ok: false, message: "Enter a valid activity date." };
  return {
    ok: true,
    value: {
      name,
      description: input.description.trim() || null,
      targetAmount,
      targetDate: input.targetDate || null,
      initialAmount,
      activityDate: input.activityDate,
      note: input.note.trim() || null,
    },
  };
}

export function validateGoalActivity(input) {
  const amount = parseMoneyInput(input.amount);
  if (!amount)
    return {
      ok: false,
      message:
        "Enter an amount greater than zero with up to two decimal places.",
    };
  if (!parseDateOnly(input.activityDate))
    return { ok: false, message: "Enter a valid activity date." };
  if (input.note.length > 240)
    return { ok: false, message: "Notes must be 240 characters or fewer." };
  return {
    ok: true,
    value: {
      amount,
      activityDate: input.activityDate,
      note: input.note.trim() || null,
    },
  };
}
