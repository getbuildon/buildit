"use client"

import { leerCentroDeAyudaAction, registrarBusquedaAction, registrarVistaAction, votarGuiaAction } from "@/app/ayuda/actions"
import type { CentroDeAyuda } from "@/lib/ayuda/tipos"
import { apiDisponible, enviarALaApi, pedirALaApi } from "@/lib/api/navegador"

/**
 * Centro de ayuda: con el servidor de datos o, sin él, las server actions. La lectura se guarda
 * en el dispositivo (useLecturaConCopia), así las guías se leen sin señal. Vistas, votos y
 * búsquedas son para las métricas: si fallan, no se avisa ni se reintenta.
 */
export async function leerCentroDeAyuda(): Promise<CentroDeAyuda> {
  if (!apiDisponible()) return leerCentroDeAyudaAction()
  const { temas, guias, contacto, votos } = await pedirALaApi<CentroDeAyuda & { version: string }>("/ayuda")
  return { temas, guias, contacto, votos }
}

export function registrarVista(guiaId: string, pantalla: string | null): void {
  const envio = apiDisponible() ? enviarALaApi("/ayuda/vistas", { guiaId, pantalla }) : registrarVistaAction(guiaId, pantalla)
  void envio.catch(() => undefined)
}

export async function votarGuia(guiaId: string, util: boolean, comentario: string | null): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!apiDisponible()) return votarGuiaAction(guiaId, util, comentario)
  try {
    await enviarALaApi("/ayuda/votos", { guiaId, util, comentario })
    return { ok: true }
  } catch {
    return { ok: false, error: "No pudimos guardar tu respuesta. Probá de nuevo." }
  }
}

export function registrarBusqueda(texto: string, resultados: number, audiencia: string | null, pantalla: string | null): void {
  const envio = apiDisponible()
    ? enviarALaApi("/ayuda/busquedas", { texto, resultados, audiencia, pantalla })
    : registrarBusquedaAction(texto, resultados, audiencia, pantalla)
  void envio.catch(() => undefined)
}
