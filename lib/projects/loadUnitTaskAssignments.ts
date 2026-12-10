import type { SupabaseClient } from "@supabase/supabase-js"

import { todasLasFilas } from "@/lib/projects/todasLasFilas"

export async function loadUnitTaskAssignmentsByUnit(
  supabase: SupabaseClient,
  projectId: string,
): Promise<Record<string, string[]>> {
  const filas = await todasLasFilas<{ unit_id: string; rubro_task_id: string }>(
    (desde, hasta) =>
      supabase
        .from("unit_task_assignments")
        .select("unit_id, rubro_task_id")
        .eq("project_id", projectId)
        .order("unit_id")
        .order("rubro_task_id")
        .range(desde, hasta),
    "No se pudieron cargar las tareas asignadas.",
  )

  const byUnit: Record<string, string[]> = {}
  for (const row of filas) {
    if (!byUnit[row.unit_id]) byUnit[row.unit_id] = []
    byUnit[row.unit_id].push(row.rubro_task_id)
  }

  return byUnit
}

/**
 * Qué tareas ya tienen avance cargado en cada unidad (unidad → tareas, sin repetir). Sirve para
 * avisar antes de quitar algo que ya tiene avance. Espejo de tareasConAvance (buildon-api).
 */
export async function loadTasksWithProgressByUnit(
  supabase: SupabaseClient,
  projectId: string,
): Promise<Record<string, string[]>> {
  const filas = await todasLasFilas<{ unit_id: string; task_id: string }>(
    (desde, hasta) =>
      supabase
        .from("progress_entries")
        .select("unit_id, task_id")
        .eq("project_id", projectId)
        .order("unit_id")
        .order("task_id")
        .order("id")
        .range(desde, hasta),
    "No se pudo cargar el avance cargado.",
  )

  const porUnidad: Record<string, Set<string>> = {}
  for (const fila of filas) (porUnidad[fila.unit_id] ??= new Set()).add(fila.task_id)
  return Object.fromEntries(Object.entries(porUnidad).map(([unidad, tareas]) => [unidad, [...tareas].sort()]))
}
