import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { BudgetProgress } from "@/components/budgets/budget-progress";
import { formatBdt } from "@/lib/finance/money.mjs";
import { formatCalendarDate, getTodayDateOnly } from "@/lib/finance/dates";
import { requireFinanceUser } from "@/lib/finance/context";
import { getBudgetDetail } from "@/lib/budgets/service";
import { isUuid } from "@/lib/transactions/rules.mjs";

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

async function BudgetDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ budgetId: string }>;
  searchParams: Promise<{ created?: string; updated?: string }>;
}) {
  await connection();
  const user = await requireFinanceUser();
  const { budgetId } = await params;
  if (!isUuid(budgetId)) notFound();
  const [budget, query] = await Promise.all([
    getBudgetDetail(user.id, budgetId, getTodayDateOnly()),
    searchParams,
  ]);
  if (!budget) notFound();
  return (
    <div className="page-content wide-content">
      <div className="page-heading-row">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-dot" />
            BUDGET DETAIL
          </p>
          <h1>{budget.name}</h1>
          <p className="dashboard-intro">
            {budget.scope === "OVERALL"
              ? "All expense categories"
              : (budget.category?.name ?? "Expense category")}{" "}
            · {periodLabel(budget)}
          </p>
        </div>
        <Link
          className="button button-small"
          href={`/dashboard/budgets/${budget.id}/edit`}
        >
          Edit budget
        </Link>
      </div>
      {query.created === "1" && (
        <p className="form-message success" role="status">
          Budget created.
        </p>
      )}
      {query.updated === "1" && (
        <p className="form-message success" role="status">
          Budget updated.
        </p>
      )}
      <section className="budget-detail-summary">
        <div className="budget-limit-card">
          <span className="summary-label">SPENDING LIMIT</span>
          <strong>{formatBdt(budget.amount)}</strong>
          <span>
            {budget.periodType === "MONTHLY"
              ? "Calendar month"
              : "Inclusive date range"}
          </span>
        </div>
        <BudgetProgress budget={budget} />
      </section>
      <div className="budget-detail-actions">
        <Link href={`/dashboard/budgets/${budget.id}/edit`}>Edit</Link>
        <Link
          className="text-danger"
          href={`/dashboard/budgets/${budget.id}/delete`}
        >
          Delete budget
        </Link>
        <Link href="/dashboard/budgets">All budgets →</Link>
      </div>
      <section className="transaction-list-card budget-expense-card">
        <div className="list-caption">
          <strong>Expenses in this period</strong>
          <span>Based on transaction date · latest 50</span>
        </div>
        {!budget.transactions.length ? (
          <div className="finance-empty">
            <h2>No expenses in this period</h2>
            <p>
              New or edited transactions will update this budget automatically.
            </p>
          </div>
        ) : (
          <div className="transaction-table-wrap">
            <table className="transaction-table">
              <thead>
                <tr>
                  <th scope="col">Description</th>
                  <th scope="col">Category</th>
                  <th scope="col">Transaction date</th>
                  <th scope="col" className="amount-column">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {budget.transactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td>
                      <Link
                        className="transaction-description"
                        href={`/dashboard/transactions/${transaction.id}`}
                      >
                        {transaction.description}
                      </Link>
                    </td>
                    <td>
                      <span className="category-inline">
                        <i
                          style={{
                            backgroundColor: transaction.category.color,
                          }}
                        />
                        {transaction.category.name}
                      </span>
                    </td>
                    <td>{formatCalendarDate(transaction.transactionDate)}</td>
                    <td className="money-cell expense">
                      {formatBdt(transaction.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default function BudgetDetailPage(props: {
  params: Promise<{ budgetId: string }>;
  searchParams: Promise<{ created?: string; updated?: string }>;
}) {
  return (
    <Suspense fallback={<div className="loading-shell">Loading budget…</div>}>
      <BudgetDetailContent {...props} />
    </Suspense>
  );
}
