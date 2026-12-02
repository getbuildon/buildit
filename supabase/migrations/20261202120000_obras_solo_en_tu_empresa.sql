-- Una obra solo se crea en una empresa de la que la persona es parte, y no se la puede mudar
-- a otra de la que no lo es. Antes la política solo miraba quién la creaba: cualquiera con
-- cuenta podía crear obras en empresas ajenas (y quedar como Owner).

DROP POLICY IF EXISTS projects_insert_creator ON public.projects;
CREATE POLICY projects_insert_creator ON public.projects
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = (select auth.uid())
    AND company_id IS NOT NULL
    AND public.user_is_company_member(company_id)
  );

-- Cambiar la empresa de una obra: una política no ve el valor anterior, por eso es un trigger.
-- Sin sesión (service role: backoffice) no aplica.
CREATE OR REPLACE FUNCTION public.projects_proteger_empresa()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND NEW.company_id IS DISTINCT FROM OLD.company_id
     AND (NEW.company_id IS NULL OR NOT public.user_is_company_member(NEW.company_id)) THEN
    RAISE EXCEPTION 'No tenés acceso a esa empresa.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.projects_proteger_empresa() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS projects_proteger_empresa ON public.projects;
CREATE TRIGGER projects_proteger_empresa
  BEFORE UPDATE OF company_id ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.projects_proteger_empresa();
