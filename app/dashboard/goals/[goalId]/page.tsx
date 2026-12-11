import Link from "next/link";
import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { requireFinanceUser } from "@/lib/finance/context";
import { getGoalDetail } from "@/lib/goals/service";
import {
  estimatedCompletionDays,
  milestoneProgress,
  observedDailyRate,
  requiredSavingsRates,
} from "@/lib/goals/rules.mjs";
import { formatBdt } from "@/lib/finance/money.mjs";
import { formatCalendarDate, getTodayDateOnly } from "@/lib/finance/dates";
import { contributeGoalAction, withdrawGoalAction } from "@/app/actions/goals";
import { GoalStatusForm } from "@/components/goals/status-form";

async function GoalContent({
  params,
  searchParams,
}: {
  params: Promise<{ goalId: string }>;
  searchParams: Promise<{
    error?: string;
    created?: string;
    updated?: string;
    activity?: string;
  }>;
}) {
  await connection();
  const user = await requireFinanceUser();
  const { goalId } = await params;
  const [goal, query] = await Promise.all([
    getGoalDetail(user.id, goalId),
    searchParams,
  ]);
  if (!goal) notFound();
  const today = getTodayDateOnly();
  const days = goal.targetDate
    ? Math.max(
        0,
        Math.floor(
          (Date.parse(`${goal.targetDate}T00:00:00Z`) -
            Date.parse(`${today}T00:00:00Z`)) /
            86400000,
        ),
      )
    : null;
  const rates =
    days === null
      ? null
      : requiredSavingsRates(goal.targetAmount, goal.savedAmount, days);
  const rate = observedDailyRate(
    goal.activities.map((a) => ({
      type: a.type,
      amount: a.amount,
      activityDate: a.date,
    })),
  );
  const estimateDays = rate
    ? estimatedCompletionDays(goal.remaining, rate)
    : null;
  const completion =
    estimateDays === null
      ? null
      : new Date(Date.parse(`${today}T00:00:00Z`) + estimateDays * 86400000)
          .toISOString()
          .slice(0, 10);
  const milestones = milestoneProgress(goal.percent);
  return (
    <div className="page-content wide-content goals-page">
      <Link href="/dashboard/goals">← All goals</Link>
      <header className="goal-detail-heading">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-dot" />
            SAVINGS GOAL
          </p>
          <h1>{goal.name}</h1>
          {goal.description && (
            <p className="page-description">{goal.description}</p>
          )}
        </div>
        <div className="goal-detail-actions">
          <Link
            className="button button-small"
            href={`/dashboard/goals/${goal.id}/edit`}
          >
            Edit goal
          </Link>
        </div>
      </header>
      {query.error && (
        <p className="form-message" role="alert">
          {query.error}
        </p>
      )}
      {query.created && (
        <p className="goal-notice">
          Goal created. Your starting amount, if entered, is recorded as a
          contribution.
        </p>
      )}
      {query.activity && (
        <p className="goal-notice">
          {query.activity === "already-recorded"
            ? "This submission was already processed; no duplicate activity was added."
            : "Activity recorded successfully."}
        </p>
      )}
      {query.updated && <p className="goal-notice">Goal details updated.</p>}
      <section className="goal-detail-summary">
        <div>
          <span className={`goal-status ${goal.status.toLowerCase()}`}>
            {goal.status.toLowerCase()}
          </span>
          <strong>{formatBdt(goal.savedAmount)}</strong>
          <span>Recorded allocation toward {formatBdt(goal.targetAmount)}</span>
        </div>
        <div className="goal-progress-block">
          <div className="goal-card-foot">
            <span>{goal.percent}% complete</span>
            <span>
              {goal.exceeded !== "0.00"
                ? `${formatBdt(goal.exceeded)} above target`
                : `${formatBdt(goal.remaining)} remaining`}
            </span>
          </div>
          <progress max="100" value={goal.barPercent} />
          {goal.targetDate && (
            <p>
              Target date: {goal.targetDate}
              {days !== null ? ` · ${days} days remaining` : ""}
            </p>
          )}
        </div>
      </section>
      <section className="goal-panel">
        <h2>Milestones</h2>
        <p>
          Thresholds show current progress and can fall below a milestone after
          a withdrawal.
        </p>
        <div className="goal-milestones">
          {milestones.map((m) => (
            <div className={m.reached ? "reached" : ""} key={m.value}>
              <span>{m.reached ? "✓" : "○"}</span>
              <strong>{m.value}%</strong>
            </div>
          ))}
        </div>
      </section>
      {goal.targetDate && (
        <section className="goal-panel">
          <h2>Target-date plan</h2>
          {goal.remaining === "0.00" ? (
            <p>
              This goal has reached its target. Required contribution is ৳0.00.
            </p>
          ) : days === 0 ? (
            <p>
              The target date is today or has passed. A daily rate cannot be
              calculated.
            </p>
          ) : (
            <div className="goal-rate-grid">
              <div>
                <span>Average per day</span>
                <strong>{formatBdt(rates!.daily)}</strong>
              </div>
              <div>
                <span>Average per week</span>
                <strong>{formatBdt(rates!.weekly)}</strong>
              </div>
              <div>
                <span>Average per month</span>
                <strong>{formatBdt(rates!.monthly)}</strong>
              </div>
            </div>
          )}
          <p className="goal-assumption">
            Daily rate is rounded up to the next cent; weekly is seven days and
            monthly uses 365.2425 ÷ 12 days. These are planning estimates, not
            guarantees.
          </p>
          {rate && completion ? (
            <p>
              Historical recorded net pace: {formatBdt(rate)} per day. At that
              observed pace, target completion is estimated around {completion}.
              This projection uses recorded activity only.
              {days !== null && estimateDays !== null && estimateDays > days
                ? " This estimate falls after the target date at the recorded pace."
                : ""}
            </p>
          ) : (
            <p>
              There is not enough history for a reliable pace estimate. Three or
              more activities spanning at least 30 days are required.
            </p>
          )}
        </section>
      )}
      {!["CANCELLED", "PAUSED"].includes(goal.status) && (
        <section className="goal-activity-forms">
          {goal.status === "ACTIVE" && (
            <form
              className="goal-panel goal-form"
              action={contributeGoalAction}
            >
              <h2>Record contribution</h2>
              <input type="hidden" name="goalId" value={goal.id} />
              <input type="hidden" name="requestKey" value={randomUUID()} />
              <label className="field">
                <span>Amount (BDT)</span>
                <input
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                />
              </label>
              <label className="field">
                <span>Date</span>
                <input
                  name="activityDate"
                  type="date"
                  max={today}
                  defaultValue={today}
                  required
                />
              </label>
              <label className="field">
                <span>
                  Note <small>Optional</small>
                </span>
                <input name="note" maxLength={240} />
              </label>
              <button className="button button-small">Add contribution</button>
            </form>
          )}
          <form className="goal-panel goal-form" action={withdrawGoalAction}>
            <h2>Record withdrawal</h2>
            <input type="hidden" name="goalId" value={goal.id} />
            <input type="hidden" name="requestKey" value={randomUUID()} />
            <label className="field">
              <span>Amount (BDT)</span>
              <input
                name="amount"
                type="number"
                min="0.01"
                step="0.01"
                max={goal.savedAmount}
                required
              />
            </label>
            <label className="field">
              <span>Date</span>
              <input
                name="activityDate"
                type="date"
                max={today}
                defaultValue={today}
                required
              />
            </label>
            <label className="field">
              <span>
                Note <small>Optional</small>
              </span>
              <input name="note" maxLength={240} />
            </label>
            <button className="button button-small button-secondary">
              Record withdrawal
            </button>
            <small>
              Withdrawals reduce the goal allocation; they are not automatically
              expenses.
            </small>
          </form>
        </section>
      )}
      <section className="goal-panel">
        <div className="widget-heading">
          <div>
            <span className="summary-label">AUDIT HISTORY</span>
            <h2>Goal activity</h2>
          </div>
          <span>Latest 100 entries</span>
        </div>
        {goal.activities.length ? (
          <div className="goal-history">
            {goal.activities.map((a) => (
              <div className="goal-history-row" key={a.id}>
                <div>
                  <strong>
                    {a.type === "CONTRIBUTION" ? "Contribution" : "Withdrawal"}
                  </strong>
                  <small>
                    {formatCalendarDate(new Date(`${a.date}T00:00:00Z`))}
                    {a.note ? ` · ${a.note}` : ""}
                  </small>
                </div>
                <strong
                  className={
                    a.type === "CONTRIBUTION" ? "income-text" : "expense-text"
                  }
                >
                  {a.type === "CONTRIBUTION" ? "+" : "−"}
                  {formatBdt(a.amount)}
                </strong>
              </div>
            ))}
          </div>
        ) : (
          <p>No activity recorded yet.</p>
        )}
      </section>
      <section className="goal-panel">
        <h2>Goal status</h2>
        <p>
          {goal.status === "PAUSED"
            ? "Paused goals do not accept contributions or withdrawals until resumed."
            : goal.status === "COMPLETED"
              ? "Completed goals preserve their activity. Withdrawals may reduce progress and automatically reopen the goal below its target."
              : goal.status === "CANCELLED"
                ? "Cancelled goals remain in your history and cannot receive further activity."
                : "Contributions that reach the target complete the goal automatically."}
        </p>
        <div className="goal-status-actions">
          {goal.status === "ACTIVE" && (
            <GoalStatusForm id={goal.id} action="pause" label="Pause goal" />
          )}
          {goal.status === "PAUSED" && (
            <GoalStatusForm id={goal.id} action="resume" label="Resume goal" />
          )}
          {goal.status === "COMPLETED" && (
            <GoalStatusForm id={goal.id} action="reopen" label="Reopen goal" />
          )}
          {goal.status !== "CANCELLED" && (
            <GoalStatusForm id={goal.id} action="cancel" label="Cancel goal" />
          )}
        </div>
      </section>
    </div>
  );
}
export default function GoalDetailPage(props: {
  params: Promise<{ goalId: string }>;
  searchParams: Promise<{
    error?: string;
    created?: string;
    updated?: string;
    activity?: string;
  }>;
}) {
  return (
    <Suspense fallback={<div className="loading-shell">Loading goal…</div>}>
      <GoalContent {...props} />
    </Suspense>
  );
}
