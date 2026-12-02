"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"

import { precargarSeccionesDelEquipo, SECCIONES, type IdDeSeccion } from "@/components/obra/secciones"
import { usePrecargaParaLaObra } from "@/components/obra/secciones/usePrecargaParaLaObra"
import { useProjectAccess } from "@/components/project-shell/ProjectAccessProvider"
import { esLaMismaObra } from "@/lib/project/navegacionEnObra"
import { parseProjectPath } from "@/lib/project/routes"
import { parseTenantSection, tenantRouteRedirectHref, type TenantRoute } from "@/lib/project/tenantSection"

type ProjectTenantAppProps = {
  projectId: string
  section?: string[]
}

function idDeSeccion(route: TenantRoute): IdDeSeccion | null {
  switch (route.type) {
    case "dashboard":
    case "mi-unidad":
    case "perfil":
    case "unit":
      return route.type
    case "section":
      return route.segment in SECCIONES ? (route.segment as IdDeSeccion) : null
    default:
      return null
  }
}

// La sección que se está abriendo se empieza a bajar ya, sin esperar a la sesión ni a los permisos.
if (typeof window !== "undefined") {
  const partes = parseProjectPath(window.location.pathname)?.rest.split("/").filter(Boolean) ?? []
  const id = parseProjectPath(window.location.pathname) ? idDeSeccion(parseTenantSection(partes.length > 0 ? partes : undefined)) : null
  if (id) void SECCIONES[id].precargar().catch(() => {})
}

export function ProjectTenantApp({ projectId, section }: ProjectTenantAppProps) {
  const access = useProjectAccess()
  const router = useRouter()
  const route = parseTenantSection(section)
  const redirectTo = tenantRouteRedirectHref(access, projectId, route)
  const esDelEquipo = access.loginAudience !== "cliente"

  useEffect(() => {
    if (!redirectTo) return
    // Dentro de la misma obra se reemplaza la dirección sin ir al servidor.
    if (esLaMismaObra(window.location.pathname, redirectTo)) window.history.replaceState(null, "", redirectTo)
    else router.replace(redirectTo)
  }, [redirectTo, router])

  useEffect(() => (esDelEquipo ? precargarSeccionesDelEquipo() : undefined), [esDelEquipo])
  usePrecargaParaLaObra(projectId, esDelEquipo)

  // Se está yendo a otra sección: nada en el medio (sin «Redirigiendo…»).
  if (redirectTo) return null

  const id = idDeSeccion(route)
  if (!id) return <p className="py-chapter text-center text-body text-ink-muted">No encontramos esta sección.</p>
  if (route.type === "unit") return <SECCIONES.unit projectId={projectId} unitId={route.unitId} />
  const Seccion = SECCIONES[id as Exclude<IdDeSeccion, "unit">]
  return <Seccion key={id} projectId={projectId} />
}
