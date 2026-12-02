"use client"

import { porPartes } from "@/components/obra/secciones/porPartes"

/**
 * Las secciones de la obra, cada una en su propio archivo: el cliente baja solo «Mi Unidad»
 * y el equipo baja primero la que abrió y después, con la app quieta, las demás (así abren
 * al instante y sin señal).
 */
type DeLaObra = { projectId: string }

export const SECCIONES = {
  dashboard: porPartes<DeLaObra>(() => import("@/components/obra/secciones/Dashboard").then((m) => m.DashboardSection)),
  "trabajo-diario": porPartes<DeLaObra>(() => import("@/components/obra/secciones/TrabajoDiario").then((m) => m.TrabajoDiarioSection)),
  certificaciones: porPartes<DeLaObra>(() => import("@/components/obra/secciones/Certificaciones").then((m) => m.CertificacionesSection)),
  equipo: porPartes<DeLaObra>(() => import("@/components/obra/secciones/Equipo").then((m) => m.EquipoSection)),
  clientes: porPartes<DeLaObra>(() => import("@/components/obra/secciones/Clientes").then((m) => m.ClientesSection)),
  configuracion: porPartes<DeLaObra>(() => import("@/components/obra/secciones/Configuracion").then((m) => m.ConfiguracionSection)),
  "portal-clientes": porPartes<DeLaObra>(() => import("@/components/obra/secciones/PortalClientes").then((m) => m.PortalClientesSection)),
  "mi-unidad": porPartes<DeLaObra>(() => import("@/components/obra/secciones/MiUnidad").then((m) => m.MiUnidadSection)),
  perfil: porPartes<DeLaObra>(() => import("@/components/perfil/MiPerfil").then((m) => m.MiPerfil)),
  unit: porPartes<DeLaObra & { unitId: string }>(() => import("@/components/obra/secciones/Unidad").then((m) => m.UnitSection)),
}

export type IdDeSeccion = keyof typeof SECCIONES

/** Espera a que el service worker tome la página (así guarda lo que baje) o a que no haya. */
async function serviceWorkerListo() {
  if (!("serviceWorker" in navigator)) return
  await Promise.race([
    navigator.serviceWorker.controller
      ? Promise.resolve()
      : new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true })),
    new Promise((resolve) => setTimeout(resolve, 5_000)),
  ])
}

/** Baja las secciones del equipo con la app quieta, de a una. Devuelve cómo cancelar. */
export function precargarSeccionesDelEquipo(): () => void {
  let cancelado = false
  const correr = async () => {
    await serviceWorkerListo()
    for (const [id, seccion] of Object.entries(SECCIONES)) {
      if (cancelado) return
      if (id === "mi-unidad") continue
      await seccion.precargar().catch(() => {})
    }
  }
  const reloj = window.setTimeout(() => void correr(), 1_500)
  return () => {
    cancelado = true
    window.clearTimeout(reloj)
  }
}
