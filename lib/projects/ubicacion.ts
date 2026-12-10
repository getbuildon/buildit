/**
 * Ubicación exacta de una obra: cuando la dirección se elige de las sugerencias. `undefined` en
 * un guardado = no se tocó la dirección; `null` = se escribió a mano (se borra la anterior).
 */
export type UbicacionElegida = { placeId: string; lat: number; lng: number; ciudad: string | null }

export function ubicacionValida(u: unknown): u is UbicacionElegida {
  if (!u || typeof u !== "object") return false
  const v = u as Record<string, unknown>
  return (
    typeof v.placeId === "string" &&
    /^[A-Za-z0-9_-]{10,300}$/.test(v.placeId) &&
    typeof v.lat === "number" &&
    v.lat >= -90 &&
    v.lat <= 90 &&
    typeof v.lng === "number" &&
    v.lng >= -180 &&
    v.lng <= 180 &&
    (v.ciudad === null || (typeof v.ciudad === "string" && v.ciudad.length <= 200))
  )
}

/** Columnas de `projects` para guardar: nada si no se tocó, vacías si se escribió a mano. */
export function columnasDeUbicacion(u: UbicacionElegida | null | undefined) {
  if (u === undefined) return {}
  const ok = u !== null && ubicacionValida(u)
  return {
    location_lat: ok ? u.lat : null,
    location_lng: ok ? u.lng : null,
    location_place_id: ok ? u.placeId : null,
    location_city: ok ? u.ciudad : null,
  }
}
