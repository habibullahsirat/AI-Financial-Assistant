import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { updateTransactionAction } from "@/app/actions/transactions";
import { TransactionForm } from "@/components/transactions/transaction-form";
import { requireFinanceUser } from "@/lib/finance/context";
import { formatDateOnly } from "@/lib/finance/dates";
import { isUuid } from "@/lib/transactions/rules.mjs";
import { getTransactionForOwner, listCategories } from "@/lib/transactions/service";

async function EditTransactionContent({ params }: { params: Promise<{ transactionId: string }> }) {
  await connection();
  const user = await requireFinanceUser();
  const { transactionId } = await params;
  if (!isUuid(transactionId)) notFound();
  const [transaction, categories] = await Promise.all([
    getTransactionForOwner(user.id, transactionId), listCategories(user.id),
  ]);
  if (!transaction) notFound();
  return <div className="page-content form-page"><p className="eyebrow"><span className="eyebrow-dot" />EDIT ACTIVITY</p><h1>Edit transaction</h1><p className="dashboard-intro">Update the details below. The record remains attached to your account.</p>
    <section className="settings-card"><TransactionForm action={updateTransactionAction} categories={categories} submitLabel="Save changes" initial={{
      id: transaction.id, type: transaction.type, amount: transaction.amount.toFixed(2), categoryId: transaction.categoryId,
      description: transaction.description, transactionDate: formatDateOnly(transaction.transactionDate),
    }} /></section>
    <Link className="back-link" href={`/dashboard/transactions/${transaction.id}`}>← Cancel and view transaction</Link>
  </div>;
}

export default function EditTransactionPage({ params }: { params: Promise<{ transactionId: string }> }) {
  return <Suspense fallback={<div className="loading-shell">Loading transaction…</div>}><EditTransactionContent params={params} /></Suspense>;
}
