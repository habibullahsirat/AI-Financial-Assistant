import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { DeleteTransactionForm } from "@/components/transactions/delete-transaction-form";
import { requireFinanceUser } from "@/lib/finance/context";
import { formatBdt } from "@/lib/finance/money.mjs";
import { formatCalendarDate } from "@/lib/finance/dates";
import { isUuid } from "@/lib/transactions/rules.mjs";
import { getTransactionForOwner } from "@/lib/transactions/service";

async function DeleteTransactionContent({ params }: { params: Promise<{ transactionId: string }> }) {
  await connection();
  const user = await requireFinanceUser();
  const { transactionId } = await params;
  if (!isUuid(transactionId)) notFound();
  const transaction = await getTransactionForOwner(user.id, transactionId);
  if (!transaction) notFound();
  return <div className="page-content form-page"><p className="eyebrow"><span className="eyebrow-dot" />CONFIRM DELETE</p><h1>Delete transaction?</h1><p className="dashboard-intro">This removes the transaction record. Your category and other financial history stay intact.</p>
    <section className="settings-card delete-confirm-card"><strong>{transaction.description}</strong><span>{transaction.type === "INCOME" ? "Income" : "Expense"} · {transaction.category.name} · {formatCalendarDate(transaction.transactionDate)}</span><b>{formatBdt(transaction.amount.toFixed(2))}</b>
      <div className="detail-actions"><DeleteTransactionForm transactionId={transaction.id} /><Link className="button button-secondary" href={`/dashboard/transactions/${transaction.id}`}>Cancel</Link></div>
    </section>
  </div>;
}

export default function DeleteTransactionPage({ params }: { params: Promise<{ transactionId: string }> }) {
  return <Suspense fallback={<div className="loading-shell">Loading confirmation…</div>}><DeleteTransactionContent params={params} /></Suspense>;
}
