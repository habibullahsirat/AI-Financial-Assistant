import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { DeleteBudgetForm } from "@/components/budgets/delete-budget-form";
import { formatBdt } from "@/lib/finance/money.mjs";
import { requireFinanceUser } from "@/lib/finance/context";
import { getBudgetForOwner } from "@/lib/budgets/service";
import { isUuid } from "@/lib/transactions/rules.mjs";

async function DeleteBudgetContent({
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
  return (
    <div className="page-content form-page">
      <p className="eyebrow">
        <span className="eyebrow-dot" />
        REMOVE PLAN
      </p>
      <h1>Delete budget</h1>
      <section className="settings-card delete-confirm-card">
        <strong>{budget.name}</strong>
        <span>
          This deletes the spending limit only. Your transactions remain
          unchanged.
        </span>
        <b>{formatBdt(budget.amount.toFixed(2))}</b>
        <DeleteBudgetForm budgetId={budget.id} name={budget.name} />
      </section>
      <Link className="back-link" href={`/dashboard/budgets/${budget.id}`}>
        ← Keep this budget
      </Link>
    </div>
  );
}

export default function DeleteBudgetPage({
  params,
}: {
  params: Promise<{ budgetId: string }>;
}) {
  return (
    <Suspense fallback={<div className="loading-shell">Loading budget…</div>}>
      <DeleteBudgetContent params={params} />
    </Suspense>
  );
}
