import Link from "next/link";
import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { connection } from "next/server";
import { createGoalAction } from "@/app/actions/goals";
import { requireFinanceUser } from "@/lib/finance/context";
import { getTodayDateOnly } from "@/lib/finance/dates";

async function NewGoalContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await connection();
  await requireFinanceUser();
  const query = await searchParams;
  const today = getTodayDateOnly();
  return (
    <div className="page-content goals-form-page">
      <Link href="/dashboard/goals">← All goals</Link>
      <p className="eyebrow">
        <span className="eyebrow-dot" />
        NEW SAVINGS PLAN
      </p>
      <h1>Create a goal</h1>
      <p className="page-description">
        A target is a plan. It does not add income or confirm a bank balance.
      </p>
      {query.error && (
        <p className="form-message" role="alert">
          {query.error}
        </p>
      )}
      <form className="goal-form" action={createGoalAction}>
        <input type="hidden" name="requestKey" value={randomUUID()} />
        <label className="field">
          <span>Goal name</span>
          <input
            name="name"
            required
            maxLength={100}
            placeholder="Emergency fund"
          />
        </label>
        <label className="field">
          <span>
            Description <small>Optional</small>
          </span>
          <textarea name="description" maxLength={500} />
        </label>
        <label className="field">
          <span>Target amount (BDT)</span>
          <input
            name="targetAmount"
            required
            type="number"
            min="0.01"
            step="0.01"
            inputMode="decimal"
          />
        </label>
        <label className="field">
          <span>
            Target date <small>Optional</small>
          </span>
          <input name="targetDate" type="date" min={today} />
        </label>
        <label className="field">
          <span>
            Already saved toward this goal <small>Optional</small>
          </span>
          <input
            name="initialAmount"
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            defaultValue="0"
          />
          <small>
            This is saved as an initial contribution in your activity history.
          </small>
        </label>
        <input type="hidden" name="activityDate" value={today} />
        <label className="field">
          <span>
            Initial amount note <small>Optional</small>
          </span>
          <input name="note" maxLength={240} />
        </label>
        <div className="goal-form-actions">
          <button className="button" type="submit">
            Create goal
          </button>
          <Link href="/dashboard/goals">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
export default function NewGoalPage(props: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={<div className="loading-shell">Loading…</div>}>
      <NewGoalContent {...props} />
    </Suspense>
  );
}
