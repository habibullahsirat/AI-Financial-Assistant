import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { requireFinanceUser } from "@/lib/finance/context";
import { listCategories } from "@/lib/transactions/service";
import { getTodayDateOnly, formatCalendarDate } from "@/lib/finance/dates";
import { formatBdt } from "@/lib/finance/money.mjs";
import { getFinancialReport } from "@/lib/reports/service";
import { getGoalReport } from "@/lib/goals/service";
import { parseReportQuery, reportTransactionHref, type ReportQuery } from "@/lib/reports/validation";
import { CategoryBreakdown, TrendChart } from "./report-charts";

const percentText = (change: { difference: string; percent: string | null; baseline: string }, label: string) => change.baseline === "new-activity" ? `${label}: new activity; no previous-period baseline.` : change.baseline === "no-activity" ? `No ${label.toLowerCase()} in either period.` : `${change.difference.startsWith("-") ? "Down" : "Up"} ${change.percent}% (${formatBdt(change.difference.replace("-", ""))}) vs comparison.`;

function exportHref(params: ReportQuery) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (typeof value === "string" && value) query.set(key, value);
  return `/api/dashboard/reports/export?${query.toString()}`;
}

function monthHref(params: ReportQuery, month: string) {
  const query = new URLSearchParams();
  for (const key of ["type", "category", "minAmount", "maxAmount", "q"]) {
    const value = params[key];
    if (typeof value === "string" && value) query.set(key, value);
  }
  query.set("period", "month");
  query.set("month", month);
  return `/dashboard/reports?${query.toString()}`;
}

function summaryCard(label: string, amount: string, href: string, sub: string, tone: string) {
  return <Link className="summary-card report-summary-card" href={href}><span>{label}</span><strong className={tone}>{formatBdt(amount)}</strong><small>{sub}</small></Link>;
}

