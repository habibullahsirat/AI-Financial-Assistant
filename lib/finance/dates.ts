import "server-only";

const CALENDAR_TIME_ZONE = "Asia/Dhaka";

function dhakaParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: CALENDAR_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

export function getTodayDateOnly(): string {
  const parts = dhakaParts();
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function getCurrentMonthRange() {
  const { year, month } = dhakaParts();
  const monthNumber = Number(month);
  const lastDay = new Date(Date.UTC(Number(year), monthNumber, 0))
    .toISOString()
    .slice(0, 10);
  return {
    start: `${year}-${month}-01`,
    end: lastDay,
    label: `${year}-${month}`,
  };
}

export function dateOnlyToDatabaseDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function formatDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function formatCalendarDate(value: Date): string {
  return new Intl.DateTimeFormat("en-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(value);
}
