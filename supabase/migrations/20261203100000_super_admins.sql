-- Quién puede usar el backoffice, por cuenta (no por correo). Se agrega o se quita a mano en la
-- base: ni la app ni el propio backoffice pueden escribirla. No cambia ninguna regla de los usuarios.
CREATE TABLE IF NOT EXISTS public.super_admins (
  -- RESTRICT: para eliminar la cuenta primero hay que quitarla de acá.
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.super_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.super_admins FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.super_admins TO service_role;
