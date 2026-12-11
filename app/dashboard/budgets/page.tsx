import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { BudgetProgress } from "@/components/budgets/budget-progress";
import { formatBdt } from "@/lib/finance/money.mjs";
import { getTodayDateOnly } from "@/lib/finance/dates";
import { requireFinanceUser } from "@/lib/finance/context";
import { listBudgets } from "@/lib/budgets/service";
import {
  parseBudgetListFilters,
  type BudgetQueryParams,
} from "@/lib/budgets/query";
import { listCategories } from "@/lib/transactions/service";

function pageHref(params: BudgetQueryParams, page: number) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (key !== "page" && typeof value === "string" && value)
      query.set(key, value);
  query.set("page", String(page));
  return `/dashboard/budgets?${query.toString()}`;
}

function periodLabel(budget: {
  periodType: string;
  startDate: string;
  endDate: string;
}) {
  if (budget.periodType === "MONTHLY")
    return new Intl.DateTimeFormat("en-BD", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${budget.startDate}T00:00:00.000Z`));
  return `${budget.startDate} – ${budget.endDate}`;
}

async function BudgetsContent({
  searchParams,
}: {
  searchParams: Promise<BudgetQueryParams>;
}) {
  await connection();
  const user = await requireFinanceUser();
  const params = await searchParams;
  const parsed = parseBudgetListFilters({
    ...params,
    ...(params.status === "deleted" ? { status: undefined } : {}),
  });
  const [result, categories] = await Promise.all([
    listBudgets(user.id, parsed.filters, getTodayDateOnly()),
    listCategories(user.id),
  ]);
  return (
    <div className="page-content wide-content">
      <div className="page-heading-row">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-dot" />
            PLAN YOUR SPENDING
          </p>
          <h1>Budgets</h1>
          <p className="dashboard-intro">
            Track real expenses against limits. Overall and category budgets can
            overlap, so they are separate views, not additive totals.
          </p>
        </div>
        <Link className="button" href="/dashboard/budgets/new">
          Create budget <span aria-hidden="true">＋</span>
        </Link>
      </div>
      {parsed.error && (
        <p className="form-message" role="alert">
          {parsed.error}
        </p>
      )}
      {params.status === "deleted" && (
        <p className="form-message success" role="status">
          Budget deleted. Transactions were kept.
        </p>
      )}
      <form className="budget-filters" method="get" action="/dashboard/budgets">
        <label className="field">
          <span>Search name</span>
          <input
            name="q"
            maxLength={100}
            defaultValue={parsed.filters.search}
          />
        </label>
        <label className="field">
          <span>Scope</span>
          <select name="scope" defaultValue={parsed.filters.scope ?? ""}>
            <option value="">All scopes</option>
            <option value="OVERALL">Overall</option>
            <option value="CATEGORY">Category</option>
          </select>
        </label>
        <label className="field">
          <span>Period</span>
          <select
            name="periodType"
            defaultValue={parsed.filters.periodType ?? ""}
          >
            <option value="">All periods</option>
            <option value="MONTHLY">Monthly</option>
            <option value="CUSTOM">Custom dates</option>
          </select>
        </label>
        <label className="field">
          <span>Month</span>
          <input
            name="month"
            type="month"
            defaultValue={parsed.filters.month}
          />
        </label>
        <label className="field">
          <span>Category</span>
          <select
            name="category"
            defaultValue={parsed.filters.categoryId ?? ""}
          >
            <option value="">All categories</option>
            {categories
              .filter((category) => category.type === "EXPENSE")
              .map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          <span>Status</span>
          <select name="status" defaultValue={parsed.filters.status ?? ""}>
            <option value="">All statuses</option>
            <option value="NOT_STARTED">Not started</option>
            <option value="ON_TRACK">On track</option>
            <option value="APPROACHING_LIMIT">Approaching limit</option>
            <option value="EXCEEDED">Exceeded</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </label>
        <label className="field">
          <span>Sort by</span>
          <select name="sort" defaultValue={parsed.filters.sort}>
            <option value="startDate">Period start</option>
            <option value="name">Name</option>
            <option value="amount">Limit</option>
          </select>
        </label>
        <label className="field">
          <span>Order</span>
          <select name="direction" defaultValue={parsed.filters.direction}>
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>
        </label>
        <label className="field">
          <span>Rows</span>
          <select
            name="pageSize"
            defaultValue={String(parsed.filters.pageSize)}
          >
            <option value="10">10</option>
            <option value="20">20</option>
            <option value="50">50</option>
          </select>
        </label>
        <div className="filter-actions">
          <button className="button button-small">Apply filters</button>
          <Link className="filter-reset" href="/dashboard/budgets">
            Clear
          </Link>
        </div>
      </form>
      <section className="budget-grid" aria-label="Budgets">
        {!result.rows.length ? (
          <div className="finance-empty budget-empty">
            <h2>
              {result.totalCount
                ? "No budgets on this page"
                : "No budgets match"}
            </h2>
            <p>
              {result.totalCount
                ? "Try an earlier page or adjust your filters."
                : "Create a spending limit to compare your plan with recorded expenses."}
            </p>
            {result.totalCount === 0 && (
              <Link
                className="button button-small"
                href="/dashboard/budgets/new"
              >
                Create your first budget
              </Link>
            )}
          </div>
        ) : (
          result.rows.map((budget) => (
            <article className="budget-card" key={budget.id}>
              <div className="budget-card-heading">
                <div>
                  <span className="summary-label">
                    {budget.scope === "OVERALL"
                      ? "OVERALL SPENDING"
                      : "CATEGORY LIMIT"}
                  </span>
                  <h2>
                    <Link href={`/dashboard/budgets/${budget.id}`}>
                      {budget.name}
                    </Link>
                  </h2>
                  <p>
                    {budget.category?.name ?? "All expense categories"} ·{" "}
                    {periodLabel(budget)}
                  </p>
                </div>
                <Link
                  className="table-action"
                  href={`/dashboard/budgets/${budget.id}`}
                >
                  Details →
                </Link>
              </div>
              <BudgetProgress budget={budget} />
              <div className="budget-card-footer">
                <span>
                  Limit <strong>{formatBdt(budget.amount)}</strong>
                </span>
                <div>
                  <Link href={`/dashboard/budgets/${budget.id}/edit`}>
                    Edit
                  </Link>
                  <Link href={`/dashboard/budgets/${budget.id}/delete`}>
                    Delete
                  </Link>
                </div>
              </div>
            </article>
          ))
        )}
      </section>
      {result.rows.length > 0 && (
        <nav className="pagination" aria-label="Budget pages">
          <span>
            {result.totalCount} budgets · page {result.page} of{" "}
            {result.pageCount}
          </span>
          <div>
            {result.page > 1 && (
              <Link href={pageHref(params, result.page - 1)}>Previous</Link>
            )}
            {result.page < result.pageCount && (
              <Link href={pageHref(params, result.page + 1)}>Next</Link>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}

export default function BudgetsPage({
  searchParams,
}: {
  searchParams: Promise<BudgetQueryParams>;
}) {
  return (
    <Suspense fallback={<div className="loading-shell">Loading budgets…</div>}>
      <BudgetsContent searchParams={searchParams} />
    </Suspense>
  );
}
