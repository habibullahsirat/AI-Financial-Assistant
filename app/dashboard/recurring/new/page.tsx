import { connection } from "next/server";
import { requireFinanceUser } from "@/lib/finance/context";
import { listCategories } from "@/lib/transactions/service";
import { RecurringForm } from "@/components/recurring/recurring-form";

export default async function NewRecurringPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await connection();
  const user = await requireFinanceUser();
  const [categories, query] = await Promise.all([listCategories(user.id), searchParams]);
  return <div className="page-content form-page"><p className="eyebrow"><span className="eyebrow-dot" />NEW SCHEDULE</p><h1>Create recurring schedule</h1><p className="page-description">Choose a pattern for future expected income or expenses.</p><RecurringForm categories={categories} error={query.error} /></div>;
}
