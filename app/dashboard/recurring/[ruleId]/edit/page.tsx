import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireFinanceUser } from "@/lib/finance/context";
import { listCategories } from "@/lib/transactions/service";
import { getRecurringRule } from "@/lib/recurring/service";
import { RecurringForm } from "@/components/recurring/recurring-form";

export default async function EditRecurringPage({ params, searchParams }: { params: Promise<{ ruleId: string }>; searchParams: Promise<{ error?: string }> }) {
  await connection();
  const user = await requireFinanceUser();
  const [{ ruleId }, query] = await Promise.all([params, searchParams]);
  const [rule, categories] = await Promise.all([getRecurringRule(user.id, ruleId), listCategories(user.id)]);
  if (!rule || !["ACTIVE", "PAUSED"].includes(rule.status)) notFound();
  return <div className="page-content form-page"><p className="eyebrow"><span className="eyebrow-dot" />EDIT SCHEDULE</p><h1>Update {rule.name}</h1><p className="page-description">Existing recorded transactions and historical occurrences remain unchanged.</p><RecurringForm categories={categories} rule={rule} error={query.error} /></div>;
}
