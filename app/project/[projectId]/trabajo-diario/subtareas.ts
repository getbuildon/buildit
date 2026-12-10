"use server"

import { createClient } from "@/utils/supabase/server"
import { getAuthenticatedUserOrNull, requireAuthenticatedUser } from "@/lib/authHelpers"
import { checkProjectPermission } from "@/lib/project/projectAccess"
import {
  guardarTildesDeSubtareas,
  leerSubtareasDelLocal,
  type SubtareasDelLocal,
  type TildeDeSubtarea,
} from "@/lib/projects/subtareas"

/** Sin servidor de datos: las subtareas de una tarea en un local (lo filtra la seguridad de la base). */
export async function getSubtareasDelLocal(
  projectId: string,
  unitId: string,
  taskId: string,
): Promise<SubtareasDelLocal | null> {
  const user = await getAuthenticatedUserOrNull()
  if (!user) return null
  const supabase = await createClient()
  return leerSubtareasDelLocal(supabase, projectId.trim(), unitId.trim(), taskId.trim()).catch(() => null)
}

/** Sin servidor de datos: tildar o destildar subtareas. */
export async function saveSubtareasDelLocal(
  projectId: string,
  tildes: TildeDeSubtarea[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const id = projectId.trim()
  const permission = await checkProjectPermission(id, "loadProgress")
  if (!permission.ok) return { ok: false, error: permission.error }
  const user = await requireAuthenticatedUser()
  const supabase = await createClient()
  return guardarTildesDeSubtareas(supabase, id, user.id, tildes, new Date().toISOString())
}
