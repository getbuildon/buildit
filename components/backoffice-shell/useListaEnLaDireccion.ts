"use client"

import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"

import { useBackofficeSearchParams } from "@/components/backoffice-shell/BackofficeNavigationContext"

const ESPERA_MS = 300

/**
 * Búsqueda, página y filtros de una lista, guardados en la dirección: se comparten, se
 * recargan y el Resumen puede mandar a una búsqueda.
 */
export function useListaEnLaDireccion() {
  const pathname = usePathname()
  const params = useBackofficeSearchParams()
  const q = params.get("q") ?? ""
  const pagina = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1)

  const [busqueda, setBusqueda] = useState(q)
  const [previa, setPrevia] = useState(q)
  // Si la dirección cambió por afuera (un link del Resumen, atrás), manda la dirección.
  if (previa !== q) {
    setPrevia(q)
    if (busqueda.trim() !== q) setBusqueda(q)
  }

  /** Cambia filtros y vuelve a la primera página (salvo que se pida una). null = sacar. */
  const cambiar = (cambios: Record<string, string | null>) => {
    const siguiente = new URLSearchParams(params.toString())
    siguiente.delete("page")
    for (const [clave, valor] of Object.entries(cambios)) {
      if (valor) siguiente.set(clave, valor)
      else siguiente.delete(clave)
    }
    const texto = siguiente.toString()
    // Solo la dirección (sin pedir la página al servidor); useSearchParams se entera.
    window.history.replaceState(null, "", texto ? `${pathname}?${texto}` : pathname)
  }

  useEffect(() => {
    const texto = busqueda.trim()
    if (texto === q) return
    const reloj = window.setTimeout(() => cambiar({ q: texto || null }), ESPERA_MS)
    return () => window.clearTimeout(reloj)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al escribir
  }, [busqueda])

  return {
    q,
    pagina,
    params,
    busqueda,
    setBusqueda,
    cambiar,
    irA: (n: number) => cambiar({ page: n > 1 ? String(n) : null }),
  }
}
