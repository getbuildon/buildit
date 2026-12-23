import type { SupabaseClient } from "@supabase/supabase-js"
import { estaEnProceso, ultimoEstadoPorPar } from "@/lib/projects/reglasDeSubtareas"
import type { SubtareasDeLaObra } from "@/lib/projects/subtareasDeLaCarga"
import { todasLasFilas } from "@/lib/projects/todasLasFilas"

/**
 * Subtareas: la lista de chequeo de una tarea en un local. Espejo de src/rutas/subtareas.ts
 * del servidor de datos (mismas lecturas y validaciones). Plan: docs/plan-etapa-2/subtareas.md.
 */

export type SubtareasDelLocal = {
  subtareas: { id: string; name: string; sort_order: number }[]
  tildes: { id: string; subtask_id: string; progress_state: string; created_at: string; created_by: string }[]
}

export type TildeDeSubtarea = { id: string; unidadId: string; tareaId: string; subtareaId: string; hecha: boolean }

/** Cada subtarea con si está hecha (último tilde) en ese local. */
export function subtareasConEstado(datos: SubtareasDelLocal | null | undefined, pendientes: TildeDeSubtarea[] = []) {
  if (!datos) return []
  const ultimo = new Map(datos.tildes.map((t) => [t.subtask_id, t.progress_state === "completed"]))
  // Lo que todavía está en la cola (sin señal) manda: es lo último que hizo la persona.
  for (const t of pendientes) ultimo.set(t.subtareaId, t.hecha)
  return [...datos.subtareas]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((sub) => ({ id: sub.id, name: sub.name, hecha: ultimo.get(sub.id) ?? false }))
}

export async function leerSubtareasDelLocal(
  supabase: SupabaseClient,
  obra: string,
  unidad: string,
  tarea: string,
): Promise<SubtareasDelLocal> {
  const [subtareas, tildes] = await Promise.all([
    supabase.from("rubro_subtasks").select("id, name, sort_order").eq("project_id", obra).eq("task_id", tarea).order("sort_order"),
    supabase.rpc("latest_subtask_entries", { p_project_id: obra, p_unit_id: unidad, p_task_id: tarea }),
  ])
  if (subtareas.error || tildes.error) throw new Error("No se pudieron leer las subtareas.")
  return {
    subtareas: subtareas.data ?? [],
    tildes: ((tildes.data ?? []) as SubtareasDelLocal["tildes"]).map(
      ({ id, subtask_id, progress_state, created_at, created_by }) => ({ id, subtask_id, progress_state, created_at, created_by }),
    ),
  }
}

export async function guardarTildesDeSubtareas(
  supabase: SupabaseClient,
  obra: string,
  userId: string,
  tildes: TildeDeSubtarea[],
  hechoEn: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (tildes.length === 0) return { ok: true }
  const ids = [...new Set(tildes.map((t) => t.subtareaId))]
  const { data: subtareas, error } = await supabase.from("rubro_subtasks").select("id, task_id").eq("project_id", obra).in("id", ids)
  if (error) return { ok: false, error: "No se pudieron leer las subtareas." }
  const tareaDe = new Map((subtareas ?? []).map((s) => [s.id as string, s.task_id as string]))
  if (tildes.some((t) => tareaDe.get(t.subtareaId) !== t.tareaId)) {
    return { ok: false, error: "Una de las subtareas ya no existe. Volvé a abrir la tarea." }
  }
  // Solo con la tarea «En proceso» en ese local (un envío repetido vale igual).
  const { data: yaEstan, error: errorAlLeer } = await supabase
    .from("subtask_progress_entries")
    .select("id")
    .eq("project_id", obra)
    .in("id", tildes.map((t) => t.id))
  if (errorAlLeer) return { ok: false, error: "No se pudieron leer las subtareas." }
  const existentes = new Set((yaEstan ?? []).map((f) => f.id as string))
  const nuevos = tildes.filter((t) => !existentes.has(t.id))
  if (nuevos.length === 0) return { ok: true }
  try {
    const estados = await ultimoEstadoPorPar(supabase, obra, nuevos.map((t) => ({ unidad: t.unidadId, tarea: t.tareaId })))
    for (const t of nuevos) {
      const e = estados.get(`${t.unidadId}:${t.tareaId}`)
      if (!e || !estaEnProceso(e.status, e.progress_state)) {
        return { ok: false, error: "Para marcar subtareas, la tarea tiene que estar En proceso." }
      }
    }
  } catch {
    return { ok: false, error: "No se pudo leer el estado de la tarea." }
  }

  const { error: errorAlGuardar } = await supabase.from("subtask_progress_entries").upsert(
    nuevos.map((t) => ({
      id: t.id,
      project_id: obra,
      unit_id: t.unidadId,
      task_id: t.tareaId,
      subtask_id: t.subtareaId,
      status: "submitted",
      progress_state: t.hecha ? "completed" : "pending",
      created_by: userId,
      created_at: hechoEn,
    })),
    { onConflict: "id", ignoreDuplicates: true },
  )
  if (errorAlGuardar) return { ok: false, error: "No se pudieron guardar las subtareas." }
  return { ok: true }
}

/** Conteos, nombres y cuáles están hechas (espejo de subtareasDeLaObra del servidor de datos). */
export async function cargarSubtareasDeLaObra(supabase: SupabaseClient, obra: string): Promise<SubtareasDeLaObra> {
  const error = "No se pudieron leer las subtareas."
  const [subtareas, conteos] = await Promise.all([
    todasLasFilas<{ id: string; task_id: string; name: string }>(
      (d, h) =>
        supabase.from("rubro_subtasks").select("id, task_id, name").eq("project_id", obra).order("sort_order").order("id").range(d, h),
      error,
    ),
    todasLasFilas<{ unit_id: string; task_id: string; completed: number }>(
      (d, h) => supabase.rpc("subtask_counts", { p_project_id: obra }).order("unit_id").order("task_id").range(d, h),
      error,
    ),
  ])
  const totales: Record<string, number> = {}
  const lista: Record<string, { id: string; name: string }[]> = {}
  for (const s of subtareas) {
    totales[s.task_id] = (totales[s.task_id] ?? 0) + 1
    ;(lista[s.task_id] ??= []).push({ id: s.id, name: s.name })
  }
  const hechas: Record<string, number> = {}
  const aMedias = new Set<string>()
  for (const fila of conteos) {
    if (fila.completed === 0) continue
    const par = `${fila.unit_id}:${fila.task_id}`
    hechas[par] = fila.completed
    if (fila.completed < (totales[fila.task_id] ?? 0)) aMedias.add(par)
  }
  const marcadas: Record<string, string[]> = {}
  if (aMedias.size > 0) {
    const tildes = await todasLasFilas<{ unit_id: string; task_id: string; subtask_id: string }>(
      (d, h) =>
        supabase
          .rpc("latest_subtask_entries", { p_project_id: obra })
          .select("unit_id, task_id, subtask_id")
          .eq("progress_state", "completed")
          .order("unit_id")
          .order("subtask_id")
          .range(d, h),
      error,
    )
    for (const t of tildes) {
      const par = `${t.unit_id}:${t.task_id}`
      if (aMedias.has(par)) (marcadas[par] ??= []).push(t.subtask_id)
    }
  }
  return { totales, hechas, lista, marcadas }
}
