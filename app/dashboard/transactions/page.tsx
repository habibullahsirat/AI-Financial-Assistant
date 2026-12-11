import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireFinanceUser } from "@/lib/finance/context";
import { formatBdt } from "@/lib/finance/money.mjs";
import { formatCalendarDate } from "@/lib/finance/dates";
import { listCategories, listTransactions } from "@/lib/transactions/service";
import { parseTransactionListFilters, type QueryParamRecord } from "@/lib/transactions/query";

function current(params: QueryParamRecord, key: string) {
  const value = params[key];
  return typeof value === "string" ? value : "";
}

function pageHref(params: QueryParamRecord, page: number) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key === "page" || typeof value !== "string" || !value) continue;
    query.set(key, value);
  }
  query.set("page", String(page));
  return `/dashboard/transactions?${query.toString()}`;
}

async function TransactionsContent({ searchParams }: { searchParams: Promise<QueryParamRecord> }) {
  await connection();
  const user = await requireFinanceUser();
  const params = await searchParams;
  const categories = await listCategories(user.id);
  const parsed = parseTransactionListFilters(params, categories);
  const result = await listTransactions(user.id, parsed.filters);

  return <div className="page-content wide-content">
    <div className="page-heading-row"><div><p className="eyebrow"><span className="eyebrow-dot" />ACTIVITY</p><h1>Transactions</h1><p className="dashboard-intro">Your income and expenses, in one place.</p></div><Link className="button" href="/dashboard/transactions/new">Add transaction <span aria-hidden="true">＋</span></Link></div>
    {parsed.error && <p className="form-message" role="alert">{parsed.error}</p>}
    {current(params, "status") === "deleted" && <p className="form-message success" role="status">Transaction deleted.</p>}
    <form className="transaction-filters" method="get" action="/dashboard/transactions">
      <label className="field"><span>Search</span><input name="q" maxLength={100} defaultValue={parsed.filters.search} placeholder="Description or category" /></label>
      <label className="field"><span>Type</span><select name="type" defaultValue={parsed.filters.type ?? ""}><option value="">All types</option><option value="INCOME">Income</option><option value="EXPENSE">Expense</option></select></label>
      <label className="field"><span>Category</span><select name="category" defaultValue={parsed.filters.categoryId ?? ""}><option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name} · {category.type.toLowerCase()}</option>)}</select></label>
      <label className="field"><span>From</span><input name="startDate" type="date" defaultValue={parsed.filters.startDate} /></label>
      <label className="field"><span>To</span><input name="endDate" type="date" defaultValue={parsed.filters.endDate} /></label>
      <label className="field"><span>Min BDT</span><input name="minAmount" inputMode="decimal" defaultValue={parsed.filters.minAmount} /></label>
      <label className="field"><span>Max BDT</span><input name="maxAmount" inputMode="decimal" defaultValue={parsed.filters.maxAmount} /></label>
      <label className="field"><span>Sort by</span><select name="sort" defaultValue={parsed.filters.sort}><option value="transactionDate">Transaction date</option><option value="createdAt">Created date</option><option value="amount">Amount</option><option value="description">Description</option></select></label>
      <label className="field"><span>Order</span><select name="direction" defaultValue={parsed.filters.direction}><option value="desc">Descending</option><option value="asc">Ascending</option></select></label>
      <label className="field"><span>Rows</span><select name="pageSize" defaultValue={String(parsed.filters.pageSize)}><option value="10">10</option><option value="20">20</option><option value="50">50</option></select></label>
      <div className="filter-actions"><button className="button button-small">Apply filters</button><Link className="filter-reset" href="/dashboard/transactions">Clear</Link></div>
    </form>
    <section className="transaction-list-card">
      <div className="list-caption"><strong>{result.totalCount} transaction{result.totalCount === 1 ? "" : "s"}</strong><span>Page {result.page} of {result.pageCount}</span></div>
      {result.rows.length === 0 ? <div className="finance-empty"><h2>No transactions found</h2><p>{result.totalCount === 0 ? "Add your first transaction to start building your financial picture." : "Try adjusting or clearing your filters."}</p>{result.totalCount === 0 && <Link className="button button-small" href="/dashboard/transactions/new">Add transaction</Link>}</div> : <>
        <div className="transaction-table-wrap"><table className="transaction-table"><thead><tr><th scope="col">Activity</th><th scope="col">Category</th><th scope="col">Date</th><th scope="col" className="amount-column">Amount</th><th scope="col">Action</th></tr></thead><tbody>
          {result.rows.map((transaction) => <tr key={transaction.id}>
            <td><span className={`type-pill ${transaction.type.toLowerCase()}`}>{transaction.type === "INCOME" ? "Income" : "Expense"}</span><Link className="transaction-description" href={`/dashboard/transactions/${transaction.id}`}>{transaction.description}</Link></td>
            <td><span className="category-inline"><i style={{ backgroundColor: transaction.category.color }} />{transaction.category.name}</span></td>
            <td>{formatCalendarDate(transaction.transactionDate)}</td>
            <td className={`money-cell ${transaction.type.toLowerCase()}`}>{transaction.type === "INCOME" ? "+" : "−"}{formatBdt(transaction.amount.toFixed(2))}</td>
            <td><Link className="table-action" href={`/dashboard/transactions/${transaction.id}`}>View</Link></td>
          </tr>)}
        </tbody></table></div>
        <nav className="pagination" aria-label="Transaction pages">
          <span>Showing page {result.page} of {result.pageCount}</span>
          <div>{result.page > 1 && <Link href={pageHref(params, result.page - 1)}>Previous</Link>}{result.page < result.pageCount && <Link href={pageHref(params, result.page + 1)}>Next</Link>}</div>
        </nav>
      </>}
    </section>
  </div>;
}

export default function TransactionsPage({ searchParams }: { searchParams: Promise<QueryParamRecord> }) {
  return <Suspense fallback={<div className="loading-shell">Loading transactions…</div>}><TransactionsContent searchParams={searchParams} /></Suspense>;
}
