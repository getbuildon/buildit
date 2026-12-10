"use client"

import dynamic from "next/dynamic"
import { usePathname } from "next/navigation"
import { useEffect } from "react"

import { irEnElBackoffice, useBackofficeNavigation } from "@/components/backoffice-shell/BackofficeNavigationContext"
import { backofficeHref, parseBackofficePath, parseBackofficeSection, type BackofficeNavSegment } from "@/lib/backoffice/navigation"
import { EsqueletoDeSeccion } from "./skeletons/EsqueletoDeSeccion"

// Cada sección se descarga recién al entrar (los gráficos del Resumen son lo más pesado).
const loading = () => <EsqueletoDeSeccion />
const Resumen = dynamic(() => import("@/app/backoffice/dashboard/Resumen").then((m) => m.Resumen), { loading })
const Cobranzas = dynamic(() => import("@/app/backoffice/clientes/Cobranzas").then((m) => m.Cobranzas), { loading })
const Obras = dynamic(() => import("@/app/backoffice/proyectos/Obras").then((m) => m.Obras), { loading })
const Empresas = dynamic(() => import("@/app/backoffice/empresas/Empresas").then((m) => m.Empresas), { loading })
const Usuarios = dynamic(() => import("@/app/backoffice/usuarios/Usuarios").then((m) => m.Usuarios), { loading })
const FichaDeObra = dynamic(() => import("@/app/backoffice/proyectos/FichaDeObra").then((m) => m.FichaDeObra), { loading })
const FichaDeEmpresa = dynamic(() => import("@/app/backoffice/empresas/FichaDeEmpresa").then((m) => m.FichaDeEmpresa), { loading })
const FichaDeUsuario = dynamic(() => import("@/app/backoffice/usuarios/FichaDeUsuario").then((m) => m.FichaDeUsuario), { loading })

export function BackofficeApp({ section: deLaRuta }: { section?: string[] }) {
  // La sección sale de la dirección actual (no de los parámetros de la ruta): al moverse con
  // history.pushState no se vuelve a pedir la página al servidor, pero la dirección sí cambia.
  const pathname = usePathname()
  const section = pathname.startsWith("/backoffice")
    ? pathname.slice("/backoffice".length).split("/").filter(Boolean)
    : deLaRuta
  const { pendingHref } = useBackofficeNavigation()
  // Yendo a otra sección, se muestra ya. `pendingHref` siempre es una lista, no una ficha.
  const pendiente = pendingHref ? parseBackofficePath(pendingHref) : null
  const haciaOtra = pendiente !== null && pendiente !== "unknown"
  const ruta = haciaOtra ? pendiente : parseBackofficeSection(section)
  const id = haciaOtra ? undefined : section?.[1]

  useEffect(() => {
    if (ruta === "index") irEnElBackoffice(backofficeHref("dashboard"), { reemplazar: true })
  }, [ruta])

  if (ruta === "index") return <EsqueletoDeSeccion />
  if (ruta === "unknown") return <p className="py-chapter text-center text-body text-ink-muted">No encontramos esta sección.</p>
  return <Seccion segmento={ruta} id={id} />
}

function Seccion({ segmento, id }: { segmento: BackofficeNavSegment; id?: string }) {
  switch (segmento) {
    case "dashboard":
      return <Resumen />
    case "clientes":
      return <Cobranzas />
    case "proyectos":
      return id ? <FichaDeObra key={id} id={id} /> : <Obras />
    case "empresas":
      return id ? <FichaDeEmpresa key={id} id={id} /> : <Empresas />
    case "usuarios":
      return id ? <FichaDeUsuario key={id} id={id} /> : <Usuarios />
  }
}
