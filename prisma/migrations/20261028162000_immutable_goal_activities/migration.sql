CREATE FUNCTION public.reject_savings_goal_activity_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Savings goal activities are append-only';
END;
$$;

CREATE TRIGGER savings_goal_activities_append_only
BEFORE UPDATE OR DELETE ON public.savings_goal_activities
FOR EACH ROW EXECUTE FUNCTION public.reject_savings_goal_activity_mutation();
