import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireFinanceUser } from "@/lib/finance/context";
import { formatBdt } from "@/lib/finance/money.mjs";
import { formatCalendarDate } from "@/lib/finance/dates";
import { getDueOccurrences, listRecurringRules } from "@/lib/recurring/service";
import { materializeMyDueAction, recordOccurrenceAction, skipOccurrenceAction } from "@/app/actions/recurring";

const frequency = (value: string, interval: number) => `${interval > 1 ? `Every ${interval} ` : ""}${value.toLowerCase()}`;

async function RecurringContent({ searchParams }: { searchParams: Promise<{ checked?: string; error?: string }> }) {
  await connection();
  const user = await requireFinanceUser();
  const [rules, due, query] = await Promise.all([listRecurringRules(user.id), getDueOccurrences(user.id), searchParams]);
  return <div className="page-content wide-content"><div className="page-heading-row"><div><p className="eyebrow"><span className="eyebrow-dot" />SCHEDULED FINANCES</p><h1>Recurring schedules</h1><p className="page-description">Plan expected income and expenses. A schedule becomes a financial transaction only when you record it.</p></div><Link className="button button-small" href="/dashboard/recurring/new">New schedule ＋</Link></div>
    {query.checked && <p className="form-message" role="status">Due schedules checked.</p>}{query.error && <p className="form-message" role="alert">That schedule or occurrence could not be updated.</p>}
    <section className="widget-card recurring-due"><div className="widget-heading"><div><span className="summary-label">NEEDS ATTENTION</span><h2>Due occurrences</h2></div><form action={materializeMyDueAction}><button className="button button-small" type="submit">Check due schedules</button></form></div>
      {!due.length ? <p className="muted-empty">Nothing is due. The schedule checker prepares due dates only; it never records a transaction automatically.</p> : <div className="recurring-list">{due.map((item) => <article className="recurring-row" key={item.id}><div><strong>{item.rule.name}</strong><span>{item.rule.category.name} · Due {formatCalendarDate(item.scheduledDate)} · {item.rule.type === "INCOME" ? "Expected income" : "Expected expense"}</span></div><strong>{formatBdt(item.rule.amount.toFixed(2))}</strong>{item.rule.status === "ACTIVE" ? <div className="recurring-controls"><form action={recordOccurrenceAction}><input type="hidden" name="occurrenceId" value={item.id} /><button className="button button-small" type="submit">{item.rule.type === "INCOME" ? "Record received" : "Record paid"}</button></form><form action={skipOccurrenceAction}><input type="hidden" name="occurrenceId" value={item.id} /><button className="text-danger" type="submit">Skip</button></form></div> : <span className="muted-empty">Resume this paused schedule to record.</span>}</article>)}</div>}
    </section>
    <section className="widget-card recurring-rules"><div className="widget-heading"><div><span className="summary-label">YOUR RULES</span><h2>Schedules</h2></div></div>
      {!rules.length ? <div className="finance-empty"><span className="feature-icon">↻</span><div><h2>No recurring schedules yet</h2><p>Create a rule for repeating income or expenses.</p></div><Link className="button button-small" href="/dashboard/recurring/new">Create schedule</Link></div> : <div className="recurring-list">{rules.map((rule) => <Link className="recurring-row recurring-rule-row" href={`/dashboard/recurring/${rule.id}`} key={rule.id}><div><strong>{rule.name}</strong><span>{rule.category.name} · {frequency(rule.frequency, rule.interval)} · {rule.nextOccurrenceDate ? `Next ${formatCalendarDate(rule.nextOccurrenceDate)}` : "No further occurrences"}</span></div><strong className={rule.type === "INCOME" ? "income-text" : "expense-text"}>{formatBdt(rule.amount.toFixed(2))}</strong><span className={`recurring-status ${rule.status.toLowerCase()}`}>{rule.status.toLowerCase()}</span></Link>)}</div>}
    </section>
  </div>;
}

export default function RecurringPage({ searchParams }: { searchParams: Promise<{ checked?: string; error?: string }> }) {
  return <Suspense fallback={<div className="loading-shell">Loading recurring schedules…</div>}><RecurringContent searchParams={searchParams} /></Suspense>;
}
