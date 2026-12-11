"use client";

import Link from "next/link";
import { useState } from "react";
import { useActionState } from "react";
import type { BudgetActionState } from "@/app/actions/budgets";

type FormAction = (state: BudgetActionState, form: FormData) => Promise<BudgetActionState>;
type CategoryOption = { id: string; name: string };
type InitialBudget = {
  id: string; name: string; scope: "OVERALL" | "CATEGORY"; categoryId: string | null;
  categoryName: string | null; periodType: "MONTHLY" | "CUSTOM"; startDate: string; endDate: string; amount: string;
};

export function BudgetForm({
  action, categories, initial, currentMonth, submitLabel,
}: {
  action: FormAction; categories: CategoryOption[]; initial?: InitialBudget; currentMonth: string; submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, { message: "" });
  const [scope, setScope] = useState<"OVERALL" | "CATEGORY">(initial?.scope ?? "OVERALL");
  const [periodType, setPeriodType] = useState<"MONTHLY" | "CUSTOM">(initial?.periodType ?? "MONTHLY");
  return <form action={formAction} className="finance-form budget-form">
    {initial && <input type="hidden" name="budgetId" value={initial.id} />}
    {!initial && <label className="field"><span>Budget scope</span><select name="scope" value={scope} onChange={(event) => setScope(event.target.value as typeof scope)}><option value="OVERALL">Overall spending</option><option value="CATEGORY">One expense category</option></select></label>}
    {initial && <div className="budget-locked-field"><span>Budget scope</span><strong>{initial.scope === "OVERALL" ? "Overall spending" : `Category · ${initial.categoryName ?? "Unavailable"}`}</strong><small>Scope and category stay fixed after creation.</small></div>}
    {scope === "CATEGORY" && !initial && <label className="field"><span>Expense category</span><select name="categoryId" required defaultValue=""><option value="">Choose an expense category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>}
    <label className="field"><span>Budget name</span><input name="name" maxLength={100} required defaultValue={initial?.name} placeholder="e.g. Monthly household spending" /></label>
    <label className="field"><span>Spending limit (BDT)</span><input name="amount" type="text" inputMode="decimal" autoComplete="off" placeholder="0.00" required defaultValue={initial?.amount} /><small>Enter a positive amount with up to two decimal places.</small></label>
    <label className="field"><span>Budget period</span><select name="periodType" value={periodType} onChange={(event) => setPeriodType(event.target.value as typeof periodType)}><option value="MONTHLY">Calendar month</option><option value="CUSTOM">Custom date range</option></select></label>
    {periodType === "MONTHLY" ? <label className="field"><span>Month</span><input type="month" name="month" required defaultValue={initial?.periodType === "MONTHLY" ? initial.startDate.slice(0, 7) : currentMonth} /></label> : <div className="budget-date-fields"><label className="field"><span>Start date</span><input type="date" name="startDate" required defaultValue={initial?.periodType === "CUSTOM" ? initial.startDate : undefined} /></label><label className="field"><span>End date</span><input type="date" name="endDate" required defaultValue={initial?.periodType === "CUSTOM" ? initial.endDate : undefined} /></label></div>}
    {state.message && <p className={state.success ? "form-message success" : "form-message"} role={state.success ? "status" : "alert"}>{state.message}</p>}
    <div className="form-actions"><button className="button form-button" disabled={pending}>{pending ? "Saving…" : submitLabel}</button><Link className="button button-secondary" href={initial ? `/dashboard/budgets/${initial.id}` : "/dashboard/budgets"}>Cancel</Link></div>
  </form>;
}
