import { parseMoneyInput } from "../finance/money.mjs";
import { isUuid, parseDateOnly } from "../transactions/rules.mjs";

const DAY = 86_400_000;
const pad = (value) => String(value).padStart(2, "0");
const toDate = (value) => new Date(`${value}T00:00:00.000Z`);
const iso = (value) => value.toISOString().slice(0, 10);
const monthDays = (year, month) =>
  new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

export function validateRecurringInput(input) {
  const name = String(input.name ?? "").trim();
  const type = String(input.type ?? "");
  const frequency = String(input.frequency ?? "");
  const amount = parseMoneyInput(String(input.amount ?? ""));
  const categoryId = String(input.categoryId ?? "");
  const startDate = String(input.startDate ?? "");
  const endDate = String(input.endDate ?? "").trim();
  const maxText = String(input.maxOccurrences ?? "").trim();
  const intervalText = String(input.interval ?? "1").trim();
  const interval = Number(intervalText);
  const maxOccurrences = maxText ? Number(maxText) : null;
  const weeklyDay =
    input.weeklyDay === "" || input.weeklyDay == null
      ? null
      : Number(input.weeklyDay);
  const monthlyDay =
    input.monthlyDay === "" || input.monthlyDay == null
      ? null
      : Number(input.monthlyDay);
  const endOfMonth =
    input.endOfMonth === true ||
    input.endOfMonth === "on" ||
    input.endOfMonth === "true";
  if (!name || name.length > 120)
    return { ok: false, message: "Enter a name up to 120 characters." };
  if (!["INCOME", "EXPENSE"].includes(type))
    return { ok: false, message: "Choose income or expense." };
  if (!amount)
    return {
      ok: false,
      message:
        "Enter an amount greater than zero with up to two decimal places.",
    };
  if (!isUuid(categoryId))
    return { ok: false, message: "Choose a valid category." };
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(frequency))
    return { ok: false, message: "Choose a supported frequency." };
  if (!Number.isInteger(interval) || interval < 1 || interval > 365)
    return { ok: false, message: "Interval must be between 1 and 365." };
  if (!parseDateOnly(startDate) || (endDate && !parseDateOnly(endDate)))
    return { ok: false, message: "Enter valid calendar dates." };
  if (endDate && endDate < startDate)
    return {
      ok: false,
      message: "The end date must be on or after the start date.",
    };
  if (
    maxOccurrences !== null &&
    (!Number.isInteger(maxOccurrences) ||
      maxOccurrences < 1 ||
      maxOccurrences > 10000)
  )
    return {
      ok: false,
      message: "Occurrence count must be between 1 and 10,000.",
    };
  if (
    frequency === "WEEKLY" &&
    (!Number.isInteger(weeklyDay) || weeklyDay < 0 || weeklyDay > 6)
  )
    return { ok: false, message: "Choose a weekday." };
  if (
    frequency === "MONTHLY" &&
    !endOfMonth &&
    (!Number.isInteger(monthlyDay) || monthlyDay < 1 || monthlyDay > 31)
  )
    return { ok: false, message: "Choose a day of the month or end of month." };
  return {
    ok: true,
    value: {
      name,
      type,
      amount,
      categoryId,
      frequency,
      interval,
      startDate,
      endDate: endDate || null,
      maxOccurrences,
      weeklyDay: frequency === "WEEKLY" ? weeklyDay : null,
      monthlyDay: frequency === "MONTHLY" && !endOfMonth ? monthlyDay : null,
      endOfMonth: frequency === "MONTHLY" && endOfMonth,
    },
  };
}

export function firstOccurrenceDate(rule) {
  const start = toDate(rule.startDate);
  if (rule.frequency === "MONTHLY") {
    const year = start.getUTCFullYear();
    const month = start.getUTCMonth();
    const day = rule.endOfMonth
      ? monthDays(year, month)
      : Math.min(Number(rule.monthlyDay), monthDays(year, month));
    const candidate = `${year}-${pad(month + 1)}-${pad(day)}`;
    if (candidate >= rule.startDate) return candidate;
    const monthIndex = year * 12 + month + Number(rule.interval);
    const nextYear = Math.floor(monthIndex / 12);
    const nextMonth = monthIndex % 12;
    const nextDay = rule.endOfMonth
      ? monthDays(nextYear, nextMonth)
      : Math.min(Number(rule.monthlyDay), monthDays(nextYear, nextMonth));
    return `${nextYear}-${pad(nextMonth + 1)}-${pad(nextDay)}`;
  }
  if (rule.frequency !== "WEEKLY") return iso(start);
  const day = Number(rule.weeklyDay);
  const offset = (day - start.getUTCDay() + 7) % 7;
  return iso(new Date(start.getTime() + offset * DAY));
}

export function firstOccurrenceOnOrAfter(rule, date) {
  let next = firstOccurrenceDate(rule);
  while (next < date && (!rule.endDate || next <= rule.endDate))
    next = nextOccurrenceDate(rule, next);
  return rule.endDate && next > rule.endDate ? null : next;
}

export function nextOccurrenceDate(rule, currentDate) {
  const current = toDate(currentDate);
  if (rule.frequency === "DAILY")
    return iso(new Date(current.getTime() + Number(rule.interval) * DAY));
  if (rule.frequency === "WEEKLY")
    return iso(new Date(current.getTime() + Number(rule.interval) * 7 * DAY));
  const anchor = toDate(rule.startDate);
  if (rule.frequency === "MONTHLY") {
    const monthIndex =
      current.getUTCFullYear() * 12 +
      current.getUTCMonth() +
      Number(rule.interval);
    const year = Math.floor(monthIndex / 12);
    const month = monthIndex % 12;
    const day = rule.endOfMonth
      ? monthDays(year, month)
      : Math.min(
          Number(rule.monthlyDay ?? anchor.getUTCDate()),
          monthDays(year, month),
        );
    return `${year}-${pad(month + 1)}-${pad(day)}`;
  }
  const year = current.getUTCFullYear() + Number(rule.interval);
  const month = anchor.getUTCMonth();
  const day = Math.min(anchor.getUTCDate(), monthDays(year, month));
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

export function generateDueDates(
  rule,
  cursor,
  asOf,
  limit,
  countedOccurrences = 0,
) {
  const dates = [];
  let date = cursor ?? firstOccurrenceDate(rule);
  while (date <= asOf && dates.length < limit) {
    if (rule.endDate && date > rule.endDate) break;
    if (
      rule.maxOccurrences != null &&
      countedOccurrences + dates.length >= rule.maxOccurrences
    )
      break;
    dates.push(date);
    date = nextOccurrenceDate(rule, date);
  }
  const completed =
    (rule.endDate != null && date > rule.endDate) ||
    (rule.maxOccurrences != null &&
      countedOccurrences + dates.length >= rule.maxOccurrences);
  return { dates, nextDate: completed ? null : date, completed };
}