async function ReportsContent({ searchParams }: { searchParams: Promise<ReportQuery> }) {
  await connection();
  const user = await requireFinanceUser();
  const params = await searchParams;
  const categories = await listCategories(user.id);
  const parsed = parseReportQuery(params, getTodayDateOnly(), categories);
  if (parsed.error || !parsed.period || !parsed.comparison || !parsed.filters) return <div className="page-content wide-content"><p className="eyebrow"><span className="eyebrow-dot" />FINANCIAL ANALYSIS</p><h1>Reports</h1><p className="form-message" role="alert">{parsed.error}</p><Link className="button button-small" href="/dashboard/reports">Reset report filters</Link></div>;
  const [report, goalReport] = await Promise.all([getFinancialReport(user.id, parsed.period, parsed.comparison, parsed.filters), getGoalReport(user.id, parsed.period.start, parsed.period.end)]);
  const txHref = reportTransactionHref(parsed.period, parsed.filters);
  const monthNav = parsed.period.mode === "month" ? (() => { const [year, month] = parsed.period!.start.split("-").map(Number); const previous = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7); const next = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7); return { previous, next }; })() : null;
  const exportUrl = exportHref(params);
  const largestCategory = report.categories[0];
  const periodTitle = parsed.period.mode === "month" ? new Intl.DateTimeFormat("en-BD", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${parsed.period.start}T00:00:00Z`)) : parsed.period.label;
  return <div className="page-content wide-content report-page">
    <div className="page-heading-row"><div><p className="eyebrow"><span className="eyebrow-dot" />FINANCIAL ANALYSIS</p><h1>Reports</h1><p className="page-description">Actual recorded transactions · {periodTitle}. Recurring plans and scheduled occurrences are excluded.</p></div><a className="button button-small" href={exportUrl}>Export filtered CSV ↓</a></div>
    <form className="report-filters" method="get" action="/dashboard/reports">
      <label className="field"><span>Reporting period</span><select name="period" defaultValue={params.period ?? "this-month"}><option value="this-month">This month</option><option value="previous-month">Previous month</option><option value="last-3-months">Last 3 months</option><option value="last-6-months">Last 6 months</option><option value="last-12-months">Last 12 months</option><option value="this-year">This year</option><option value="previous-year">Previous year</option><option value="all">All history (last 10 years)</option><option value="month">Selected month</option><option value="year">Selected year</option><option value="custom">Custom dates</option></select></label>
      <label className="field"><span>Month (selected month)</span><input name="month" type="month" defaultValue={params.month ?? getTodayDateOnly().slice(0, 7)} /></label>
      <label className="field"><span>Year (selected year)</span><input name="year" type="number" min="1900" max="9998" defaultValue={params.year ?? getTodayDateOnly().slice(0, 4)} /></label>
      <label className="field"><span>Start date (custom)</span><input name="startDate" type="date" defaultValue={params.startDate} /></label><label className="field"><span>End date (custom)</span><input name="endDate" type="date" defaultValue={params.endDate} /></label>
      <label className="field"><span>Type</span><select name="type" defaultValue={parsed.filters.type}><option value="">Income and expenses</option><option value="INCOME">Income</option><option value="EXPENSE">Expenses</option></select></label>
      <label className="field"><span>Category</span><select name="category" defaultValue={parsed.filters.categoryId}><option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name} · {category.type.toLowerCase()}</option>)}</select></label>
      <label className="field"><span>Minimum BDT</span><input name="minAmount" inputMode="decimal" defaultValue={parsed.filters.minAmount} /></label><label className="field"><span>Maximum BDT</span><input name="maxAmount" inputMode="decimal" defaultValue={parsed.filters.maxAmount} /></label>
      <label className="field"><span>Description search</span><input name="q" maxLength={100} defaultValue={parsed.filters.search} /></label>
      <label className="field"><span>Compare start (optional)</span><input name="compareStart" type="date" defaultValue={params.compareStart} /></label><label className="field"><span>Compare end (optional)</span><input name="compareEnd" type="date" defaultValue={params.compareEnd} /></label>
      <div className="report-filter-buttons"><button className="button button-small" type="submit">Update report</button><Link href="/dashboard/reports">Reset</Link></div>
    </form>
    {monthNav && <nav className="report-period-nav" aria-label="Month navigation"><Link href={monthHref(params, monthNav.previous)}>← Previous month</Link><strong>{periodTitle}</strong><Link href={monthHref(params, monthNav.next)}>Next month →</Link></nav>}
    <p className="report-period-caption">{formatCalendarDate(new Date(`${parsed.period.start}T00:00:00Z`))} – {formatCalendarDate(new Date(`${parsed.period.end}T00:00:00Z`))} ({report.dayCount} calendar days). Compared with {formatCalendarDate(new Date(`${report.comparisonPeriod.start}T00:00:00Z`))} – {formatCalendarDate(new Date(`${report.comparisonPeriod.end}T00:00:00Z`))} ({Math.floor((new Date(`${report.comparisonPeriod.end}T00:00:00Z`).getTime() - new Date(`${report.comparisonPeriod.start}T00:00:00Z`).getTime()) / 86400000) + 1} days).{report.dayCount !== Math.floor((new Date(`${report.comparisonPeriod.end}T00:00:00Z`).getTime() - new Date(`${report.comparisonPeriod.start}T00:00:00Z`).getTime()) / 86400000) + 1 && " Period lengths differ; totals are not normalized."}</p>
    <section className="summary-grid report-summary-grid" aria-label="Report totals">{summaryCard("Total income", report.totals.income, reportTransactionHref(parsed.period, parsed.filters, { type: "INCOME" }), `${report.totals.incomeCount} transactions`, "income-text")}{summaryCard("Total expenses", report.totals.expenses, reportTransactionHref(parsed.period, parsed.filters, { type: "EXPENSE" }), `${report.totals.expenseCount} transactions`, "expense-text")}{summaryCard("Net cash flow", report.totals.net, txHref, "Income minus expenses", new Prisma.Decimal(report.totals.net).isNegative() ? "expense-text" : "income-text")}{summaryCard("Average daily expenses", report.totals.averageDailyExpenses, reportTransactionHref(parsed.period, parsed.filters, { type: "EXPENSE" }), `Total divided by ${report.dayCount} calendar days`, "")}</section>
    <section className="report-card goal-report-card"><div className="report-section-heading"><div><span className="summary-label">SAVINGS GOALS · {parsed.period.label}</span><h2>Recorded goal activity</h2></div><Link href="/dashboard/goals">Manage goals →</Link></div><p className="report-chart-help">Goal allocations are separate from actual income, expenses, and budgets.</p><div className="goal-rate-grid"><div><span>Contributions</span><strong>{formatBdt(goalReport.contributions)}</strong><small>{goalReport.contributionCount} entries</small></div><div><span>Withdrawals</span><strong>{formatBdt(goalReport.withdrawals)}</strong><small>{goalReport.withdrawalCount} entries</small></div><div><span>Net goal activity</span><strong>{formatBdt(goalReport.net)}</strong><small>Contributions minus withdrawals</small></div><div><span>Active goal allocations</span><strong>{formatBdt(goalReport.allocated)}</strong><small>{goalReport.activeGoals} active goals · current total</small></div></div>{goalReport.goals.length>0&&<div className="goal-report-list">{goalReport.goals.map((goal)=><Link href={`/dashboard/goals/${goal.id}`} key={goal.id}><span>{goal.name}<small>{goal.percent}% of {formatBdt(goal.targetAmount)}</small></span><strong>{formatBdt(goal.savedAmount)}</strong></Link>)}</div>}</section>
    <section className="report-comparisons"><article className="report-card"><span className="summary-label">PERIOD COMPARISON</span><h2>Income and expenses</h2><p><strong>Income:</strong> {percentText(report.changes.income, "Income")}</p><p><strong>Expenses:</strong> {percentText(report.changes.expenses, "Expenses")}</p><p><strong>Net flow:</strong> {percentText(report.changes.net, "Net flow")}</p><small>Changes are descriptive; higher expenses are not labeled as an improvement.</small></article><article className="report-card"><span className="summary-label">LARGEST EXPENSE</span><h2>{report.largestExpense ? <Link href={`/dashboard/transactions/${report.largestExpense.id}`}>{report.largestExpense.description}</Link> : "No expenses recorded"}</h2>{report.largestExpense && <p>{formatBdt(report.largestExpense.amount)} · {report.largestExpense.category} · {formatCalendarDate(new Date(`${report.largestExpense.date}T00:00:00Z`))}</p>}<small>{report.totals.expenseCount ? `${report.totals.expenseCount} actual expense transactions in the selected report.` : "This period has no expense activity."}</small></article></section>
    <section className="report-insights"><span className="summary-label">DATA-BASED OBSERVATIONS</span><ul>{new Prisma.Decimal(report.totals.income).greaterThan(report.totals.expenses) && <li>Recorded income exceeded recorded expenses by {formatBdt(report.totals.net)}.</li>}{new Prisma.Decimal(report.totals.expenses).greaterThan(report.totals.income) && <li>Recorded expenses exceeded recorded income by {formatBdt(report.totals.net.replace("-", ""))}.</li>}{largestCategory && <li>{largestCategory.name} was the largest expense category at {formatBdt(largestCategory.amount)} ({largestCategory.share}% of recorded expenses).</li>}{report.changes.expenses.baseline === "comparable" && report.changes.expenses.difference !== "0.00" && <li>Expenses were {report.changes.expenses.difference.startsWith("-") ? "lower" : "higher"} than the comparison period by {formatBdt(report.changes.expenses.difference.replace("-", ""))} ({report.changes.expenses.percent}%).</li>}{report.monthlyAnalysis && <>{report.monthlyAnalysis.highest && <li>Highest spending month: {new Intl.DateTimeFormat("en-BD", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${report.monthlyAnalysis.highest.date}T00:00:00Z`))} at {formatBdt(report.monthlyAnalysis.highest.amount)}.</li>}{report.monthlyAnalysis.lowest && <li>Lowest spending month: {new Intl.DateTimeFormat("en-BD", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${report.monthlyAnalysis.lowest.date}T00:00:00Z`))} at {formatBdt(report.monthlyAnalysis.lowest.amount)}.</li>}<li>Average monthly expenses: {formatBdt(report.monthlyAnalysis.averageExpenses)} across {report.monthlyAnalysis.months} calendar months.</li></>}{report.budgets.filter((budget) => budget.utilization !== null && Number(budget.utilization) >= 80).map((budget) => <li key={budget.id}>{budget.utilization && Number(budget.utilization) > 100 ? `${budget.name} is over its limit by ${formatBdt(budget.over)}.` : `${budget.name} has used ${budget.utilization}% of its limit.`}</li>)}</ul>{!report.totals.incomeCount && !report.totals.expenseCount && <p>No transaction-based insights are available for this period.</p>}</section>
    <TrendChart rows={report.trends} period={parsed.period} filters={parsed.filters} />
    <div className="report-two-column"><CategoryBreakdown rows={report.categories} period={parsed.period} filters={parsed.filters} /><CategoryBreakdown rows={report.incomeCategories} period={parsed.period} filters={parsed.filters} title="Income by category" type="INCOME" /></div>
    <section className="report-card"><div className="report-section-heading"><div><span className="summary-label">BUDGET CONTEXT</span><h2>Budget versus actual expenses</h2></div><Link href="/dashboard/budgets">Manage budgets →</Link></div><p className="report-chart-help">Actuals are transactions inside both the selected report dates and the budget dates. For partial overlap, the full budget limit is shown without proration. Overlapping budgets are separate views and are never added to report expenses.</p>{!report.budgets.length ? <p className="report-empty">No budgets overlap these dates, or expense-only budgets do not apply to the current type filter.</p> : <div className="report-budget-list">{report.budgets.map((budget) => <Link href={`/dashboard/budgets/${budget.id}`} className="report-budget-row" key={budget.id}><span><strong>{budget.name}</strong><small>{budget.scope === "OVERALL" ? "Overall" : budget.category} · {budget.startDate} – {budget.endDate}</small></span><span>Actual {formatBdt(budget.actual)} / Limit {formatBdt(budget.amount)}<small>{budget.utilization === null ? "No limit" : `${budget.utilization}% used`}{budget.over !== "0.00" ? ` · over by ${formatBdt(budget.over)}` : ` · ${formatBdt(budget.remaining)} remaining`}</small></span></Link>)}</div>}</section>
    <section className="report-card report-drilldown"><div><span className="summary-label">RECONCILE YOUR REPORT</span><h2>Underlying transactions</h2><p>{report.totals.incomeCount + report.totals.expenseCount} matching transaction records contribute to the totals above.</p></div><Link className="button button-small" href={txHref}>View filtered transactions →</Link></section>
  </div>;
}

export default function ReportsPage({ searchParams }: { searchParams: Promise<ReportQuery> }) {
  return <Suspense fallback={<div className="loading-shell">Loading financial report…</div>}><ReportsContent searchParams={searchParams} /></Suspense>;
}
