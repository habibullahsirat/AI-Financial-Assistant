"use client";

import Link from "next/link";
import { useState } from "react";
import { useActionState } from "react";
import type { TransactionType } from "@/generated/prisma/client";
import type { FinanceActionState } from "@/app/actions/transactions";

type CategoryOption = { id: string; name: string; type: TransactionType };
type FormAction = (state: FinanceActionState, form: FormData) => Promise<FinanceActionState>;

export function TransactionForm({
  action, categories, initial, submitLabel, requestKey,
}: {
  action: FormAction;
  categories: CategoryOption[];
  initial?: { id: string; type: TransactionType; amount: string; categoryId: string; description: string; transactionDate: string };
  submitLabel: string;
  requestKey?: string;
}) {
  const [state, formAction, pending] = useActionState(action, { message: "" });
  const [type, setType] = useState<TransactionType>(initial?.type ?? "EXPENSE");
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "");
  const visibleCategories = categories.filter((category) => category.type === type);

  return <form action={formAction} className="finance-form">
    {initial?.id && <input type="hidden" name="transactionId" value={initial.id} />}
    {requestKey && <input type="hidden" name="requestKey" value={requestKey} />}
    <label className="field"><span>Transaction type</span><select name="type" value={type} onChange={(event) => { setType(event.target.value as TransactionType); setCategoryId(""); }}>
      <option value="EXPENSE">Expense</option><option value="INCOME">Income</option>
    </select></label>
    <label className="field"><span>Amount (BDT)</span><input name="amount" type="text" inputMode="decimal" autoComplete="off" placeholder="0.00" required defaultValue={initial?.amount} aria-describedby="amount-help" /></label>
    <p id="amount-help" className="field-help">Enter a positive amount with up to two decimal places.</p>
    <label className="field"><span>Category</span><select name="categoryId" value={categoryId} onChange={(event) => setCategoryId(event.target.value)} required>
      <option value="">Choose a category</option>{visibleCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
    </select></label>
    <label className="field"><span>Description</span><input name="description" type="text" maxLength={200} required defaultValue={initial?.description} placeholder="What was this for?" /></label>
    <label className="field"><span>Transaction date</span><input name="transactionDate" type="date" required defaultValue={initial?.transactionDate} /></label>
    {state.message && <p className={state.success ? "form-message success" : "form-message"} role={state.success ? "status" : "alert"}>{state.message}</p>}
    <div className="form-actions"><button className="button form-button" disabled={pending}>{pending ? "Saving…" : submitLabel}</button><Link className="button button-secondary" href="/dashboard/transactions">Cancel</Link></div>
  </form>;
}
