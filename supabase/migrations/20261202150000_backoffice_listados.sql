-- Listados del backoffice resueltos en la base: buscar, filtrar, ordenar y paginar sobre todos
-- los registros (antes se traían listas de ids a la app y se armaban pedidos con cientos de
-- ids). Solo las usa el servidor del backoffice (service_role), que antes comprueba el acceso.

-- Para comparar texto sin mayúsculas ni acentos.
CREATE OR REPLACE FUNCTION public.texto_para_buscar(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT translate(
    lower(coalesce(p, '')),
    'áàäâãåéèëêíìïîóòöôõúùüûñç',
    'aaaaaaeeeeiiiiooooouuuunc'
  );
$$;

-- Cada palabra buscada tiene que estar en el texto, en cualquier orden («pérez juan»). Se busca
-- literal: «_» y «%» no son comodines.
CREATE OR REPLACE FUNCTION public.coincide_busqueda(p_texto text, p_busqueda text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $$
  SELECT coalesce(
    (
      SELECT bool_and(strpos(public.texto_para_buscar(p_texto), palabra) > 0)
      FROM regexp_split_to_table(public.texto_para_buscar(btrim(p_busqueda)), '\s+') AS palabra
      WHERE palabra <> ''
    ),
    true
  );
$$;

-- Deuda vencida y saldo de cada obra: la misma cuenta que computeProjectOverdueDebtUsd de la
-- app (los pagos cubren los cargos del más viejo al más nuevo; un cargo vence al mes o al año).
CREATE OR REPLACE FUNCTION public.backoffice_saldos()
RETURNS TABLE (project_id uuid, deuda numeric, saldo numeric)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH asientos AS (
    SELECT e.project_id, e.id, e.amount_usd, e.effective_at, e.created_at, s.billing_interval, (s.project_id IS NOT NULL) AS con_suscripcion
    FROM public.subscription_billing_entries e
    LEFT JOIN public.project_subscriptions s ON s.project_id = e.project_id
  ),
  pagos AS (
    SELECT a.project_id, sum(-a.amount_usd) AS total
    FROM asientos a
    WHERE a.amount_usd < 0 AND a.effective_at <= now()
    GROUP BY a.project_id
  ),
  cargos AS (
    SELECT
      a.project_id, a.amount_usd, a.effective_at, a.billing_interval,
      sum(a.amount_usd) OVER (PARTITION BY a.project_id ORDER BY a.effective_at, a.created_at, a.id) AS acumulado
    FROM asientos a
    WHERE a.amount_usd > 0 AND a.effective_at <= now() AND a.con_suscripcion
  ),
  deudas AS (
    SELECT c.project_id, sum(greatest(0, least(c.amount_usd, c.acumulado - coalesce(p.total, 0)))) AS deuda
    FROM cargos c
    LEFT JOIN pagos p ON p.project_id = c.project_id
    WHERE c.effective_at + CASE WHEN c.billing_interval = 'annual' THEN interval '1 year' ELSE interval '1 month' END <= now()
    GROUP BY c.project_id
  )
  SELECT a.project_id, round(coalesce(max(d.deuda), 0), 2), round(sum(a.amount_usd), 2)
  FROM asientos a
  LEFT JOIN deudas d ON d.project_id = a.project_id
  GROUP BY a.project_id;
$$;

-- Usuarios.
CREATE OR REPLACE FUNCTION public.backoffice_usuarios(
  p_busqueda text DEFAULT '',
  p_estado text DEFAULT 'all',
  p_orden text DEFAULT 'alta',
  p_descendente boolean DEFAULT true,
  p_desde integer DEFAULT 0,
  p_cantidad integer DEFAULT 20,
  p_ids uuid[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH vinculos AS (
    SELECT
      m.user_id,
      jsonb_agg(jsonb_build_object('companyId', c.id, 'companyName', c.name, 'role', m.role, 'status', m.status) ORDER BY public.texto_para_buscar(c.name)) AS lista,
      string_agg(c.name, ' ') AS nombres,
      min(public.texto_para_buscar(c.name)) AS primera
    FROM public.company_members m
    JOIN public.companies c ON c.id = m.company_id
    WHERE m.status = 'active'
    GROUP BY m.user_id
  ),
  participa AS (
    SELECT pm.user_id, pm.project_id FROM public.project_members pm WHERE pm.is_active
    UNION
    SELECT uc.user_id, pu.project_id
    FROM public.unit_clients uc
    JOIN public.project_units pu ON pu.id = uc.unit_id
    WHERE uc.status = 'active'
  ),
  obras AS (
    -- Las obras de sus propias empresas no cuentan como colaboración (igual que antes).
    SELECT pa.user_id, count(*) AS cantidad
    FROM participa pa
    JOIN public.projects pr ON pr.id = pa.project_id
    WHERE pr.company_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.company_members cm
        WHERE cm.user_id = pa.user_id AND cm.company_id = pr.company_id AND cm.role = 'owner' AND cm.status = 'active'
      )
    GROUP BY pa.user_id
  ),
  todos AS (
    SELECT
      p.id, p.first_name, p.last_name, p.email, p.phone, p.avatar_url, p.created_at,
      (u.email_confirmed_at IS NOT NULL) AS confirmado,
      coalesce(v.lista, '[]'::jsonb) AS vinculos,
      v.primera,
      coalesce(o.cantidad, 0) AS obras,
      public.texto_para_buscar(coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.email)) AS nombre
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id = p.id
    LEFT JOIN vinculos v ON v.user_id = p.id
    LEFT JOIN obras o ON o.user_id = p.id
    WHERE public.coincide_busqueda(concat_ws(' ', p.first_name, p.last_name, p.email, p.phone, v.nombres), p_busqueda)
      AND (p_ids IS NULL OR p.id = ANY (p_ids))
  ),
  filtrados AS (
    SELECT * FROM todos t
    WHERE p_estado NOT IN ('active', 'inactive') OR t.confirmado = (p_estado = 'active')
  ),
  pagina AS (
    SELECT f.*, row_number() OVER (
      ORDER BY
        CASE WHEN NOT p_descendente THEN CASE p_orden WHEN 'nombre' THEN f.nombre WHEN 'empresa' THEN coalesce(f.primera, '~') WHEN 'estado' THEN f.confirmado::text END END ASC,
        CASE WHEN p_descendente THEN CASE p_orden WHEN 'nombre' THEN f.nombre WHEN 'empresa' THEN coalesce(f.primera, '') WHEN 'estado' THEN f.confirmado::text END END DESC,
        CASE WHEN p_orden = 'obras' AND NOT p_descendente THEN f.obras END ASC,
        CASE WHEN p_orden = 'obras' AND p_descendente THEN f.obras END DESC,
        CASE WHEN p_orden = 'alta' AND NOT p_descendente THEN f.created_at END ASC,
        f.created_at DESC, f.id
    ) AS n
    FROM filtrados f
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtrados),
    'conteo', (SELECT jsonb_build_object('all', count(*), 'active', count(*) FILTER (WHERE confirmado), 'inactive', count(*) FILTER (WHERE NOT confirmado)) FROM todos),
    'filas', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', x.id, 'firstName', coalesce(x.first_name, ''), 'lastName', coalesce(x.last_name, ''), 'email', x.email,
        'phone', x.phone, 'avatarUrl', x.avatar_url, 'createdAt', x.created_at, 'isActive', x.confirmado,
        'memberships', x.vinculos, 'collaborationProjectCount', x.obras
      ) ORDER BY x.n)
      FROM pagina x WHERE x.n > p_desde AND x.n <= p_desde + p_cantidad
    ), '[]'::jsonb)
  );
