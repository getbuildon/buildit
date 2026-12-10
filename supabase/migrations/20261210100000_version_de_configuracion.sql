-- Versión por obra para guardar sin pisarse (concurrencia optimista).
-- Cada guardado de Configuración (o del Portal) manda la versión de la que partió. Si en la
-- base ya hay otra, alguien guardó antes: no se escribe nada y la app avisa. Si coincide, se
-- sube en uno y el guardado sigue. Un guardado de varios pasos encadena: cada paso manda la
-- versión que devolvió el anterior.
-- Plan: docs/plan-etapa-2/plan-rendimiento-spa.md («Concurrencia y consistencia»).

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS config_version bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS portal_version bigint NOT NULL DEFAULT 0;

-- Devuelve la versión nueva, o NULL si la esperada ya no es la de la base.
-- p_expected NULL (app vieja que no manda versión): sube igual, sin comprobar.
-- SECURITY INVOKER: la actualización pasa por la RLS de projects (quien configura la obra).
CREATE OR REPLACE FUNCTION public.bump_project_version(
  p_project_id uuid,
  p_kind text,
  p_expected bigint DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  nueva bigint;
BEGIN
  IF p_kind = 'config' THEN
    UPDATE public.projects
       SET config_version = config_version + 1
     WHERE id = p_project_id
       AND (p_expected IS NULL OR config_version = p_expected)
    RETURNING config_version INTO nueva;
  ELSIF p_kind = 'portal' THEN
    UPDATE public.projects
       SET portal_version = portal_version + 1
     WHERE id = p_project_id
       AND (p_expected IS NULL OR portal_version = p_expected)
    RETURNING portal_version INTO nueva;
  ELSE
    RAISE EXCEPTION 'tipo de versión desconocido: %', p_kind;
  END IF;
  RETURN nueva;
END;
$$;

REVOKE ALL ON FUNCTION public.bump_project_version(uuid, text, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bump_project_version(uuid, text, bigint) TO authenticated;
