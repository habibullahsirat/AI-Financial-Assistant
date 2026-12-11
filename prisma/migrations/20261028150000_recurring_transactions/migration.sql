CREATE TYPE "RecurrenceFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY');
CREATE TYPE "RecurringRuleStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED');
CREATE TYPE "RecurringOccurrenceStatus" AS ENUM ('SCHEDULED', 'PROCESSED', 'SKIPPED', 'CANCELLED');

CREATE TABLE public.recurring_rules (
  id UUID NOT NULL,
  user_id UUID NOT NULL,
  name VARCHAR(120) NOT NULL,
  type "TransactionType" NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  category_id UUID NOT NULL,
  frequency "RecurrenceFrequency" NOT NULL,
  interval INTEGER NOT NULL DEFAULT 1,
  start_date DATE NOT NULL,
  end_date DATE,
  max_occurrences INTEGER,
  weekly_day SMALLINT,
  monthly_day SMALLINT,
  end_of_month BOOLEAN NOT NULL DEFAULT false,
  status "RecurringRuleStatus" NOT NULL DEFAULT 'ACTIVE',
  next_occurrence_date DATE,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT recurring_rules_pkey PRIMARY KEY (id),
  CONSTRAINT recurring_rules_user_id_id_key UNIQUE (user_id, id),
  CONSTRAINT recurring_rules_amount_positive_check CHECK (amount > 0 AND amount <> 'NaN'::numeric),
  CONSTRAINT recurring_rules_name_nonblank_check CHECK (length(btrim(name)) > 0),
  CONSTRAINT recurring_rules_interval_check CHECK (interval BETWEEN 1 AND 365),
  CONSTRAINT recurring_rules_max_occurrences_check CHECK (max_occurrences IS NULL OR max_occurrences BETWEEN 1 AND 10000),
  CONSTRAINT recurring_rules_date_range_check CHECK (end_date IS NULL OR start_date <= end_date),
  CONSTRAINT recurring_rules_weekday_check CHECK ((frequency = 'WEEKLY' AND weekly_day BETWEEN 0 AND 6) OR (frequency <> 'WEEKLY' AND weekly_day IS NULL)),
  CONSTRAINT recurring_rules_monthday_check CHECK ((frequency = 'MONTHLY' AND ((end_of_month AND monthly_day IS NULL) OR (NOT end_of_month AND monthly_day BETWEEN 1 AND 31))) OR (frequency <> 'MONTHLY' AND monthly_day IS NULL AND NOT end_of_month))
);
CREATE INDEX recurring_rules_due_idx ON public.recurring_rules(user_id, status, next_occurrence_date);
ALTER TABLE public.recurring_rules ADD CONSTRAINT recurring_rules_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE public.recurring_rules ADD CONSTRAINT recurring_rules_user_category_type_fkey FOREIGN KEY (user_id, category_id, type) REFERENCES public.categories(user_id, id, type) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE public.recurring_occurrences (
  id UUID NOT NULL,
  user_id UUID NOT NULL,
  recurring_rule_id UUID NOT NULL,
  scheduled_date DATE NOT NULL,
  status "RecurringOccurrenceStatus" NOT NULL DEFAULT 'SCHEDULED',
  processed_at TIMESTAMPTZ(3),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT recurring_occurrences_pkey PRIMARY KEY (id),
  CONSTRAINT recurring_occurrences_rule_date_key UNIQUE (recurring_rule_id, scheduled_date),
  CONSTRAINT recurring_occurrences_user_id_id_key UNIQUE (user_id, id)
);
CREATE INDEX recurring_occurrences_user_status_date_idx ON public.recurring_occurrences(user_id, status, scheduled_date);
CREATE INDEX recurring_occurrences_rule_date_idx ON public.recurring_occurrences(user_id, recurring_rule_id, scheduled_date);
ALTER TABLE public.recurring_occurrences ADD CONSTRAINT recurring_occurrences_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE public.recurring_occurrences ADD CONSTRAINT recurring_occurrences_user_rule_fkey FOREIGN KEY (user_id, recurring_rule_id) REFERENCES public.recurring_rules(user_id, id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE public.transactions ADD COLUMN recurring_occurrence_id UUID;
CREATE UNIQUE INDEX transactions_user_occurrence_key ON public.transactions(user_id, recurring_occurrence_id);
ALTER TABLE public.transactions ADD CONSTRAINT transactions_user_occurrence_fkey FOREIGN KEY (user_id, recurring_occurrence_id) REFERENCES public.recurring_occurrences(user_id, id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE public.recurring_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.recurring_rules FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.recurring_rules TO authenticated;
CREATE POLICY recurring_rules_select_own ON public.recurring_rules FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

ALTER TABLE public.recurring_occurrences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.recurring_occurrences FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.recurring_occurrences TO authenticated;
CREATE POLICY recurring_occurrences_select_own ON public.recurring_occurrences FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
