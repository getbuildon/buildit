-- Empresas con el mismo nombre. Sin mayúsculas, acentos, espacios ni puntuación; y aparte, sin
-- el tipo de sociedad («Grupo Álamo S.A.» y «grupo alamo» se parecen).
CREATE OR REPLACE FUNCTION public.nombre_de_empresa_igual(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT regexp_replace(public.texto_para_buscar(p), '[^a-z0-9]+', '', 'g');
$$;

CREATE OR REPLACE FUNCTION public.nombre_de_empresa_base(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT regexp_replace(
    regexp_replace(
      ' ' || regexp_replace(replace(public.texto_para_buscar(p), '.', ''), '[^a-z0-9]+', ' ', 'g') || ' ',
      ' (s a c i f|s a c i|s a u|s a s|s r l|s a|s l|sacif|saci|sau|sas|srl|sa|sl|ltda|llc|inc|corp) $', ''
    ),
    '\s+', '', 'g'
  );
$$;

-- Las parecidas a un nombre, para el backoffice. `igual`: es el mismo nombre.
CREATE OR REPLACE FUNCTION public.backoffice_empresas_parecidas(p_nombre text, p_excluir uuid DEFAULT NULL)
RETURNS TABLE (id uuid, name text, igual boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT c.id, c.name, public.nombre_de_empresa_igual(c.name) = public.nombre_de_empresa_igual(p_nombre)
  FROM public.companies c
  WHERE public.nombre_de_empresa_igual(p_nombre) <> ''
    AND (p_excluir IS NULL OR c.id <> p_excluir)
    AND (
      public.nombre_de_empresa_igual(c.name) = public.nombre_de_empresa_igual(p_nombre)
      OR public.nombre_de_empresa_base(c.name) = public.nombre_de_empresa_base(p_nombre)
      OR (
        length(public.nombre_de_empresa_base(p_nombre)) >= 5 AND length(public.nombre_de_empresa_base(c.name)) >= 5
        AND (
          strpos(public.nombre_de_empresa_base(c.name), public.nombre_de_empresa_base(p_nombre)) > 0
          OR strpos(public.nombre_de_empresa_base(p_nombre), public.nombre_de_empresa_base(c.name)) > 0
        )
      )
    )
  ORDER BY 3 DESC, public.texto_para_buscar(c.name), c.id
  LIMIT 5;
$$;
REVOKE ALL ON FUNCTION public.backoffice_empresas_parecidas(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.backoffice_empresas_parecidas(text, uuid) TO service_role;

-- Para quien crea su empresa desde la app: solo si ya hay una con ese nombre, sin decir cuál.
CREATE OR REPLACE FUNCTION public.existe_empresa_con_nombre(p_nombre text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.companies c
    WHERE public.nombre_de_empresa_base(p_nombre) <> ''
      AND public.nombre_de_empresa_base(c.name) = public.nombre_de_empresa_base(p_nombre)
  );
$$;
REVOKE ALL ON FUNCTION public.existe_empresa_con_nombre(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.existe_empresa_con_nombre(text) TO authenticated, service_role;
