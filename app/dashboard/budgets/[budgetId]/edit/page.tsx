import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { BudgetForm } from "@/components/budgets/budget-form";
import { updateBudgetAction } from "@/app/actions/budgets";
import { getCurrentMonthRange, formatDateOnly } from "@/lib/finance/dates";
import { requireFinanceUser } from "@/lib/finance/context";
import { getBudgetForOwner } from "@/lib/budgets/service";
import { isUuid } from "@/lib/transactions/rules.mjs";

async function EditBudgetContent({
  params,
}: {
  params: Promise<{ budgetId: string }>;
}) {
  await connection();
  const user = await requireFinanceUser();
  const { budgetId } = await params;
  if (!isUuid(budgetId)) notFound();
  const budget = await getBudgetForOwner(user.id, budgetId);
  if (!budget) notFound();
  const initial = {
    id: budget.id,
    name: budget.name,
    scope: budget.scope,
    categoryId: budget.categoryId,
    categoryName: budget.category?.name ?? null,
    periodType: budget.periodType,
    startDate: formatDateOnly(budget.startDate),
    endDate: formatDateOnly(budget.endDate),
    amount: budget.amount.toFixed(2),
  };
  return (
    <div className="page-content form-page">
      <p className="eyebrow">
        <span className="eyebrow-dot" />
        UPDATE PLAN
      </p>
      <h1>Edit budget</h1>
      <p className="dashboard-intro">
        Scope and category are fixed after creation. The name, limit, and period
        can be changed.
      </p>
      <section className="settings-card">
        <BudgetForm
          action={updateBudgetAction}
          categories={[]}
          initial={initial}
          currentMonth={getCurrentMonthRange().label}
          submitLabel="Save budget"
        />
      </section>
      <Link className="back-link" href={`/dashboard/budgets/${budget.id}`}>
        ← Back to budget
      </Link>
    </div>
  );
}

export default function EditBudgetPage({
  params,
}: {
  params: Promise<{ budgetId: string }>;
}) {
  return (
    <Suspense fallback={<div className="loading-shell">Loading budget…</div>}>
      <EditBudgetContent params={params} />
    </Suspense>
  );
}
