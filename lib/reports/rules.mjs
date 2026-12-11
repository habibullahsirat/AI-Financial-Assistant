import { parseDateOnly } from "../transactions/rules.mjs";
import { decimalToMinorUnits, minorUnitsToDecimal } from "../finance/money.mjs";

const DAY_MS = 86_400_000;
const date = (value) => new Date(`${value}T00:00:00.000Z`);
const iso = (value) => value.toISOString().slice(0, 10);
const endOfMonth = (year, month) => new Date(Date.UTC(year, month + 1, 0));
const shiftMonth = (year, month, amount) => {
  const index = year * 12 + month + amount;
  return [Math.floor(index / 12), index % 12];
};
const pad = (value) => String(value).padStart(2, "0");

export function calendarMonth(value) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  const [year, month] = value.split("-").map(Number);
  return {
    start: `${value}-01`,
    end: iso(endOfMonth(year, month - 1)),
    label: value,
  };
}

export function calendarYear(value) {
  if (!/^\d{4}$/.test(value) || Number(value) < 1900 || Number(value) > 9998)
    return null;
  return { start: `${value}-01-01`, end: `${value}-12-31`, label: value };
}

export function dateRangeForReport(params, today) {
  const mode = params.period ?? "this-month";
  const currentMonth = today.slice(0, 7);
  const [year, month] = currentMonth.split("-").map(Number);
  const result = (start, end, label, periodMode = mode) => ({
    start,
    end,
    label,
    mode: periodMode,
  });
  if (mode === "month") {
    const selected = calendarMonth(params.month ?? currentMonth);
    return selected
      ? result(selected.start, selected.end, selected.label, "month")
      : null;
  }
  if (mode === "year") {
    const selected = calendarYear(params.year ?? String(year));
    if (!selected) return null;
    const isCurrentYear = selected.start.slice(0, 4) === String(year);
    return result(
      selected.start,
      isCurrentYear ? today : selected.end,
      isCurrentYear ? `${selected.label} year to date` : selected.label,
      "year",
    );
  }
  if (mode === "custom") {
    const { startDate, endDate } = params;
    if (
      !parseDateOnly(startDate ?? "") ||
      !parseDateOnly(endDate ?? "") ||
      startDate > endDate
    )
      return null;
    const days = Math.floor((date(endDate) - date(startDate)) / DAY_MS) + 1;
    if (days > 3660) return null;
    return result(startDate, endDate, `${startDate} – ${endDate}`, "custom");
  }
  if (mode === "this-month") {
    const p = calendarMonth(currentMonth);
    return result(p.start, p.end, p.label);
  }
  if (mode === "previous-month") {
    const [y, m] = shiftMonth(year, month - 1, -1);
    const p = calendarMonth(`${y}-${pad(m + 1)}`);
    return result(p.start, p.end, p.label);
  }
  if (["last-3-months", "last-6-months", "last-12-months"].includes(mode)) {
    const count = Number(mode.match(/\d+/)?.[0]);
    const [y, m] = shiftMonth(year, month - 1, -(count - 1));
    const first = calendarMonth(`${y}-${pad(m + 1)}`);
    const last = calendarMonth(currentMonth);
    return result(first.start, last.end, `${first.label} – ${last.label}`);
  }
  if (mode === "this-year") {
    const p = calendarYear(String(year));
    return result(p.start, today, `${p.label} year to date`);
  }
  if (mode === "previous-year") {
    const p = calendarYear(String(year - 1));
    return result(p.start, p.end, p.label);
  }
  if (mode === "all") {
    const [y, m] = shiftMonth(year, month - 1, -119);
    const first = calendarMonth(`${y}-${pad(m + 1)}`);
    const last = calendarMonth(currentMonth);
    return result(
      first.start,
      last.end,
      `${first.label} – ${last.label} (last 10 years)`,
    );
  }
  return null;
}

export function previousEqualRange(period) {
  const length =
    Math.floor((date(period.end) - date(period.start)) / DAY_MS) + 1;
  const end = new Date(date(period.start).getTime() - DAY_MS);
  const start = new Date(end.getTime() - (length - 1) * DAY_MS);
  return {
    start: iso(start),
    end: iso(end),
    label: `${iso(start)} – ${iso(end)}`,
    days: length,
  };
}

