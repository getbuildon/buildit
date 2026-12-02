"use client"

import dynamic from "next/dynamic"
import { usePathname } from "next/navigation"

/**
 * Lo que hace que la app de la obra ande sin señal: el service worker y la cola de cambios.
 * El backoffice es otra aplicación (se entra con una carga completa de la página) y no lo
 * usa: ahí no se monta ni se descarga.
 */
const RegistrarServiceWorker = dynamic(
  () => import("@/components/providers/RegistrarServiceWorker").then((m) => m.RegistrarServiceWorker),
  { ssr: false },
)
const VaciarColaDeEscrituras = dynamic(
  () => import("@/components/providers/VaciarColaDeEscrituras").then((m) => m.VaciarColaDeEscrituras),
  { ssr: false },
)

export function SoloEnLaApp() {
  const pathname = usePathname()
  if (pathname === "/backoffice" || pathname.startsWith("/backoffice/")) return null
  return (
    <>
      <RegistrarServiceWorker />
      <VaciarColaDeEscrituras />
    </>
  )
}
