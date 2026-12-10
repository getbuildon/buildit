-- Subtareas: una lista de chequeo dentro de cada tarea, igual para todos los locales donde va.
-- Etapa 1: no cuentan para el porcentaje ni se certifican. Los tildes se guardan con la misma
-- forma que progress_entries (se agregan filas, con estado y autor) para poder certificarlos más
-- adelante con el mismo circuito. Van en tablas aparte para no tocar el circuito de avance por
-- (local, tarea). Plan: docs/plan-etapa-2/subtareas.md.

-- rubro_subtasks --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.rubro_subtasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES public.rubro_tasks(id) ON DELETE CASCADE,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rubro_subtasks_task_idx ON public.rubro_subtasks (task_id, sort_order);
CREATE INDEX IF NOT EXISTS rubro_subtasks_project_idx ON public.rubro_subtasks (project_id);

ALTER TABLE public.rubro_subtasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rubro_subtasks_select_member ON public.rubro_subtasks;
CREATE POLICY rubro_subtasks_select_member ON public.rubro_subtasks
  FOR SELECT TO authenticated
  USING (public.user_can_access_project(project_id));

DROP POLICY IF EXISTS rubro_subtasks_insert_configure ON public.rubro_subtasks;
CREATE POLICY rubro_subtasks_insert_configure ON public.rubro_subtasks
  FOR INSERT TO authenticated
  WITH CHECK (public.user_can_configure_project(project_id));

DROP POLICY IF EXISTS rubro_subtasks_update_configure ON public.rubro_subtasks;
CREATE POLICY rubro_subtasks_update_configure ON public.rubro_subtasks
  FOR UPDATE TO authenticated
  USING (public.user_can_configure_project(project_id))
  WITH CHECK (public.user_can_configure_project(project_id));

DROP POLICY IF EXISTS rubro_subtasks_delete_configure ON public.rubro_subtasks;
CREATE POLICY rubro_subtasks_delete_configure ON public.rubro_subtasks
  FOR DELETE TO authenticated
  USING (public.user_can_configure_project(project_id));

-- subtask_progress_entries ----------------------------------------------------
-- Cada tilde (o destilde) es una fila nueva; vale la última por (local, subtarea).
CREATE TABLE IF NOT EXISTS public.subtask_progress_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  unit_id uuid NOT NULL REFERENCES public.project_units(id) ON DELETE RESTRICT DEFERRABLE INITIALLY IMMEDIATE,
  task_id uuid NOT NULL REFERENCES public.rubro_tasks(id) ON DELETE RESTRICT,
  subtask_id uuid NOT NULL REFERENCES public.rubro_subtasks(id) ON DELETE RESTRICT,
  -- Etapa 2: pasa a approved al certificar. Hoy siempre submitted.
  status public.progress_status NOT NULL DEFAULT 'submitted',
  -- Etapa 1: pending (destildada) o completed (tildada).
  progress_state public.progress_state NOT NULL,
  comment text,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS subtask_progress_entries_latest_idx
  ON public.subtask_progress_entries (project_id, unit_id, subtask_id, created_at DESC);
CREATE INDEX IF NOT EXISTS subtask_progress_entries_subtask_idx ON public.subtask_progress_entries (subtask_id);
CREATE INDEX IF NOT EXISTS subtask_progress_entries_task_idx ON public.subtask_progress_entries (task_id);
CREATE INDEX IF NOT EXISTS subtask_progress_entries_unit_idx ON public.subtask_progress_entries (unit_id);
CREATE INDEX IF NOT EXISTS subtask_progress_entries_created_by_idx ON public.subtask_progress_entries (created_by);

ALTER TABLE public.subtask_progress_entries ENABLE ROW LEVEL SECURITY;

-- Igual que progress_entries: el equipo ve todo; el cliente, lo de sus locales.
DROP POLICY IF EXISTS subtask_progress_entries_select_member ON public.subtask_progress_entries;
CREATE POLICY subtask_progress_entries_select_member ON public.subtask_progress_entries
  FOR SELECT TO authenticated
  USING (
    public.is_project_staff(project_id)
    OR unit_id = ANY (public.user_client_unit_ids(project_id))
  );

-- Tildan los que cargan avance. Nunca se inserta aprobado: eso será al certificar.
DROP POLICY IF EXISTS subtask_progress_entries_insert_member ON public.subtask_progress_entries;
CREATE POLICY subtask_progress_entries_insert_member ON public.subtask_progress_entries
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = (select auth.uid())
    AND status <> 'approved'
    AND (
      public.has_project_permission(project_id, 'loadProgress')
      OR public.has_project_permission(project_id, 'configureProject')
    )
  );

-- Etapa 2: solo se actualiza al certificar.
DROP POLICY IF EXISTS subtask_progress_entries_update_certify ON public.subtask_progress_entries;
CREATE POLICY subtask_progress_entries_update_certify ON public.subtask_progress_entries
  FOR UPDATE TO authenticated
  USING (public.has_project_permission(project_id, 'certifyTasks'))
  WITH CHECK (public.has_project_permission(project_id, 'certifyTasks'));

-- Lecturas -------------------------------------------------------------------
-- El último tilde de cada (local, subtarea). Se puede acotar a un local y a una tarea.
CREATE OR REPLACE FUNCTION public.latest_subtask_entries(
  p_project_id uuid,
  p_unit_id uuid DEFAULT NULL,
  p_task_id uuid DEFAULT NULL
)
RETURNS SETOF public.subtask_progress_entries
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT DISTINCT ON (e.unit_id, e.subtask_id) e.*
  FROM public.subtask_progress_entries e
  WHERE e.project_id = p_project_id
    AND (p_unit_id IS NULL OR e.unit_id = p_unit_id)
    AND (p_task_id IS NULL OR e.task_id = p_task_id)
  ORDER BY e.unit_id, e.subtask_id, e.created_at DESC
$$;

-- Cuántas subtareas tildadas tiene cada (local, tarea), ya contado en la base: las pantallas
-- muestran «3 de 5» sin traerse los tildes. Solo vienen los pares con algún tilde; el total
-- de cada tarea sale de rubro_subtasks.
CREATE OR REPLACE FUNCTION public.subtask_counts(
  p_project_id uuid,
  p_unit_id uuid DEFAULT NULL
)
RETURNS TABLE (unit_id uuid, task_id uuid, completed integer)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT u.unit_id, u.task_id, count(*) FILTER (WHERE u.progress_state = 'completed')::integer
  FROM public.latest_subtask_entries(p_project_id, p_unit_id, NULL) u
  GROUP BY u.unit_id, u.task_id
$$;

GRANT EXECUTE ON FUNCTION public.latest_subtask_entries(uuid, uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.subtask_counts(uuid, uuid) TO authenticated;
