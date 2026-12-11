"use client";

import { useActionState } from "react";
import { deleteBudgetAction } from "@/app/actions/budgets";

export function DeleteBudgetForm({ budgetId, name }: { budgetId: string; name: string }) {
  const [state, action, pending] = useActionState(deleteBudgetAction, { message: "" });
  return <form action={action} onSubmit={(event) => {
    if (!window.confirm(`Delete “${name}”? This removes only the budget and keeps all transactions.`)) event.preventDefault();
  }} className="delete-form">
    <input type="hidden" name="budgetId" value={budgetId} />
    {state.message && <p className="form-message" role="alert">{state.message}</p>}
    <button className="button danger-button" disabled={pending}>{pending ? "Deleting…" : "Delete budget"}</button>
  </form>;
}
