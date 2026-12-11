import "server-only";
import { isUuid } from "@/lib/transactions/rules.mjs";
import {
  comparisonRange,
  dateRangeForReport,
  reportFilterRules,
} from "./rules.mjs";

export type ReportQuery = Record<string, string | string[] | undefined>;
export type ReportPeriod = {
  start: string;
  end: string;
  label: string;
  mode: string;
};
export type ReportFilters = {
  type: string;
  categoryId: string;
  categoryType?: string;
  minAmount: string;
  maxAmount: string;
  search: string;
};
const one = (params: ReportQuery, key: string) =>
  typeof params[key] === "string" ? (params[key] as string) : "";

export function parseReportQuery(
  params: ReportQuery,
  today: string,
  categories: Array<{ id: string; type: string }>,
) {
  const mode = one(params, "period") || "this-month";
  const period = dateRangeForReport(
    {
      period: mode,
      month: one(params, "month"),
      year: one(params, "year"),
      startDate: one(params, "startDate"),
      endDate: one(params, "endDate"),
    },
    today,
  );
  if (!period)
    return {
      period: null,
      comparison: null,
      filters: null,
      error:
        "Choose a valid reporting period. Custom ranges are limited to ten years.",
    };
  const filterResult = reportFilterRules({
    type: one(params, "type"),
    category: one(params, "category"),
    minAmount: one(params, "minAmount"),
    maxAmount: one(params, "maxAmount"),
    q: one(params, "q"),
  });
  if ("error" in filterResult)
    return {
      period,
      comparison: null,
      filters: null,
      error: filterResult.error,
    };
  const filter = filterResult.value;
  const selectedCategory = filter.categoryId
    ? categories.find((category) => category.id === filter.categoryId)
    : undefined;
  if (filter.categoryId && (!isUuid(filter.categoryId) || !selectedCategory))
    return {
      period,
      comparison: null,
      filters: null,
      error: "Choose one of your own categories.",
    };
  const comparison = comparisonRange(period, {
    compareStart: one(params, "compareStart"),
    compareEnd: one(params, "compareEnd"),
    today,
  });
  if (!comparison)
    return {
      period,
      comparison: null,
      filters: null,
      error: "Enter valid comparison dates within ten years.",
    };
  return {
    period,
    comparison,
    filters: {
      ...filter,
      ...(selectedCategory ? { categoryType: selectedCategory.type } : {}),
    },
    error: null,
  };
}

export function reportTransactionHref(
  period: ReportPeriod,
  filters: ReportFilters,
  extra: { type?: string; categoryId?: string } = {},
) {
  const query = new URLSearchParams({
    startDate: period.start,
    endDate: period.end,
  });
  const type = extra.type ?? filters.type;
  const category = extra.categoryId ?? filters.categoryId;
  if (type) query.set("type", type);
  if (category) query.set("category", category);
  if (filters.minAmount) query.set("minAmount", filters.minAmount);
  if (filters.maxAmount) query.set("maxAmount", filters.maxAmount);
  if (filters.search) query.set("q", filters.search);
  return `/dashboard/transactions?${query.toString()}`;
}
