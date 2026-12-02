import type { SupabaseClient } from "@supabase/supabase-js"

import { todasLasFilas } from "@/lib/projects/todasLasFilas"

export type LatestProgressEntry = {
  id: string
  project_id: string
  floor_id: string | null
  unit_id: string | null
  category_id: string
  task_id: string
  created_by: string
  status: string
  progress_state: string
  comment: string | null
  submitted_at: string | null
  created_at: string
}

export type LoadLatestProgressEntriesOptions = {
  unitId?: string | null
  statuses?: Array<"draft" | "submitted" | "approved" | "rejected">
}

export async function loadLatestProgressEntries(
  supabase: SupabaseClient,
  projectId: string,
  options: LoadLatestProgressEntriesOptions = {},
): Promise<LatestProgressEntry[]> {
  const params: {
    p_project_id: string
    p_unit_id?: string
    p_statuses?: Array<"draft" | "submitted" | "approved" | "rejected">
  } = { p_project_id: projectId }

  if (options.unitId) {
    params.p_unit_id = options.unitId
  }
  if (options.statuses && options.statuses.length > 0) {
    params.p_statuses = options.statuses
  }

  return todasLasFilas<LatestProgressEntry>(
    (desde, hasta) =>
      supabase
        .rpc("latest_progress_entries", params)
        .order("unit_id")
        .order("task_id")
        .order("id")
        .range(desde, hasta),
    "No se pudieron cargar los avances.",
  )
}
