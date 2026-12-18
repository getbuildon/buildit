-- Métricas del centro de ayuda que escalan: totales aparte y listas por página, y borrar
-- búsquedas sin resultado ya atendidas. Solo la clave de servicio (backoffice).

CREATE OR REPLACE FUNCTION public.help_metrics_summary(p_desde timestamptz)
RETURNS TABLE (searches bigint, empty_searches bigint, comments bigint)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT
    (SELECT count(*) FROM help_searches s WHERE s.created_at >= p_desde),
    (SELECT count(*) FROM help_searches s WHERE s.created_at >= p_desde AND s.results = 0),
    (SELECT count(*) FROM help_feedback f WHERE NOT f.useful AND f.comment IS NOT NULL)
$$;

-- Lo que se buscó y no encontró nada, agrupado por texto, de a una página. `total` es la
-- cantidad de textos distintos (igual en todas las filas).
CREATE OR REPLACE FUNCTION public.help_search_gaps_page(p_desde timestamptz, p_limit integer, p_offset integer)
RETURNS TABLE (query text, times bigint, last_at timestamptz, total bigint)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT g.query, g.times, g.last_at, count(*) OVER ()
  FROM (
    SELECT lower(btrim(s.query)) AS query, count(*) AS times, max(s.created_at) AS last_at
    FROM help_searches s
    WHERE s.results = 0 AND s.created_at >= p_desde
    GROUP BY lower(btrim(s.query))
  ) g
  ORDER BY g.times DESC, g.last_at DESC, g.query
  LIMIT greatest(1, least(p_limit, 100)) OFFSET greatest(0, p_offset)
$$;

-- Borra las búsquedas sin resultado con esos textos (como se agrupan: minúsculas y sin espacios
-- en los bordes). Devuelve cuántas filas borró.
CREATE OR REPLACE FUNCTION public.help_delete_search_gaps(p_queries text[])
RETURNS integer
LANGUAGE sql VOLATILE SET search_path = public AS $$
  WITH borradas AS (
    DELETE FROM help_searches s
    WHERE s.results = 0 AND lower(btrim(s.query)) = ANY (p_queries)
    RETURNING 1
  )
  SELECT count(*)::integer FROM borradas
$$;

CREATE INDEX IF NOT EXISTS help_feedback_comments_idx ON public.help_feedback (updated_at DESC)
  WHERE NOT useful AND comment IS NOT NULL;

REVOKE EXECUTE ON FUNCTION public.help_metrics_summary(timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.help_search_gaps_page(timestamptz, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.help_delete_search_gaps(text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.help_metrics_summary(timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.help_search_gaps_page(timestamptz, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.help_delete_search_gaps(text[]) TO service_role;
