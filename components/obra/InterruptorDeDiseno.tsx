"use client"

import { useSyncExternalStore } from "react"

/*
 * Interruptor temporal entre el diseño anterior y la propuesta de «Cargar avance», mientras el
 * cliente valida la propuesta. Se recuerda en este navegador. Cuando se elija un diseño, borrar
 * este archivo y el que sobre de CargarAvance / CargarAvancePropuesta (y su uso en TrabajoDiario).
 */

const CLAVE = "buildon:carga-diseno-anterior"
const EVENTO = "buildon:carga-diseno-cambio"

function suscribir(avisar: () => void) {
  window.addEventListener(EVENTO, avisar)
  window.addEventListener("storage", avisar)
  return () => {
    window.removeEventListener(EVENTO, avisar)
    window.removeEventListener("storage", avisar)
  }
}

const leer = () => window.localStorage.getItem(CLAVE) === "1"

/** true si en este navegador se eligió ver el diseño anterior. */
export function useDisenoAnterior(): boolean {
  return useSyncExternalStore(suscribir, leer, () => false)
}

function elegir(anterior: boolean) {
  if (anterior) window.localStorage.setItem(CLAVE, "1")
  else window.localStorage.removeItem(CLAVE)
  window.dispatchEvent(new Event(EVENTO))
}

/** Enlace chico y discreto para pasar de un diseño al otro. */
export function InterruptorDeDiseno({ className = "" }: { className?: string }) {
  const anterior = useDisenoAnterior()
  return (
    <button
      type="button"
      onClick={() => elegir(!anterior)}
      className={`focus-ring self-center rounded-box px-related text-meta text-ink-subtle underline-offset-2 hover:text-ink-muted hover:underline ${className}`}
    >
      {anterior ? "Ver el diseño nuevo" : "Ver el diseño anterior"}
    </button>
  )
}