$$;

-- Empresas.
CREATE OR REPLACE FUNCTION public.backoffice_empresas(
  p_busqueda text DEFAULT '',
  p_orden text DEFAULT 'alta',
  p_descendente boolean DEFAULT true,
  p_desde integer DEFAULT 0,
  p_cantidad integer DEFAULT 20,
  p_ids uuid[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH duenos AS (
    SELECT DISTINCT ON (m.company_id)
      m.company_id, p.id AS user_id, p.email,
      coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.email) AS nombre
    FROM public.company_members m
    JOIN public.profiles p ON p.id = m.user_id
    WHERE m.role = 'owner' AND m.status = 'active'
    ORDER BY m.company_id, m.created_at
  ),
  personas AS (
    SELECT m.company_id, count(*) AS cantidad FROM public.company_members m WHERE m.status = 'active' GROUP BY m.company_id
  ),
  obras AS (
    SELECT pr.company_id, count(*) AS cantidad, sum(CASE WHEN s.project_id IS NULL THEN 0 ELSE coalesce(sa.deuda, 0) END) AS deuda
    FROM public.projects pr
    LEFT JOIN public.project_subscriptions s ON s.project_id = pr.id
    LEFT JOIN public.backoffice_saldos() sa ON sa.project_id = pr.id
    WHERE pr.company_id IS NOT NULL
    GROUP BY pr.company_id
  ),
  filtradas AS (
    SELECT
      c.id, c.name, c.legal_name, c.country, c.tax_id, c.created_at,
      d.user_id, d.nombre AS dueno, d.email AS dueno_mail,
      coalesce(pe.cantidad, 0) AS personas, coalesce(ob.cantidad, 0) AS obras, coalesce(ob.deuda, 0) AS deuda
    FROM public.companies c
    LEFT JOIN duenos d ON d.company_id = c.id
    LEFT JOIN personas pe ON pe.company_id = c.id
    LEFT JOIN obras ob ON ob.company_id = c.id
    WHERE public.coincide_busqueda(concat_ws(' ', c.name, c.legal_name, c.country, c.tax_id, d.nombre, d.email), p_busqueda)
      AND (p_ids IS NULL OR c.id = ANY (p_ids))
  ),
  pagina AS (
    SELECT f.*, row_number() OVER (
      ORDER BY
        CASE WHEN NOT p_descendente THEN CASE p_orden
          WHEN 'nombre' THEN public.texto_para_buscar(f.name)
          WHEN 'dueno' THEN coalesce(public.texto_para_buscar(f.dueno), '~')
          WHEN 'pais' THEN coalesce(nullif(public.texto_para_buscar(f.country), ''), '~') END END ASC,
        CASE WHEN p_descendente THEN CASE p_orden
          WHEN 'nombre' THEN public.texto_para_buscar(f.name)
          WHEN 'dueno' THEN coalesce(public.texto_para_buscar(f.dueno), '')
          WHEN 'pais' THEN coalesce(public.texto_para_buscar(f.country), '') END END DESC,
        CASE WHEN NOT p_descendente THEN CASE p_orden WHEN 'obras' THEN f.obras WHEN 'personas' THEN f.personas WHEN 'deuda' THEN f.deuda END END ASC,
        CASE WHEN p_descendente THEN CASE p_orden WHEN 'obras' THEN f.obras WHEN 'personas' THEN f.personas WHEN 'deuda' THEN f.deuda END END DESC,
        CASE WHEN p_orden = 'alta' AND NOT p_descendente THEN f.created_at END ASC,
        f.created_at DESC, f.id
    ) AS n
    FROM filtradas f
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtradas),
    'filas', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', x.id, 'name', x.name, 'legalName', x.legal_name, 'country', x.country, 'taxId', x.tax_id, 'createdAt', x.created_at,
        'owner', CASE WHEN x.user_id IS NULL THEN NULL ELSE jsonb_build_object('userId', x.user_id, 'name', x.dueno, 'email', x.dueno_mail) END,
        'memberCount', x.personas, 'projectCount', x.obras, 'debtUsd', x.deuda
      ) ORDER BY x.n)
      FROM pagina x WHERE x.n > p_desde AND x.n <= p_desde + p_cantidad
    ), '[]'::jsonb)
  );
