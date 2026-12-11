ALTER TABLE public.transactions ADD COLUMN request_key UUID;
CREATE UNIQUE INDEX transactions_user_request_key ON public.transactions(user_id, request_key);

CREATE TABLE public.export_rate_limit_buckets (
  user_id UUID NOT NULL,
  scope VARCHAR(40) NOT NULL,
  window_start TIMESTAMPTZ(3) NOT NULL,
  hit_count INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT export_rate_limit_buckets_pkey PRIMARY KEY (user_id, scope, window_start),
  CONSTRAINT export_rate_limit_buckets_hits_check CHECK (hit_count BETWEEN 0 AND 10),
  CONSTRAINT export_rate_limit_buckets_scope_check CHECK (scope = 'financial-export'),
  CONSTRAINT export_rate_limit_buckets_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE ON UPDATE CASCADE
);
ALTER TABLE public.export_rate_limit_buckets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.export_rate_limit_buckets FROM PUBLIC, anon, authenticated;
