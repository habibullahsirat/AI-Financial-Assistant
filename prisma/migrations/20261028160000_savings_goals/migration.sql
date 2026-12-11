CREATE TYPE "SavingsGoalStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED');
CREATE TYPE "SavingsGoalActivityType" AS ENUM ('CONTRIBUTION', 'WITHDRAWAL');

CREATE TABLE "savings_goals" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500),
    "target_amount" DECIMAL(12,2) NOT NULL,
    "target_date" DATE,
    "status" "SavingsGoalStatus" NOT NULL DEFAULT 'ACTIVE',
    "completed_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "savings_goals_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "savings_goal_activities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "goal_id" UUID NOT NULL,
    "type" "SavingsGoalActivityType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "activity_date" DATE NOT NULL,
    "note" VARCHAR(240),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "savings_goal_activities_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "savings_goals_user_id_id_key" ON "savings_goals"("user_id", "id");
CREATE INDEX "savings_goals_user_status_date_idx" ON "savings_goals"("user_id", "status", "target_date");
CREATE INDEX "savings_goal_activity_history_idx" ON "savings_goal_activities"("user_id", "goal_id", "activity_date", "created_at", "id");
CREATE INDEX "savings_goal_activity_report_idx" ON "savings_goal_activities"("user_id", "activity_date", "type");

ALTER TABLE "savings_goals" ADD CONSTRAINT "savings_goals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "savings_goal_activities" ADD CONSTRAINT "savings_goal_activities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "savings_goal_activities" ADD CONSTRAINT "savings_goal_activities_user_id_goal_id_fkey" FOREIGN KEY ("user_id", "goal_id") REFERENCES "savings_goals"("user_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE public.savings_goals ADD CONSTRAINT savings_goals_name_nonblank_check CHECK (length(btrim(name)) > 0);
ALTER TABLE public.savings_goals ADD CONSTRAINT savings_goals_target_positive_check CHECK (target_amount > 0 AND target_amount <> 'NaN'::numeric);
ALTER TABLE public.savings_goal_activities ADD CONSTRAINT savings_goal_activities_amount_positive_check CHECK (amount > 0 AND amount <> 'NaN'::numeric);

ALTER TABLE public.savings_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings_goal_activities ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.savings_goals, public.savings_goal_activities FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.savings_goals, public.savings_goal_activities TO authenticated;
CREATE POLICY savings_goals_select_own ON public.savings_goals FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY savings_goal_activities_select_own ON public.savings_goal_activities FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