export function comparisonRange(period, params = {}) {
  if (params.compareStart || params.compareEnd) {
    if (
      !parseDateOnly(params.compareStart ?? "") ||
      !parseDateOnly(params.compareEnd ?? "") ||
      params.compareStart > params.compareEnd
    )
      return null;
    const days = dateDays(params.compareStart, params.compareEnd);
    if (days > 3660) return null;
    return {
      start: params.compareStart,
      end: params.compareEnd,
      label: `${params.compareStart} – ${params.compareEnd}`,
      days,
      mode: "comparison",
    };
  }
  if (["month", "this-month", "previous-month"].includes(period.mode)) {
    const [year, month] = period.start.split("-").map(Number);
    const [py, pm] = shiftMonth(year, month - 1, -1);
    const previous = calendarMonth(`${py}-${pad(pm + 1)}`);
    if (!previous) return null;
    return {
      ...previous,
      days: dateDays(previous.start, previous.end),
      mode: "comparison",
    };
  }
  if (period.mode === "year" || period.mode === "previous-year") {
    const year = Number(period.start.slice(0, 4)) - 1;
    const previous = calendarYear(String(year));
    if (!previous) return null;
    if (
      period.mode === "year" &&
      period.end < `${period.start.slice(0, 4)}-12-31`
    ) {
      const [, month, day] = period.end.split("-").map(Number);
      const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const end = `${year}-${pad(month)}-${pad(Math.min(day, lastDay))}`;
      return {
        start: previous.start,
        end,
        label: `${previous.start} – ${end} (year to date)`,
        days: dateDays(previous.start, end),
        mode: "comparison",
      };
    }
    return {
      ...previous,
      days: dateDays(previous.start, previous.end),
      mode: "comparison",
    };
  }
  if (period.mode === "this-year") {
    const today = params.today ?? period.end;
    const [, m, d] = today.split("-").map(Number);
    const year = Number(period.start.slice(0, 4)) - 1;
    const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate();
    const end = `${year}-${pad(m)}-${pad(Math.min(d, lastDay))}`;
    return {
      start: `${year}-01-01`,
      end,
      label: `${year}-01-01 – ${end} (year to date)`,
      days: dateDays(`${year}-01-01`, end),
      mode: "comparison",
    };
  }
  if (
    ["last-3-months", "last-6-months", "last-12-months"].includes(period.mode)
  ) {
    const count = Number(period.mode.match(/\d+/)?.[0]);
    const [year, month] = period.start.split("-").map(Number);
    const [py, pm] = shiftMonth(year, month - 1, -count);
    const [ey, em] = shiftMonth(year, month - 1, -1);
    const first = calendarMonth(`${py}-${pad(pm + 1)}`);
    const last = calendarMonth(`${ey}-${pad(em + 1)}`);
    return {
      start: first.start,
      end: last.end,
      label: `${first.label} – ${last.label}`,
      days: dateDays(first.start, last.end),
      mode: "comparison",
    };
  }
  return { ...previousEqualRange(period), mode: "comparison" };
}

export function reportFilterRules(params) {
  const type = params.type ?? "";
  if (type && type !== "INCOME" && type !== "EXPENSE")
    return { error: "Choose a valid transaction type." };
  const minAmount = params.minAmount ?? "";
  const maxAmount = params.maxAmount ?? "";
  const moneyPattern = /^\d{1,10}(?:\.\d{1,2})?$/;
  if (
    (minAmount && !moneyPattern.test(minAmount)) ||
    (maxAmount && !moneyPattern.test(maxAmount))
  )
    return {
      error: "Enter valid amount filters with up to two decimal places.",
    };
  if (
    minAmount &&
    maxAmount &&
    decimalToMinorUnits(
      `${minAmount.includes(".") ? minAmount.padEnd(minAmount.indexOf(".") + 3, "0") : `${minAmount}.00`}`,
    ) >
      decimalToMinorUnits(
        `${maxAmount.includes(".") ? maxAmount.padEnd(maxAmount.indexOf(".") + 3, "0") : `${maxAmount}.00`}`,
      )
  )
    return { error: "Minimum amount must not exceed maximum amount." };
  const search = (params.q ?? "").trim();
  if (search.length > 100)
    return { error: "Search must be 100 characters or fewer." };
  return {
    value: {
      type,
      categoryId: params.category ?? "",
      minAmount,
      maxAmount,
      search,
    },
  };
}

export function compareMoney(current, previous) {
  const currentMinor = decimalToMinorUnits(current);
  const previousMinor = decimalToMinorUnits(previous);
  const difference = currentMinor - previousMinor;
  if (previousMinor === 0n)
    return {
      difference: minorUnitsToDecimal(difference),
      percent: null,
      baseline: currentMinor === 0n ? "no-activity" : "new-activity",
    };
  const basisPoints = (difference * 10000n) / previousMinor;
  const abs = basisPoints < 0n ? -basisPoints : basisPoints;
  const sign = basisPoints < 0n ? "-" : "";
  return {
    difference: minorUnitsToDecimal(difference),
    percent: `${sign}${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`,
    baseline: "comparable",
  };
}

export function calculateCategoryAnalytics(rows, total) {
  const totalMinor = decimalToMinorUnits(total);
  return rows.map((row) => {
    const amountMinor = decimalToMinorUnits(row.amount);
    const share =
      totalMinor === 0n
        ? "0.00"
        : (() => {
            const basisPoints = (
              (amountMinor * 10000n) /
              totalMinor
            ).toString();
            return `${basisPoints.slice(0, -2) || "0"}.${basisPoints.slice(-2).padStart(2, "0")}`;
          })();
    const count = BigInt(row.count);
    const average = count
      ? (amountMinor + count / BigInt(2)) / count
      : BigInt(0);
    return { ...row, share, average: minorUnitsToDecimal(average) };
  });
}

export function dateDays(start, end) {
  return Math.floor((date(end) - date(start)) / DAY_MS) + 1;
}

export function summarizeMoney({
  income,
  expenses,
  incomeCount,
  expenseCount,
  dayCount,
}) {
  const incomeMinor = decimalToMinorUnits(income);
  const expenseMinor = decimalToMinorUnits(expenses);
  const averageDailyMinor =
    dayCount > 0
      ? (expenseMinor + BigInt(Math.floor(dayCount / 2))) / BigInt(dayCount)
      : BigInt(0);
  return {
    income,
    expenses,
    net: minorUnitsToDecimal(incomeMinor - expenseMinor),
    incomeCount,
    expenseCount,
    averageDailyExpenses: minorUnitsToDecimal(averageDailyMinor),
  };
}
