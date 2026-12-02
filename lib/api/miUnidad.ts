"use client"

import { getMiUnidadPageData } from "@/app/project/[projectId]/mi-unidad/actions"
import { apiDisponible, pedirALaApi } from "@/lib/api/navegador"

type MiUnidadDeLaObra = NonNullable<Awaited<ReturnType<typeof getMiUnidadPageData>>>

/** «Mi Unidad» (portal del cliente): con el servidor de datos o, sin él, la server action. */
export async function leerMiUnidad(projectId: string): Promise<MiUnidadDeLaObra> {
  if (apiDisponible()) return pedirALaApi<MiUnidadDeLaObra>(`/obras/${encodeURIComponent(projectId)}/mi-unidad`)
  const datos = await getMiUnidadPageData(projectId)
  if (!datos) throw new Error("No pudimos cargar tu unidad.")
  return datos
}
