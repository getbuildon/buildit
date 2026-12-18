-- Centro de ayuda: consultas que llegan por el formulario de contacto. Se guardan siempre
-- (aunque falle el mail) y se mandan por mail al equipo de soporte.
CREATE TABLE IF NOT EXISTS public.help_contact_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  email text NOT NULL,
  name text,
  reason text NOT NULL CHECK (reason IN ('problema', 'duda', 'sugerencia')),
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 4000),
  screen text,
  url text,
  project_id uuid REFERENCES public.projects (id) ON DELETE SET NULL,
  emailed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS help_contact_requests_user_created_idx
  ON public.help_contact_requests (user_id, created_at DESC);

-- Solo el servidor (service role) lee y escribe: la app guarda desde una server action.
ALTER TABLE public.help_contact_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.help_contact_requests FROM anon, authenticated;
