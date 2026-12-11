import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { BudgetForm } from "@/components/budgets/budget-form";
import { createBudgetAction } from "@/app/actions/budgets";
import { getCurrentMonthRange } from "@/lib/finance/dates";
import { requireFinanceUser } from "@/lib/finance/context";
import { listCategories } from "@/lib/transactions/service";

async function NewBudgetContent() {
  await connection();
  const user = await requireFinanceUser();
  const categories = await listCategories(user.id);
  return (
    <div className="page-content form-page">
      <p className="eyebrow">
        <span className="eyebrow-dot" />
        SPENDING PLAN
      </p>
      <h1>Create a budget</h1>
      <p className="dashboard-intro">
        A budget is a spending limit. Only expenses dated in the selected period
        count toward it.
      </p>
      <section className="settings-card">
        <BudgetForm
          action={createBudgetAction}
          categories={categories.filter(
            (category) => category.type === "EXPENSE",
          )}
          currentMonth={getCurrentMonthRange().label}
          submitLabel="Create budget"
        />
      </section>
      <Link className="back-link" href="/dashboard/budgets">
        ← Back to budgets
      </Link>
    </div>
  );
}

export default function NewBudgetPage() {
  return (
    <Suspense
      fallback={<div className="loading-shell">Loading budget form…</div>}
    >
      <NewBudgetContent />
    </Suspense>
  );
}
