import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { requireFinanceUser } from "@/lib/finance/context";
import { getGoalDetail } from "@/lib/goals/service";
import { updateGoalAction } from "@/app/actions/goals";

async function EditGoalContent({
  params,
  searchParams,
}: {
  params: Promise<{ goalId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await connection();
  const user = await requireFinanceUser();
  const { goalId } = await params;
  const [goal, q] = await Promise.all([
    getGoalDetail(user.id, goalId),
    searchParams,
  ]);
  if (!goal) notFound();
  return (
    <div className="page-content goals-form-page">
      <Link href={`/dashboard/goals/${goalId}`}>← Back to goal</Link>
      <p className="eyebrow">
        <span className="eyebrow-dot" />
        EDIT GOAL
      </p>
      <h1>Update goal details</h1>
      <p className="page-description">
        Changing the target does not alter recorded activity. A target at or
        below saved allocations completes an open goal.
      </p>
      {q.error && (
        <p className="form-message" role="alert">
          {q.error}
        </p>
      )}
      <form className="goal-form" action={updateGoalAction}>
        <input type="hidden" name="goalId" value={goal.id} />
        <label className="field">
          <span>Goal name</span>
          <input
            name="name"
            required
            maxLength={100}
            defaultValue={goal.name}
          />
        </label>
        <label className="field">
          <span>
            Description <small>Optional</small>
          </span>
          <textarea
            name="description"
            maxLength={500}
            defaultValue={goal.description ?? ""}
          />
        </label>
        <label className="field">
          <span>Target amount (BDT)</span>
          <input
            name="targetAmount"
            type="number"
            min="0.01"
            step="0.01"
            required
            defaultValue={goal.targetAmount}
          />
        </label>
        <label className="field">
          <span>
            Target date <small>Optional</small>
          </span>
          <input
            name="targetDate"
            type="date"
            defaultValue={goal.targetDate ?? ""}
          />
        </label>
        <div className="goal-form-actions">
          <button className="button">Save changes</button>
          <Link href={`/dashboard/goals/${goalId}`}>Cancel</Link>
        </div>
      </form>
    </div>
  );
}
export default function EditGoalPage(props: {
  params: Promise<{ goalId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<div className="loading-shell">Loading goal…</div>}>
      <EditGoalContent {...props} />
    </Suspense>
  );
}