$$;

-- Obras y suscripciones.
CREATE OR REPLACE FUNCTION public.backoffice_obras(
  p_busqueda text DEFAULT '',
  p_planes text[] DEFAULT NULL,
  p_estados text[] DEFAULT NULL,
  p_orden text DEFAULT 'alta',
  p_descendente boolean DEFAULT true,
  p_desde integer DEFAULT 0,
  p_cantidad integer DEFAULT 20,
  p_con_deuda boolean DEFAULT false,
  p_ids uuid[] DEFAULT NULL,
  p_empresa uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH miembros AS (
    SELECT pm.project_id, count(*) AS cantidad FROM public.project_members pm WHERE pm.is_active GROUP BY pm.project_id
  ),
  ultimo_pago AS (
    SELECT DISTINCT ON (e.project_id) e.project_id, e.effective_at, abs(e.amount_usd) AS monto
    FROM public.subscription_billing_entries e
    WHERE e.entry_type = 'payment' AND e.effective_at <= now()
    ORDER BY e.project_id, e.effective_at DESC, e.created_at DESC
  ),
  todas AS (
    SELECT
      pr.id, pr.name, pr.location, pr.status, pr.total_surface_m2, pr.created_at,
      c.id AS empresa_id, c.name AS empresa,
      pl.name AS plan, pl.slug AS plan_slug,
      CASE WHEN s.project_id IS NULL THEN NULL WHEN s.billing_interval = 'annual' THEN 'annual' ELSE 'monthly' END AS intervalo,
      nullif(greatest(0, CASE WHEN s.billing_interval = 'annual' THEN coalesce(pl.annual_monthly_price_usd, pl.monthly_price_usd, 0) ELSE coalesce(pl.monthly_price_usd, 0) END), 0) AS monto,
      CASE WHEN s.project_id IS NULL THEN 0 ELSE coalesce(sa.deuda, 0) END AS deuda,
      greatest(0, coalesce(sa.saldo, 0)) AS por_cobrar,
      coalesce(mi.cantidad, 0) AS miembros,
      up.effective_at AS pago_fecha, up.monto AS pago_monto,
      -- Igual que resolveBackofficeProjectSubscriptionStatus de la app.
      CASE
        WHEN s.project_id IS NULL THEN 'inactive'
        WHEN s.status = 'cancelled' THEN 'disabled'
        WHEN s.status = 'past_due' OR coalesce(sa.deuda, 0) > 0 THEN 'expired'
        WHEN pr.status <> 'active' THEN 'inactive'
        WHEN s.status = 'active' THEN 'active'
        ELSE 'inactive'
      END AS estado
    FROM public.projects pr
    LEFT JOIN public.companies c ON c.id = pr.company_id
    LEFT JOIN public.project_subscriptions s ON s.project_id = pr.id
    LEFT JOIN public.subscription_plans pl ON pl.id = s.plan_id
    LEFT JOIN public.backoffice_saldos() sa ON sa.project_id = pr.id
    LEFT JOIN miembros mi ON mi.project_id = pr.id
    LEFT JOIN ultimo_pago up ON up.project_id = pr.id
    WHERE public.coincide_busqueda(concat_ws(' ', pr.name, pr.location, c.name), p_busqueda)
      AND (coalesce(cardinality(p_planes), 0) = 0 OR pl.slug = ANY (p_planes))
      AND (p_ids IS NULL OR pr.id = ANY (p_ids))
      AND (p_empresa IS NULL OR pr.company_id = p_empresa)
  ),
  filtradas AS (
    SELECT * FROM todas t
    WHERE (coalesce(cardinality(p_estados), 0) = 0 OR t.estado = ANY (p_estados))
      AND (NOT p_con_deuda OR t.deuda > 0)
  ),
  pagina AS (
    SELECT f.*, row_number() OVER (
      ORDER BY
        CASE WHEN NOT p_descendente THEN CASE p_orden
          WHEN 'nombre' THEN public.texto_para_buscar(f.name)
          WHEN 'empresa' THEN coalesce(public.texto_para_buscar(f.empresa), '~')
          WHEN 'plan' THEN coalesce(public.texto_para_buscar(f.plan), '~')
          WHEN 'estado' THEN f.estado END END ASC,
        CASE WHEN p_descendente THEN CASE p_orden
          WHEN 'nombre' THEN public.texto_para_buscar(f.name)
          WHEN 'empresa' THEN coalesce(public.texto_para_buscar(f.empresa), '')
          WHEN 'plan' THEN coalesce(public.texto_para_buscar(f.plan), '')
          WHEN 'estado' THEN f.estado END END DESC,
        CASE WHEN NOT p_descendente THEN CASE p_orden
          WHEN 'monto' THEN coalesce(f.monto, 0) WHEN 'porCobrar' THEN f.por_cobrar WHEN 'deuda' THEN f.deuda
          WHEN 'miembros' THEN f.miembros WHEN 'superficie' THEN coalesce(f.total_surface_m2, 0) END END ASC,
        CASE WHEN p_descendente THEN CASE p_orden
          WHEN 'monto' THEN coalesce(f.monto, 0) WHEN 'porCobrar' THEN f.por_cobrar WHEN 'deuda' THEN f.deuda
          WHEN 'miembros' THEN f.miembros WHEN 'superficie' THEN coalesce(f.total_surface_m2, 0) END END DESC,
        CASE WHEN p_orden = 'alta' AND NOT p_descendente THEN f.created_at END ASC,
        CASE WHEN p_orden = 'ultimoPago' AND NOT p_descendente THEN f.pago_fecha END ASC NULLS FIRST,
        CASE WHEN p_orden = 'ultimoPago' AND p_descendente THEN f.pago_fecha END DESC NULLS LAST,
        f.created_at DESC, f.id
    ) AS n
    FROM filtradas f
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM filtradas),
    'conteo', (SELECT jsonb_build_object(
      'all', count(*), 'active', count(*) FILTER (WHERE estado = 'active'), 'inactive', count(*) FILTER (WHERE estado = 'inactive'),
      'expired', count(*) FILTER (WHERE estado = 'expired'), 'disabled', count(*) FILTER (WHERE estado = 'disabled')) FROM todas),
    'conDeuda', (SELECT count(*) FROM todas WHERE deuda > 0),
    'filas', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', x.id, 'name', x.name, 'location', x.location, 'status', x.status, 'subscriptionStatus', x.estado,
        'totalSurfaceM2', x.total_surface_m2,
        'company', CASE WHEN x.empresa_id IS NULL THEN NULL ELSE jsonb_build_object('id', x.empresa_id, 'name', x.empresa) END,
        'planName', x.plan, 'planSlug', x.plan_slug, 'billingInterval', x.intervalo, 'amountUsd', x.monto,
        'porCobrarUsd', x.por_cobrar, 'debtUsd', x.deuda, 'memberCount', x.miembros, 'createdAt', x.created_at,
        'lastPayment', CASE WHEN x.pago_fecha IS NULL THEN NULL ELSE jsonb_build_object('at', x.pago_fecha, 'amountUsd', x.pago_monto) END
      ) ORDER BY x.n)
      FROM pagina x WHERE x.n > p_desde AND x.n <= p_desde + p_cantidad
    ), '[]'::jsonb)
  );
