CREATE TABLE public.ai_rate_limit_buckets (
  user_id UUID NOT NULL,
  window_start TIMESTAMPTZ(3) NOT NULL,
  hit_count INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT ai_rate_limit_buckets_pkey PRIMARY KEY (user_id, window_start),
  CONSTRAINT ai_rate_limit_buckets_hits_check CHECK (hit_count BETWEEN 0 AND 10),
  CONSTRAINT ai_rate_limit_buckets_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE ON UPDATE CASCADE
);
ALTER TABLE public.ai_rate_limit_buckets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.ai_rate_limit_buckets FROM PUBLIC, anon, authenticated;
