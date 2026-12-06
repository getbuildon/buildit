-- Regla de negocio: una obra creada (status distinto de 'draft') siempre tiene plan.
-- Si se activa sin suscripción, se le asigna el plan más chico que cubra su superficie
-- (o el de multiobra si ninguno alcanza). La superficie es obligatoria para activar.
-- Sin facturación: no se generan cobros, solo la suscripción.

CREATE OR REPLACE FUNCTION public.plan_para_superficie(p_m2 numeric)
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT id
  FROM public.subscription_plans
  WHERE is_active
    AND slug NOT LIKE 'custom-%'
    AND (surface_max_m2 IS NULL OR surface_max_m2 >= p_m2)
  ORDER BY surface_max_m2 ASC NULLS LAST, sort_order ASC
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.plan_para_superficie(numeric) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.obra_asignar_plan()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan uuid;
BEGIN
  IF NEW.status = 'draft' THEN
    RETURN NEW;
  END IF;

  IF EXISTS (SELECT 1 FROM public.project_subscriptions WHERE project_id = NEW.id) THEN
    RETURN NEW;
  END IF;

  IF NEW.total_surface_m2 IS NULL OR NEW.total_surface_m2 <= 0 THEN
    RAISE EXCEPTION 'La superficie total es obligatoria para crear la obra.'
      USING ERRCODE = 'check_violation';
  END IF;

  v_plan := public.plan_para_superficie(NEW.total_surface_m2);
  IF v_plan IS NULL THEN
    RAISE EXCEPTION 'No hay un plan disponible para esta superficie.'
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.project_subscriptions (
    project_id, plan_id, status, started_at, billing_interval,
    payment_method_label, card_last4
  ) VALUES (
    NEW.id, v_plan, 'active', now(), 'monthly', 'Pendiente', '0000'
  )
  ON CONFLICT (project_id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.obra_asignar_plan() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS projects_asignar_plan ON public.projects;
CREATE TRIGGER projects_asignar_plan
  AFTER INSERT OR UPDATE OF status ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.obra_asignar_plan();

-- No se puede quitar la suscripción de una obra creada (sí cuando se borra la obra).
CREATE OR REPLACE FUNCTION public.suscripcion_no_quitar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.projects
    WHERE id = OLD.project_id AND status <> 'draft'
  ) THEN
    RAISE EXCEPTION 'Una obra creada no puede quedar sin plan.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.suscripcion_no_quitar() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS project_subscriptions_no_quitar ON public.project_subscriptions;
CREATE TRIGGER project_subscriptions_no_quitar
  BEFORE DELETE ON public.project_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.suscripcion_no_quitar();

-- Arreglo de las obras creadas que hoy no tienen plan.
INSERT INTO public.project_subscriptions (
  project_id, plan_id, status, started_at, billing_interval,
  payment_method_label, card_last4
)
SELECT p.id,
       public.plan_para_superficie(coalesce(p.total_surface_m2, 0)),
       'active', now(), 'monthly', 'Pendiente', '0000'
FROM public.projects p
WHERE p.status <> 'draft'
  AND NOT EXISTS (SELECT 1 FROM public.project_subscriptions s WHERE s.project_id = p.id)
  AND public.plan_para_superficie(coalesce(p.total_surface_m2, 0)) IS NOT NULL;
