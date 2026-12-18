"use client"

import { useSyncExternalStore } from "react"

/**
 * El panel de ayuda es uno solo para toda la app (components/ayuda/PanelDeAyuda.tsx, montado en
 * AppProviders). Cualquier pantalla lo abre con `abrirAyuda()`, o directo en una guía con
 * `abrirAyuda("cargar-avance")` (por ejemplo, desde una pantalla vacía).
 */
type Estado = { abierto: boolean; slug: string | null; vez: number }

let estado: Estado = { abierto: false, slug: null, vez: 0 }
const oyentes = new Set<() => void>()

function cambiar(siguiente: Estado) {
  estado = siguiente
  oyentes.forEach((oyente) => oyente())
}

export function abrirAyuda(slug: string | null = null) {
  cambiar({ abierto: true, slug, vez: estado.vez + 1 })
}

export function cerrarAyuda() {
  cambiar({ ...estado, abierto: false })
}

const suscribir = (oyente: () => void) => {
  oyentes.add(oyente)
  return () => oyentes.delete(oyente)
}

export function usePanelDeAyuda(): Estado {
  return useSyncExternalStore(suscribir, () => estado, () => estado)
}
