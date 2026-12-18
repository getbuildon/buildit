-- Centro de ayuda: temas, guías, votos, vistas, búsquedas y datos de contacto.
-- Con sesión se lee lo publicado; cada persona escribe solo sus votos, vistas y búsquedas.
-- El backoffice escribe con la clave de servicio. Plan: docs/plan-etapa-2/centro-de-ayuda.md.

-- Temas ------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.help_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  description text,
  icon text,
  audience text NOT NULL DEFAULT 'todos' CHECK (audience IN ('equipo', 'cliente', 'todos')),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Guías ------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.help_articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.help_categories(id) ON DELETE RESTRICT,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text NOT NULL CHECK (length(btrim(title)) > 0),
  summary text,
  body text NOT NULL DEFAULT '',
  audience text NOT NULL DEFAULT 'equipo' CHECK (audience IN ('equipo', 'cliente', 'todos')),
  -- Pantallas donde se sugiere (inicio, crear-obra, perfil, resumen, configuracion, …).
  screens text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  sort_order integer NOT NULL DEFAULT 0,
  published_at timestamptz,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS help_articles_category_idx ON public.help_articles (category_id, sort_order);
CREATE INDEX IF NOT EXISTS help_articles_published_idx ON public.help_articles (status) WHERE status = 'published';

-- Votos («¿Te sirvió?»): uno por persona y guía; se puede cambiar.
CREATE TABLE IF NOT EXISTS public.help_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES public.help_articles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  useful boolean NOT NULL,
  comment text CHECK (comment IS NULL OR length(comment) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (article_id, user_id)
);

-- Vistas y búsquedas: solo para las métricas del backoffice.
CREATE TABLE IF NOT EXISTS public.help_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES public.help_articles(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  screen text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS help_views_article_idx ON public.help_views (article_id, created_at);

CREATE TABLE IF NOT EXISTS public.help_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  query text NOT NULL CHECK (length(query) BETWEEN 1 AND 200),
  results integer NOT NULL CHECK (results >= 0),
  audience text CHECK (audience IN ('equipo', 'cliente', 'todos')),
  screen text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS help_searches_created_idx ON public.help_searches (created_at);

-- Contacto (una sola fila).
CREATE TABLE IF NOT EXISTS public.help_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  whatsapp text CHECK (whatsapp IS NULL OR whatsapp ~ '^[0-9]{8,15}$'),
  email text CHECK (email IS NULL OR email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  hours text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.help_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

-- updated_at --------------------------------------------------------------------
DROP TRIGGER IF EXISTS help_categories_updated_at ON public.help_categories;
CREATE TRIGGER help_categories_updated_at BEFORE UPDATE ON public.help_categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS help_articles_updated_at ON public.help_articles;
CREATE TRIGGER help_articles_updated_at BEFORE UPDATE ON public.help_articles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS help_feedback_updated_at ON public.help_feedback;
CREATE TRIGGER help_feedback_updated_at BEFORE UPDATE ON public.help_feedback
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS help_settings_updated_at ON public.help_settings;
CREATE TRIGGER help_settings_updated_at BEFORE UPDATE ON public.help_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Permisos ----------------------------------------------------------------------
ALTER TABLE public.help_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.help_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.help_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.help_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.help_searches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.help_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.help_categories, public.help_articles, public.help_feedback,
  public.help_views, public.help_searches, public.help_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.help_categories, public.help_articles, public.help_settings TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.help_feedback TO authenticated;
GRANT INSERT ON public.help_views, public.help_searches TO authenticated;
GRANT ALL ON public.help_categories, public.help_articles, public.help_feedback,
  public.help_views, public.help_searches, public.help_settings TO service_role;

DROP POLICY IF EXISTS help_categories_select ON public.help_categories;
CREATE POLICY help_categories_select ON public.help_categories FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS help_articles_select_published ON public.help_articles;
CREATE POLICY help_articles_select_published ON public.help_articles
  FOR SELECT TO authenticated USING (status = 'published');

DROP POLICY IF EXISTS help_settings_select ON public.help_settings;
CREATE POLICY help_settings_select ON public.help_settings FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS help_feedback_select_own ON public.help_feedback;
CREATE POLICY help_feedback_select_own ON public.help_feedback
  FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS help_feedback_insert_own ON public.help_feedback;
CREATE POLICY help_feedback_insert_own ON public.help_feedback
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS help_feedback_update_own ON public.help_feedback;
CREATE POLICY help_feedback_update_own ON public.help_feedback
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS help_views_insert_own ON public.help_views;
CREATE POLICY help_views_insert_own ON public.help_views
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS help_searches_insert_own ON public.help_searches;
CREATE POLICY help_searches_insert_own ON public.help_searches
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

-- Imágenes de las guías: públicas para leer; se suben desde el backoffice (clave de servicio).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('help-images', 'help-images', true, 2097152, ARRAY['image/jpeg', 'image/webp', 'image/png', 'image/gif']::text[])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS help_images_select_public ON storage.objects;
CREATE POLICY help_images_select_public ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'help-images');

-- Métricas para el backoffice (solo la clave de servicio) -----------------------------
CREATE OR REPLACE FUNCTION public.help_article_stats(p_desde timestamptz)
RETURNS TABLE (article_id uuid, views bigint, useful bigint, not_useful bigint)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT a.id,
    (SELECT count(*) FROM help_views v WHERE v.article_id = a.id AND v.created_at >= p_desde),
    (SELECT count(*) FROM help_feedback f WHERE f.article_id = a.id AND f.useful),
    (SELECT count(*) FROM help_feedback f WHERE f.article_id = a.id AND NOT f.useful)
  FROM help_articles a
$$;

-- Lo que se buscó y no encontró nada, agrupado por texto.
CREATE OR REPLACE FUNCTION public.help_search_gaps(p_desde timestamptz)
RETURNS TABLE (query text, times bigint, last_at timestamptz)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT lower(btrim(s.query)), count(*), max(s.created_at)
  FROM help_searches s
  WHERE s.results = 0 AND s.created_at >= p_desde
  GROUP BY lower(btrim(s.query))
  ORDER BY count(*) DESC, max(s.created_at) DESC
  LIMIT 50
$$;

REVOKE EXECUTE ON FUNCTION public.help_article_stats(timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.help_search_gaps(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.help_article_stats(timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.help_search_gaps(timestamptz) TO service_role;
