"use client"

import dynamic from "next/dynamic"
import { useState } from "react"

import { usePanelDeAyuda } from "./abrirAyuda"

// El panel se descarga recién la primera vez que alguien lo abre: no suma peso al arrancar.
const PanelDeAyuda = dynamic(() => import("./PanelDeAyuda").then((m) => m.PanelDeAyuda), { ssr: false })

export function AyudaGlobal() {
  const { abierto } = usePanelDeAyuda()
  // Una vez abierto queda montado (así se ve la animación de cierre).
  const [usado, setUsado] = useState(false)
  if (abierto && !usado) setUsado(true)
  return usado ? <PanelDeAyuda /> : null
}
