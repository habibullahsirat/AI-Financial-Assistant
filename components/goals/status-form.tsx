"use client";

import { changeGoalStatusAction } from "@/app/actions/goals";

export function GoalStatusForm({ id, action, label }: { id: string; action: "pause" | "resume" | "reopen" | "cancel"; label: string }) {
  return <form action={changeGoalStatusAction} onSubmit={(event) => {
    if (action === "cancel" && !window.confirm("Cancel this goal? Its activity history will remain available, and no further contributions or withdrawals can be recorded.")) event.preventDefault();
  }}><input type="hidden" name="goalId" value={id}/><input type="hidden" name="statusAction" value={action}/><button className="button button-small button-secondary" type="submit">{label}</button></form>;
}
