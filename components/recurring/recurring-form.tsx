import Link from "next/link";
import { createRecurringRuleAction, updateRecurringRuleAction } from "@/app/actions/recurring";

type Category = { id: string; name: string; type: "INCOME" | "EXPENSE" };
type Rule = { id: string; name: string; type: "INCOME" | "EXPENSE"; amount: { toString(): string }; categoryId: string; frequency: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"; interval: number; startDate: Date; endDate: Date | null; maxOccurrences: number | null; weeklyDay: number | null; monthlyDay: number | null; endOfMonth: boolean };
const dateValue = (date?: Date | null) => date?.toISOString().slice(0, 10) ?? "";

export function RecurringForm({ categories, rule, error }: { categories: Category[]; rule?: Rule; error?: string }) {
  const action = rule ? updateRecurringRuleAction : createRecurringRuleAction;
  return <form action={action} className="settings-card recurring-form">
    {rule && <input type="hidden" name="ruleId" value={rule.id} />}
    <label className="field"><span>Schedule name</span><input name="name" required maxLength={120} defaultValue={rule?.name} placeholder="House rent" /></label>
    <div className="recurring-form-grid">
      <label className="field"><span>Type</span><select name="type" required defaultValue={rule?.type ?? "EXPENSE"}><option value="EXPENSE">Expense</option><option value="INCOME">Income</option></select></label>
      <label className="field"><span>Amount (BDT)</span><input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required defaultValue={rule?.amount.toString()} /></label>
      <label className="field"><span>Category</span><select name="categoryId" required defaultValue={rule?.categoryId}><option value="">Choose category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.type === "INCOME" ? "Income · " : "Expense · "}{category.name}</option>)}</select></label>
      <label className="field"><span>Repeats</span><select name="frequency" required defaultValue={rule?.frequency ?? "MONTHLY"}><option value="DAILY">Daily</option><option value="WEEKLY">Weekly</option><option value="MONTHLY">Monthly</option><option value="YEARLY">Yearly</option></select></label>
      <label className="field"><span>Every (interval)</span><input name="interval" type="number" min="1" max="365" step="1" required defaultValue={rule?.interval ?? 1} /><small>For example, 2 means every 2 weeks.</small></label>
      <label className="field"><span>Starts on</span><input name="startDate" type="date" required defaultValue={dateValue(rule?.startDate)} /></label>
      <label className="field"><span>Ends on (optional)</span><input name="endDate" type="date" defaultValue={dateValue(rule?.endDate)} /></label>
      <label className="field"><span>Maximum occurrences (optional)</span><input name="maxOccurrences" type="number" min="1" max="10000" step="1" defaultValue={rule?.maxOccurrences ?? ""} /></label>
      <label className="field"><span>Weekday (for weekly)</span><select name="weeklyDay" defaultValue={rule?.weeklyDay ?? ""}><option value="">Select weekday</option>{["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>
      <label className="field"><span>Day of month (for monthly)</span><select name="monthlyDay" defaultValue={rule?.monthlyDay ?? ""}><option value="">Select day</option>{Array.from({ length: 31 }, (_, index) => <option value={index + 1} key={index + 1}>{index + 1}</option>)}</select></label>
      <label className="field recurring-checkbox"><input name="endOfMonth" type="checkbox" defaultChecked={rule?.endOfMonth ?? false} /><span>Use the last day of each month</span></label>
    </div>
    <p className="muted-empty">Monthly dates clamp to the last valid day in shorter months while keeping the original day. Weekly schedules use the selected weekday. Schedules are expected amounts until you record them.</p>
    {error && <p className="form-message" role="alert">{error === "category" ? "Choose a category that belongs to you and matches this type." : error === "save" ? "The schedule could not be saved. Please try again." : error}</p>}
    <div className="detail-actions"><button className="button button-small" type="submit">{rule ? "Save changes" : "Create schedule"}</button><Link href={rule ? `/dashboard/recurring/${rule.id}` : "/dashboard/recurring"}>Cancel</Link></div>
  </form>;
}
