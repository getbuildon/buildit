"use client"

import {
  getConfigPageData,
  saveProjectRubros,
  saveProjectStructure,
  setUnitTaskAssignments,
  updateProjectBasics,
  type ConfigPageData,
} from "@/app/project/[projectId]/configuracion/actions"
import { comoResultado } from "@/lib/api/conCopia"
import { apiDisponible, enviarALaApi, pedirALaApi } from "@/lib/api/navegador"

/**
 * Configuración de la obra: con el servidor de datos o, sin él, las server actions de
 * siempre (app/project/[projectId]/configuracion/actions.ts). Mismas firmas y respuestas.
 */

const ruta = (projectId: string) => `/obras/${encodeURIComponent(projectId)}/configuracion`

async function escribir<T>(destino: string, cuerpo: unknown): Promise<T | { ok: false; error: string }> {
  try {
    return await enviarALaApi<T>(destino, cuerpo)
  } catch (error) {
    return comoResultado(error)
  }
}

export async function leerConfiguracion(projectId: string): Promise<ConfigPageData | null> {
  if (!apiDisponible()) return getConfigPageData(projectId)
  const datos = await pedirALaApi<ConfigPageData & { version?: string }>(ruta(projectId))
  delete datos.version
  return datos
}

export async function guardarDatosBasicos(...args: Parameters<typeof updateProjectBasics>): ReturnType<typeof updateProjectBasics> {
  if (!apiDisponible()) return updateProjectBasics(...args)
  const { projectId, ...datos } = args[0]
  return escribir(`${ruta(projectId)}/datos`, datos)
}

export async function guardarEstructura(...args: Parameters<typeof saveProjectStructure>): ReturnType<typeof saveProjectStructure> {
  if (!apiDisponible()) return saveProjectStructure(...args)
  const [projectId, floors] = args
  return escribir(`${ruta(projectId)}/estructura`, { floors })
}

export async function guardarRubros(...args: Parameters<typeof saveProjectRubros>): ReturnType<typeof saveProjectRubros> {
  if (!apiDisponible()) return saveProjectRubros(...args)
  const [projectId, groups] = args
  return escribir(`${ruta(projectId)}/rubros`, { groups })
}

/** Lo que está en `de` y no en `menos`, por unidad. */
function diferencia(de: Record<string, string[]>, menos: Record<string, string[]>): Record<string, string[]> {
  const resultado: Record<string, string[]> = {}
  for (const [unidad, tareas] of Object.entries(de)) {
    const quitar = new Set(menos[unidad] ?? [])
    const quedan = tareas.filter((tarea) => !quitar.has(tarea))
    if (quedan.length > 0) resultado[unidad] = quedan
  }
  return resultado
}

/** Al servidor viaja solo lo que cambió (en una obra grande la lista entera son miles de filas). */
export async function guardarAsignaciones(
  ...args: Parameters<typeof setUnitTaskAssignments>
): ReturnType<typeof setUnitTaskAssignments> {
  if (!apiDisponible()) return setUnitTaskAssignments(...args)
  const [projectId, deseadas, previas = {}] = args
  return escribir(`${ruta(projectId)}/asignaciones`, {
    altas: diferencia(deseadas, previas),
    bajas: diferencia(previas, deseadas),
  })
}
