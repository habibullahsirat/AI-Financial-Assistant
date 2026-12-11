import { getCurrentUser } from "@/lib/auth/session";
import { ensureProfile } from "@/lib/profile/service";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { formatBdt } from "@/lib/finance/money.mjs";
import { formatCalendarDate } from "@/lib/finance/dates";
import { getDashboardSummary } from "@/lib/transactions/service";
import { getTodayDateOnly } from "@/lib/finance/dates";
import { listCurrentBudgets } from "@/lib/budgets/service";
import { BudgetProgress } from "@/components/budgets/budget-progress";
import { getDueOccurrences, listRecurringRules } from "@/lib/recurring/service";
import { getGoalDashboard } from "@/lib/goals/service";

async function DashboardContent({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  // This page verifies a Supabase session and reads profile data, so it belongs
  // to the request-time portion of the dashboard rather than the static shell.
  await connection();
  const user = await getCurrentUser();
  if (!user) return null;
  const today = getTodayDateOnly();
  const [profile, summary, currentBudgets, dueOccurrences, recurringRules, goalSummary] = await Promise.all([ensureProfile(user), getDashboardSummary(user.id), listCurrentBudgets(user.id, today), getDueOccurrences(user.id, 3), listRecurringRules(user.id), getGoalDashboard(user.id)]);
  const query = await searchParams;
  return <div className="page-content"><p className="eyebrow"><span className="eyebrow-dot" />YOUR WORKSPACE</p><h1>Good to see you{profile.fullName ? `, ${profile.fullName}` : ""}.</h1>
    <p className="dashboard-intro">Here is your financial activity for {summary.period.label}. Amounts are shown in BDT; no currency conversion is applied.</p>
    {query.error === "signout" && <p className="form-message" role="alert">Sign out could not be confirmed. Please try again.</p>}
    <div className="dashboard-actions"><Link className="button button-small" href="/dashboard/transactions/new">Add transaction <span aria-hidden="true">＋</span></Link><Link href="/dashboard/transactions">All transactions →</Link><Link href="/dashboard/categories">Manage categories →</Link></div>
    <section className="summary-grid" aria-label={`Financial summary for ${summary.period.label}`}>
      <article className="summary-card"><span>Total income</span><strong className="income-text">{formatBdt(summary.income)}</strong><small>{summary.period.label}</small></article>
      <article className="summary-card"><span>Total expenses</span><strong className="expense-text">{formatBdt(summary.expenses)}</strong><small>{summary.period.label}</small></article>
      <article className="summary-card"><span>Net cash flow</span><strong className={summary.net.startsWith("-") ? "expense-text" : "income-text"}>{formatBdt(summary.net)}</strong><small>Income minus expenses</small></article>
      <article className="summary-card"><span>Transactions</span><strong>{summary.count}</strong><small>{summary.period.label}</small></article>
    </section>
    <section className="dashboard-budget-section goal-dashboard"><div className="widget-heading"><div><span className="summary-label">SAVINGS ALLOCATIONS</span><h2>Goal progress</h2></div><div className="dashboard-budget-links"><Link href="/dashboard/goals">All goals →</Link><Link href="/dashboard/goals/new">New goal ＋</Link></div></div><p className="goal-disclaimer">{goalSummary.count} active goals · {formatBdt(goalSummary.allocated)} currently allocated toward {formatBdt(goalSummary.target)} in targets. Allocations are not verified bank balances and are separate from income, expenses, and budgets.</p>{goalSummary.count===0?<p className="muted-empty">No active savings goals yet.</p>:<div className="goal-dashboard-grid">{goalSummary.goals.map((goal)=><Link href={`/dashboard/goals/${goal.id}`} className="goal-dashboard-row" key={goal.id}><span><strong>{goal.name}</strong><small>{goal.percent}% · {formatBdt(goal.savedAmount)} of {formatBdt(goal.targetAmount)}</small></span><progress max="100" value={goal.barPercent}/></Link>)}</div>}</section>
    <section className="dashboard-budget-section"><div className="widget-heading"><div><span className="summary-label">BUDGET PROGRESS</span><h2>Current spending limits</h2></div><div className="dashboard-budget-links"><Link href="/dashboard/budgets">All budgets →</Link><Link href="/dashboard/budgets/new">Create budget ＋</Link></div></div>
      {!currentBudgets.rows.length ? <div className="budget-empty-inline"><p>No budgets cover today. Create a monthly or custom spending limit to track expenses.</p><Link className="button button-small" href="/dashboard/budgets/new">Create a budget</Link></div> : <div className="dashboard-budget-grid">{currentBudgets.rows.map((budget) => <article className="dashboard-budget-card" key={budget.id}><div><Link href={`/dashboard/budgets/${budget.id}`}><strong>{budget.name}</strong></Link><small>{budget.scope === "OVERALL" ? "All expense categories" : budget.category?.name} · {budget.startDate} – {budget.endDate}</small></div><BudgetProgress budget={budget} />{budget.spendingStatus !== "ON_TRACK" && <p className={`budget-alert ${budget.spendingStatus === "EXCEEDED" ? "alert-exceeded" : budget.spendingStatus === "APPROACHING_LIMIT" ? "alert-approaching" : ""}`} role="status">{budget.spendingStatus === "EXCEEDED" ? `Overspending by ${formatBdt(budget.overAmount)}.` : budget.spendingStatus === "APPROACHING_LIMIT" ? "Approaching this spending limit." : "Budget period has not started."}</p>}</article>)}</div>}
    </section>
    <section className="dashboard-budget-section recurring-dashboard"><div className="widget-heading"><div><span className="summary-label">EXPECTED ACTIVITY</span><h2>Recurring schedules</h2></div><div className="dashboard-budget-links"><Link href="/dashboard/recurring">Manage schedules →</Link><Link href="/dashboard/recurring/new">Create ＋</Link></div></div>
      <p className="recurring-expectation-note">Expected amounts are separate from your actual income, expenses, and budget totals until recorded.</p>
      {dueOccurrences.length ? <div className="recurring-list">{dueOccurrences.map((occurrence) => <Link href="/dashboard/recurring" className="recurring-row recurring-rule-row" key={occurrence.id}><div><strong>{occurrence.rule.name}</strong><span>Due {formatCalendarDate(occurrence.scheduledDate)} · {occurrence.rule.category.name}</span></div><strong>{formatBdt(occurrence.rule.amount.toFixed(2))}</strong><span className="recurring-status scheduled">due</span></Link>)}</div> : recurringRules.some((rule) => rule.status === "ACTIVE") ? <p className="muted-empty">Next due: {recurringRules.find((rule) => rule.status === "ACTIVE")?.nextOccurrenceDate ? formatCalendarDate(recurringRules.find((rule) => rule.status === "ACTIVE")!.nextOccurrenceDate!) : "No date set"}. These amounts are not counted as transactions.</p> : <p className="muted-empty">No active recurring schedules.</p>}
    </section>
    {!summary.recent.length ? <section className="finance-empty dashboard-empty"><span className="feature-icon">✳</span><div><h2>Start with your first transaction</h2><p>There is no recorded activity yet. Add income or an expense to see your financial overview grow.</p></div><Link className="button button-small" href="/dashboard/transactions/new">Add transaction</Link></section> : <div className="dashboard-widgets">
      <section className="widget-card"><div className="widget-heading"><div><span className="summary-label">LATEST ACTIVITY</span><h2>Recent transactions</h2></div><Link href="/dashboard/transactions">View all →</Link></div>
        <div className="recent-list">{summary.recent.map((transaction) => <Link className="recent-row" key={transaction.id} href={`/dashboard/transactions/${transaction.id}`}><span className={`recent-type ${transaction.type.toLowerCase()}`} aria-label={transaction.type === "INCOME" ? "Income" : "Expense"}>{transaction.type === "INCOME" ? "+" : "−"}</span><span className="recent-detail"><strong>{transaction.description}</strong><small>{transaction.category.name} · {formatCalendarDate(transaction.transactionDate)}</small></span><strong className={`money-cell ${transaction.type.toLowerCase()}`}>{transaction.type === "INCOME" ? "+" : "−"}{formatBdt(transaction.amount)}</strong></Link>)}</div>
      </section>
      <section className="widget-card"><div className="widget-heading"><div><span className="summary-label">THIS MONTH</span><h2>Expense categories</h2></div><Link href="/dashboard/categories">Manage →</Link></div>
        {summary.categoryExpenses.length ? <div className="category-expense-list">{summary.categoryExpenses.map((category) => <div className="category-expense-row" key={category.id}><span className="category-swatch" style={{ backgroundColor: category.color }} /><span>{category.name}</span><strong>{formatBdt(category.amount)}</strong></div>)}</div> : <p className="muted-empty">No expenses recorded this month.</p>}
      </section>
    </div>}
    <section className="profile-summary dashboard-profile-summary"><div><span className="summary-label">PROFILE</span><strong>{profile.fullName || "Name not set"}</strong><span>{user.email ?? "Email unavailable"}</span></div><Link href="/dashboard/profile">Manage profile →</Link><Link href="/dashboard/security">Account security →</Link></section>
  </div>;
}

export default function DashboardPage(props: { searchParams: Promise<{ error?: string }> }) {
  return <Suspense fallback={<div className="loading-shell">Loading your workspace…</div>}><DashboardContent {...props} /></Suspense>;
}
