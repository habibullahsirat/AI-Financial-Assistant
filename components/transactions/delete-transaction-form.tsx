"use client";

import { useActionState } from "react";
import { deleteTransactionAction } from "@/app/actions/transactions";

export function DeleteTransactionForm({ transactionId }: { transactionId: string }) {
  const [state, action, pending] = useActionState(deleteTransactionAction, { message: "" });
  return <form action={action} onSubmit={(event) => {
    if (!window.confirm("Delete this transaction? This cannot be undone.")) event.preventDefault();
  }} className="delete-form">
    <input type="hidden" name="transactionId" value={transactionId} />
    {state.message && <p className="form-message" role="alert">{state.message}</p>}
    <button className="button danger-button" disabled={pending}>{pending ? "Deleting…" : "Confirm delete"}</button>
  </form>;
}
