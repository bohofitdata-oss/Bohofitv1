CREATE TABLE public.plan_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  name text,
  phone text,
  answers jsonb,
  total_weeks int
);
GRANT ALL ON public.plan_leads TO service_role;
ALTER TABLE public.plan_leads ENABLE ROW LEVEL SECURITY;