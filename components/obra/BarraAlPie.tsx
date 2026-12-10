"use client"

import { useSyncExternalStore, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { PIE_ID } from "@/library/layouts/workspace/WorkspaceLayout"

// El lugar al pie lo arma el marco en el mismo momento que la pantalla: se vuelve a buscar
// un cuadro después, por si en el primer render todavía no estaba en la página.
const buscarDeNuevo = (avisar: () => void) => {
  const cuadro = requestAnimationFrame(avisar)
  return () => cancelAnimationFrame(cuadro)
}

/** Pone lo que recibe en el lugar fijo al pie de la página, debajo del área que scrollea. */
export function BarraAlPieDelContenido({ children }: { children: ReactNode }) {
  const destino = useSyncExternalStore(
    buscarDeNuevo,
    () => document.getElementById(PIE_ID),
    () => null,
  )
  return destino ? createPortal(children, destino) : null
}
