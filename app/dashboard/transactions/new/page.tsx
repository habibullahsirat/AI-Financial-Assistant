import Link from "next/link";
import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { connection } from "next/server";
import { createTransactionAction } from "@/app/actions/transactions";
import { TransactionForm } from "@/components/transactions/transaction-form";
import { requireFinanceUser } from "@/lib/finance/context";
import { getTodayDateOnly } from "@/lib/finance/dates";
import { listCategories } from "@/lib/transactions/service";

async function NewTransactionContent() {
  await connection();
  const user = await requireFinanceUser();
  const categories = await listCategories(user.id);
  return <div className="page-content form-page"><p className="eyebrow"><span className="eyebrow-dot" />NEW ACTIVITY</p><h1>Add a transaction</h1><p className="dashboard-intro">Record income or an expense. Amounts are stored in BDT.</p>
    <section className="settings-card"><TransactionForm action={createTransactionAction} categories={categories} submitLabel="Save transaction" requestKey={randomUUID()} initial={{ type: "EXPENSE", amount: "", categoryId: "", description: "", transactionDate: getTodayDateOnly(), id: "" }} /></section>
    <Link className="back-link" href="/dashboard/transactions">← Back to transactions</Link>
  </div>;
}

export default function NewTransactionPage() {
  return <Suspense fallback={<div className="loading-shell">Loading transaction form…</div>}><NewTransactionContent /></Suspense>;
}