$$;

-- Totales de Cobranzas, de todas las obras (sin importar la búsqueda). El ingreso mensual cuenta
-- solo las suscripciones activas y al día, igual que aggregateClienteBilling de la app.
CREATE OR REPLACE FUNCTION public.backoffice_totales_de_cobranza()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'porMes', coalesce(sum((v->>'amountUsd')::numeric) FILTER (WHERE v->>'subscriptionStatus' = 'active'), 0),
    'deuda', coalesce(sum((v->>'debtUsd')::numeric), 0),
    'obrasConDeuda', count(*) FILTER (WHERE (v->>'debtUsd')::numeric > 0),
    'empresasConDeuda', count(DISTINCT v->'company'->>'id') FILTER (WHERE (v->>'debtUsd')::numeric > 0)
  )
  FROM jsonb_array_elements(public.backoffice_obras('', NULL, NULL, 'alta', true, 0, 2147483647) -> 'filas') AS v;
$$;

-- Buscar a alguien con cuenta. Quien no se puede elegir se descarta ANTES de cortar la lista:
-- así no se quedan afuera los que sí (antes se traían 5 u 8 y después se descartaban).
CREATE OR REPLACE FUNCTION public.backoffice_buscar_personas(
  p_busqueda text,
  p_empresa uuid DEFAULT NULL,
  p_rol text DEFAULT NULL,
  p_sin_otros_duenos boolean DEFAULT false,
  p_cantidad integer DEFAULT 8
)
RETURNS TABLE (id uuid, name text, email text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.id, coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.email), p.email
  FROM public.profiles p
  WHERE btrim(p_busqueda) <> ''
    AND public.coincide_busqueda(concat_ws(' ', p.first_name, p.last_name, p.email, p.phone), p_busqueda)
    -- Ya está en esa empresa con ese rol.
    AND NOT EXISTS (
      SELECT 1 FROM public.company_members m
      WHERE p_empresa IS NOT NULL AND m.company_id = p_empresa AND m.user_id = p.id AND m.status = 'active'
        AND (p_rol IS NULL OR m.role::text = p_rol)
    )
    -- Ya es dueño de otra empresa.
    AND NOT EXISTS (
      SELECT 1 FROM public.company_members m
      WHERE p_sin_otros_duenos AND m.user_id = p.id AND m.role = 'owner' AND m.status = 'active'
        AND (p_empresa IS NULL OR m.company_id <> p_empresa)
    )
  ORDER BY
    (strpos(public.texto_para_buscar(p.email), public.texto_para_buscar(btrim(p_busqueda))) = 1) DESC,
    public.texto_para_buscar(concat_ws(' ', p.first_name, p.last_name, p.email)),
    p.id
  LIMIT least(greatest(p_cantidad, 1), 50);
$$;

-- Empresas por nombre, para elegirlas en un formulario.
CREATE OR REPLACE FUNCTION public.backoffice_buscar_empresas(p_busqueda text, p_cantidad integer DEFAULT 8)
RETURNS TABLE (id uuid, name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT c.id, c.name
  FROM public.companies c
  WHERE btrim(p_busqueda) <> '' AND public.coincide_busqueda(concat_ws(' ', c.name, c.legal_name, c.tax_id), p_busqueda)
  ORDER BY (strpos(public.texto_para_buscar(c.name), public.texto_para_buscar(btrim(p_busqueda))) = 1) DESC, public.texto_para_buscar(c.name), c.id
  LIMIT least(greatest(p_cantidad, 1), 50);
$$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.backoffice_saldos()',
    'public.backoffice_usuarios(text, text, text, boolean, integer, integer, uuid[])',
    'public.backoffice_empresas(text, text, boolean, integer, integer, uuid[])',
    'public.backoffice_obras(text, text[], text[], text, boolean, integer, integer, boolean, uuid[], uuid)',
    'public.backoffice_totales_de_cobranza()',
    'public.backoffice_buscar_personas(text, uuid, text, boolean, integer)',
    'public.backoffice_buscar_empresas(text, integer)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;
