export type GoalFields = {
  name: string;
  description: string | null;
  targetAmount: string;
  targetDate: string | null;
  initialAmount: string;
  activityDate: string;
  note: string | null;
};
export type GoalActivityFields = {
  amount: string;
  activityDate: string;
  note: string | null;
};
export function validateGoalFields(input: {
  name: string;
  description: string;
  targetAmount: string;
  targetDate: string;
  initialAmount: string;
  activityDate: string;
  note: string;
}): { ok: true; value: GoalFields } | { ok: false; message: string };
export function validateGoalActivity(input: {
  amount: string;
  activityDate: string;
  note: string;
}): { ok: true; value: GoalActivityFields } | { ok: false; message: string };
