-- Centro de ayuda: guías destacadas en la portada (1 a 4, en ese orden; null = no destacada).
ALTER TABLE public.help_articles
  ADD COLUMN IF NOT EXISTS featured_order smallint CHECK (featured_order BETWEEN 1 AND 4);

-- Un lugar por posición.
CREATE UNIQUE INDEX IF NOT EXISTS help_articles_featured_order_key
  ON public.help_articles (featured_order) WHERE featured_order IS NOT NULL;
