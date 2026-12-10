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
import { apiDisponible, enviarALaApi, ErrorDeApi, pedirALaApi } from "@/lib/api/navegador"

/**
 * Configuración de la obra: con el servidor de datos o, sin él, las server actions de
 * siempre (app/project/[projectId]/configuracion/actions.ts). Mismas firmas y respuestas.
 */

const ruta = (projectId: string) => `/obras/${encodeURIComponent(projectId)}/configuracion`

async function escribir<T>(
  destino: string,
  cuerpo: unknown,
): Promise<T | { ok: false; error: string; versionCambiada?: true }> {
  try {
    return await enviarALaApi<T>(destino, cuerpo)
  } catch (error) {
    // 409: otra persona guardó antes (versionDeObra). La pantalla ofrece ver lo último.
    if (error instanceof ErrorDeApi && error.code === "version_cambiada") {
      return { ok: false, error: error.message, versionCambiada: true }
    }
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
  const [projectId, floors, version] = args
  return escribir(`${ruta(projectId)}/estructura`, { floors, version })
}

export async function guardarRubros(...args: Parameters<typeof saveProjectRubros>): ReturnType<typeof saveProjectRubros> {
  if (!apiDisponible()) return saveProjectRubros(...args)
  const [projectId, groups, version] = args
  return escribir(`${ruta(projectId)}/rubros`, { groups, version })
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
  const [projectId, deseadas, previas = {}, version] = args
  return escribir(`${ruta(projectId)}/asignaciones`, {
    altas: diferencia(deseadas, previas),
    bajas: diferencia(previas, deseadas),
    version,
  })
}

/**
 * Las imágenes (portada, planos, renders) se guardan directo en la base: esto solo hace que
 * el canal en vivo avise a los demás. Si falla, no pasa nada (se enteran al navegar).
 */
export async function avisarImagenesGuardadas(projectId: string): Promise<void> {
  if (!apiDisponible()) return
  await enviarALaApi(`${ruta(projectId)}/imagenes`, {}).catch(() => undefined)
}
