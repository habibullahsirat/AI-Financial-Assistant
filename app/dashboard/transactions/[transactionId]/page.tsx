import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireFinanceUser } from "@/lib/finance/context";
import { formatBdt } from "@/lib/finance/money.mjs";
import { formatCalendarDate } from "@/lib/finance/dates";
import { isUuid } from "@/lib/transactions/rules.mjs";
import { getTransactionForOwner } from "@/lib/transactions/service";

async function TransactionDetails({ params }: { params: Promise<{ transactionId: string }> }) {
  await connection();
  const user = await requireFinanceUser();
  const { transactionId } = await params;
  if (!isUuid(transactionId)) notFound();
  const transaction = await getTransactionForOwner(user.id, transactionId);
  if (!transaction) notFound();
  return <div className="page-content form-page"><p className="eyebrow"><span className="eyebrow-dot" />TRANSACTION DETAILS</p><div className="page-heading-row"><div><h1>{transaction.description}</h1><p className="dashboard-intro">Recorded on {formatCalendarDate(transaction.transactionDate)}.</p></div><span className={`type-pill ${transaction.type.toLowerCase()}`}>{transaction.type === "INCOME" ? "Income" : "Expense"}</span></div>
    <section className="settings-card detail-card"><dl>
      <div><dt>Amount</dt><dd className={`money-cell ${transaction.type.toLowerCase()}`}>{transaction.type === "INCOME" ? "+" : "−"}{formatBdt(transaction.amount.toFixed(2))}</dd></div>
      <div><dt>Category</dt><dd><span className="category-inline"><i style={{ backgroundColor: transaction.category.color }} />{transaction.category.name}</span></dd></div>
      <div><dt>Transaction date</dt><dd>{formatCalendarDate(transaction.transactionDate)}</dd></div>
      <div><dt>Created</dt><dd>{new Intl.DateTimeFormat("en-BD", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" }).format(transaction.createdAt)}</dd></div>
      <div><dt>Last updated</dt><dd>{new Intl.DateTimeFormat("en-BD", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" }).format(transaction.updatedAt)}</dd></div>
    </dl><div className="detail-actions"><Link className="button button-small" href={`/dashboard/transactions/${transaction.id}/edit`}>Edit transaction</Link><Link className="button button-secondary button-small" href={`/dashboard/transactions/${transaction.id}/delete`}>Delete</Link><Link className="back-link" href="/dashboard/transactions">All transactions</Link></div></section>
  </div>;
}

export default function TransactionDetailPage({ params }: { params: Promise<{ transactionId: string }> }) {
  return <Suspense fallback={<div className="loading-shell">Loading transaction…</div>}><TransactionDetails params={params} /></Suspense>;
}
