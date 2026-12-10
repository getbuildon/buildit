"use client"

import {
  getPortalClientesPageData,
  savePortalClientesContent,
  type PortalClientesPageData,
} from "@/app/project/[projectId]/portal-clientes/actions"
import { comoResultado } from "@/lib/api/conCopia"
import { apiDisponible, enviarALaApi, ErrorDeApi, pedirALaApi } from "@/lib/api/navegador"

/**
 * Portal Clientes (lo que edita el equipo): con el servidor de datos o, sin él, las server
 * actions de siempre. Mismas firmas y respuestas.
 */

const ruta = (projectId: string) => `/obras/${encodeURIComponent(projectId)}/portal`

export async function leerPortal(projectId: string): Promise<PortalClientesPageData> {
  if (!apiDisponible()) return getPortalClientesPageData(projectId)
  const datos = await pedirALaApi<PortalClientesPageData & { version?: string }>(ruta(projectId))
  delete datos.version
  return datos
}

export async function guardarPortal(
  ...args: Parameters<typeof savePortalClientesContent>
): ReturnType<typeof savePortalClientesContent> {
  if (!apiDisponible()) return savePortalClientesContent(...args)
  const { projectId, ...datos } = args[0]
  try {
    return await enviarALaApi(ruta(projectId), datos)
  } catch (error) {
    // 409: otra persona publicó antes (versionDeObra). La pantalla ofrece ver lo último.
    if (error instanceof ErrorDeApi && error.code === "version_cambiada") {
      return { ok: false, error: error.message, versionCambiada: true }
    }
    return comoResultado(error)
  }
}
