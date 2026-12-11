import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { requireFinanceUser } from "@/lib/finance/context";
import { listGoals } from "@/lib/goals/service";
import { formatBdt } from "@/lib/finance/money.mjs";

async function GoalsContent({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await connection();
  const user = await requireFinanceUser();
  const query = await searchParams;
  const valid = ["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"].includes(
    query.status ?? "",
  );
  const goals = await listGoals(
    user.id,
    valid
      ? (query.status as "ACTIVE" | "PAUSED" | "COMPLETED" | "CANCELLED")
      : undefined,
  );
  return (
    <div className="page-content wide-content goals-page">
      <div className="page-heading-row">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-dot" />
            SAVINGS PLANS
          </p>
          <h1>Your savings goals</h1>
          <p className="page-description">
            Track recorded allocations toward your goals. These amounts are not
            verified bank balances.
          </p>
        </div>
        <Link className="button button-small" href="/dashboard/goals/new">
          New goal ＋
        </Link>
      </div>
      <nav className="goal-filters" aria-label="Filter goals">
        {[
          ["", "All goals"],
          ["ACTIVE", "Active"],
          ["PAUSED", "Paused"],
          ["COMPLETED", "Completed"],
          ["CANCELLED", "Cancelled"],
        ].map(([value, label]) => (
          <Link
            aria-current={(query.status ?? "") === value ? "page" : undefined}
            href={
              value ? `/dashboard/goals?status=${value}` : "/dashboard/goals"
            }
            key={value}
          >
            {label}
          </Link>
        ))}
      </nav>
      {!goals.length ? (
        <section className="finance-empty">
          <span className="feature-icon">◎</span>
          <div>
            <h2>No goals in this view</h2>
            <p>
              Create a goal to start recording savings allocations and progress.
            </p>
          </div>
          <Link className="button button-small" href="/dashboard/goals/new">
            Create a goal
          </Link>
        </section>
      ) : (
        <div className="goal-grid">
          {goals.map((goal) => (
            <article className="goal-card" key={goal.id}>
              <div className="goal-card-head">
                <div>
                  <span className={`goal-status ${goal.status.toLowerCase()}`}>
                    {goal.status.toLowerCase()}
                  </span>
                  <h2>
                    <Link href={`/dashboard/goals/${goal.id}`}>
                      {goal.name}
                    </Link>
                  </h2>
                </div>
                <Link
                  href={`/dashboard/goals/${goal.id}`}
                  aria-label={`View ${goal.name}`}
                >
                  Details →
                </Link>
              </div>
              <div className="goal-card-amount">
                <strong>{formatBdt(goal.savedAmount)}</strong>
                <span>of {formatBdt(goal.targetAmount)}</span>
              </div>
              <progress
                max="100"
                value={goal.barPercent}
                aria-label={`${goal.percent}% complete`}
              />
              <div className="goal-card-foot">
                <span>{goal.percent}% recorded</span>
                <span>
                  {goal.exceeded !== "0.00"
                    ? `${formatBdt(goal.exceeded)} above target`
                    : `${formatBdt(goal.remaining)} remaining`}
                </span>
              </div>
              {goal.targetDate && (
                <small className="goal-target-date">
                  Target date · {goal.targetDate}
                </small>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
export default function GoalsPage(props: {
  searchParams: Promise<{ status?: string }>;
}) {
  return (
    <Suspense
      fallback={<div className="loading-shell">Loading savings goals…</div>}
    >
      <GoalsContent {...props} />
    </Suspense>
  );
}
