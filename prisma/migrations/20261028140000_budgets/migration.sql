-- CreateEnum
CREATE TYPE "BudgetScope" AS ENUM ('OVERALL', 'CATEGORY');

-- CreateEnum
CREATE TYPE "BudgetPeriodType" AS ENUM ('MONTHLY', 'CUSTOM');

-- CreateTable
CREATE TABLE "budgets" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "scope" "BudgetScope" NOT NULL,
    "category_id" UUID,
    "period_type" "BudgetPeriodType" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "budgets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "budgets_user_period_idx" ON "budgets"("user_id", "start_date", "end_date");

-- CreateIndex
CREATE INDEX "budgets_user_scope_period_type_idx" ON "budgets"("user_id", "scope", "period_type");

-- CreateIndex
CREATE INDEX "budgets_user_category_idx" ON "budgets"("user_id", "category_id");

-- CreateIndex
CREATE UNIQUE INDEX "categories_user_id_id_key" ON "categories"("user_id", "id");

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_user_id_category_id_fkey" FOREIGN KEY ("user_id", "category_id") REFERENCES "categories"("user_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Keep scope/category, date boundaries, and limits valid even if data bypasses the app.
ALTER TABLE public.budgets
  ADD CONSTRAINT budgets_scope_category_check CHECK (
    (scope = 'OVERALL' AND category_id IS NULL) OR
    (scope = 'CATEGORY' AND category_id IS NOT NULL)
  ),
  ADD CONSTRAINT budgets_amount_positive_check CHECK (amount > 0 AND amount <> 'NaN'::numeric),
  ADD CONSTRAINT budgets_name_nonblank_check CHECK (length(btrim(name)) > 0),
  ADD CONSTRAINT budgets_date_range_check CHECK (start_date <= end_date);

-- PostgreSQL partial unique indexes express the intended two scope identities:
-- at most one overall budget per exact period, and one category budget per
-- category and exact period. Unlike nullable composite UNIQUE constraints,
-- these also reliably protect overall budgets from concurrent duplicates.
CREATE UNIQUE INDEX budgets_overall_exact_period_key
  ON public.budgets (user_id, start_date, end_date)
  WHERE scope = 'OVERALL';
CREATE UNIQUE INDEX budgets_category_exact_period_key
  ON public.budgets (user_id, category_id, start_date, end_date)
  WHERE scope = 'CATEGORY';

-- Budget data is reachable from Supabase's Data API. Keep browser access
-- owner-scoped and read-only; mutations run through verified server actions.
ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.budgets FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.budgets TO authenticated;
CREATE POLICY budgets_select_own ON public.budgets
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
