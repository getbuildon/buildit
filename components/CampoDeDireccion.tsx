"use client"

import { useRef, useState } from "react"

import { AddressField, type AddressFieldProps, type AddressSuggestion } from "@/library/molecules/address-field/AddressField"
import { detalleDeDireccion, nuevaSesionDeDireccion, sugerirDirecciones } from "@/lib/api/direcciones"
import type { UbicacionElegida } from "@/lib/projects/ubicacion"

type Props = Omit<AddressFieldProps, "search" | "onPick" | "onValueChange" | "value"> & {
  value: string
  /**
   * Cada cambio: el texto y, si se eligió una sugerencia, su ubicación exacta (null si se
   * escribió a mano).
   */
  onChange: (texto: string, ubicacion: UbicacionElegida | null) => void
}

/** La dirección de una obra, con sugerencias de Google mientras se escribe. Se usa en todos lados. */
export function CampoDeDireccion({ value, onChange, ...props }: Props) {
  const sesion = useRef<string | null>(null)
  const [cargando, setCargando] = useState(false)

  const buscar = (texto: string, signal: AbortSignal) => {
    sesion.current ??= nuevaSesionDeDireccion()
    return sugerirDirecciones(texto, sesion.current, signal)
  }

  const elegir = async (s: AddressSuggestion) => {
    // Queda lo que se eligió, tal como se vio en la lista (la dirección «formal» de Google
    // puede ser más corta: para una ciudad es solo «Córdoba»). De Google se toman solo las
    // coordenadas y la localidad, que llegan enseguida.
    const texto = [s.main, s.secondary].filter(Boolean).join(", ")
    onChange(texto, null)
    const token = sesion.current ?? nuevaSesionDeDireccion()
    sesion.current = null
    setCargando(true)
    try {
      const d = await detalleDeDireccion(s.id, token)
      onChange(texto, { placeId: d.placeId, lat: d.lat, lng: d.lng, ciudad: d.ciudad })
    } catch {
      // Queda el texto: se guarda como escrito a mano.
    } finally {
      setCargando(false)
    }
  }

  return (
    <AddressField
      {...props}
      value={value}
      onValueChange={(texto) => onChange(texto, null)}
      search={buscar}
      onPick={(s) => void elegir(s)}
      aria-busy={cargando || undefined}
      footer="Sugerencias de Google"
    />
  )
}
