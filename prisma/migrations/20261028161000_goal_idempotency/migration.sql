ALTER TABLE public.savings_goals ADD COLUMN request_key UUID;
UPDATE public.savings_goals SET request_key = gen_random_uuid() WHERE request_key IS NULL;
ALTER TABLE public.savings_goals ALTER COLUMN request_key SET NOT NULL;
CREATE UNIQUE INDEX savings_goals_user_request_key ON public.savings_goals(user_id, request_key);

ALTER TABLE public.savings_goal_activities ADD COLUMN request_key UUID;
UPDATE public.savings_goal_activities SET request_key = gen_random_uuid() WHERE request_key IS NULL;
ALTER TABLE public.savings_goal_activities ALTER COLUMN request_key SET NOT NULL;
CREATE UNIQUE INDEX savings_goal_activity_user_request_key ON public.savings_goal_activities(user_id, request_key);
