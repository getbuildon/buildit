"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef } from "react"

import { claves, FRESCO_MS } from "@/lib/api/claves"
import { apiDisponible } from "@/lib/api/navegador"
import { precargarLectura } from "@/lib/api/useLectura"
import { getLoginAudienceFromDocument } from "@/lib/auth/loginAudience"
import { parseProjectPath } from "@/lib/project/routes"
import { parseTenantSection } from "@/lib/project/tenantSection"

/** La lectura que va a hacer la sección que se está abriendo (la misma clave y ruta que usa ella). */
function lecturaDeLaSeccion(pathname: string, userId: string) {
  const ruta = parseProjectPath(pathname)
  if (!ruta) return null
  const partes = ruta.rest.split("/").filter(Boolean).map(decodeURIComponent)
  const seccion = parseTenantSection(partes.length > 0 ? partes : undefined)
  const obra = ruta.projectId
  const base = `/obras/${obra}`
  if (seccion.type === "dashboard") {
    return { clave: claves.resumenDeObra(userId, obra), ruta: `${base}/resumen`, frescoMs: FRESCO_MS.resumenDeObra }
  }
  if (seccion.type === "unit") {
    return {
      clave: claves.detalleDeUnidad(userId, obra, seccion.unitId),
      ruta: `${base}/unidades/${seccion.unitId}`,
      frescoMs: FRESCO_MS.detalleDeUnidad,
    }
  }
  if (seccion.type === "section" && seccion.segment === "trabajo-diario") {
    return { clave: claves.trabajoDeObra(userId, obra), ruta: `${base}/trabajo`, frescoMs: FRESCO_MS.trabajoDeObra }
  }
  if (seccion.type === "section" && seccion.segment === "certificaciones") {
    return {
      clave: claves.certificacionesDeObra(userId, obra),
      ruta: `${base}/certificaciones`,
      frescoMs: FRESCO_MS.certificacionesDeObra,
    }
  }
  return null
}

/**
 * Al abrir una obra, pide los datos de la sección junto con el arranque, sin esperar a que
 * el marco se arme. Antes la sección se montaba recién con el arranque y ahí pedía lo suyo:
 * dos pedidos en fila. El servidor de datos revisa el acceso a la obra en cada pedido, así
 * que no hace falta esperar los permisos del arranque. Cuando la sección se monta, encuentra
 * el pedido ya en camino (misma clave) y no lo repite.
 *
 * Solo la primera sección de la visita: al moverse dentro de la obra el marco ya está armado.
 * Los clientes no: su entrada es Mi unidad.
 */
export function useDatosDeLaSeccionYa(userId: string) {
  const queryClient = useQueryClient()
  const hecho = useRef(false)

  useEffect(() => {
    if (hecho.current || !userId || !apiDisponible()) return
    hecho.current = true
    if (getLoginAudienceFromDocument() === "cliente") return
    // Con el arranque ya en memoria el marco se arma al instante: la sección pide sola.
    if (queryClient.getQueryData(claves.arranque(userId)) !== undefined) return
    const lectura = lecturaDeLaSeccion(window.location.pathname, userId)
    if (lectura) void precargarLectura(queryClient, { ...lectura, userId })
  }, [queryClient, userId])
}
