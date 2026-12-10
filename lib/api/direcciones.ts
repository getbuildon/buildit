"use client"

import type { AddressSuggestion } from "@/library/molecules/address-field/AddressField"
import { apiDisponible, pedirALaApi } from "@/lib/api/navegador"
import type { UbicacionElegida } from "@/lib/projects/ubicacion"

/**
 * Sugerencias de dirección (Google Places, por el servidor de datos: la clave no llega acá).
 * Sin servidor de datos o sin señal, no hay sugerencias y se escribe libre.
 */

/** Un token por cada dirección que se escribe: Google cobra sugerencias + elegida como una sesión. */
export const nuevaSesionDeDireccion = () => crypto.randomUUID().replace(/-/g, "")

export async function sugerirDirecciones(texto: string, sesion: string, signal: AbortSignal): Promise<AddressSuggestion[]> {
  if (!apiDisponible() || (typeof navigator !== "undefined" && !navigator.onLine)) return []
  const q = new URLSearchParams({ q: texto, sesion })
  return (await pedirALaApi<{ sugerencias: AddressSuggestion[] }>(`/direcciones/sugerencias?${q}`, { signal })).sugerencias
}

export type DireccionElegida = UbicacionElegida & { direccion: string }

export async function detalleDeDireccion(id: string, sesion: string): Promise<DireccionElegida> {
  const d = await pedirALaApi<{ placeId: string; direccion: string; lat: number; lng: number; ciudad: string | null }>(
    `/direcciones/${encodeURIComponent(id)}?${new URLSearchParams({ sesion })}`,
  )
  return { placeId: d.placeId, direccion: d.direccion, lat: d.lat, lng: d.lng, ciudad: d.ciudad }
}
