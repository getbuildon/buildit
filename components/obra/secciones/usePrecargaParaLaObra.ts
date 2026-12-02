"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"

import { useProjectAccess } from "@/components/project-shell/ProjectAccessProvider"
import { useAuth } from "@/context/AuthContextSupabase"
import { claves, FRESCO_MS } from "@/lib/api/claves"
import { apiDisponible } from "@/lib/api/navegador"
import { precargarLectura } from "@/lib/api/useLectura"

/**
 * Al abrir una obra con señal, deja guardado lo que se usa en obra (resumen, trabajo diario
 * y certificaciones), aunque la persona no haya entrado a esas secciones: así están si
 * después se queda sin señal. De a una y con la app quieta; si ya están frescas, no pide nada.
 */
export function usePrecargaParaLaObra(projectId: string, habilitada: boolean) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { permissions } = useProjectAccess()
  const userId = user?.id ?? ""
  const veResumen = permissions.viewDashboard === true
  const cargaAvance = permissions.loadProgress === true

  useEffect(() => {
    if (!habilitada || !userId || !apiDisponible()) return
    let cancelado = false
    const correr = async () => {
      const base = `/obras/${encodeURIComponent(projectId)}`
      const lecturas = [
        veResumen && { clave: claves.resumenDeObra(userId, projectId), ruta: `${base}/resumen`, frescoMs: FRESCO_MS.resumenDeObra },
        cargaAvance && { clave: claves.trabajoDeObra(userId, projectId), ruta: `${base}/trabajo`, frescoMs: FRESCO_MS.trabajoDeObra },
        veResumen && {
          clave: claves.certificacionesDeObra(userId, projectId),
          ruta: `${base}/certificaciones`,
          frescoMs: FRESCO_MS.certificacionesDeObra,
        },
      ]
      for (const lectura of lecturas) {
        if (cancelado || navigator.onLine === false) return
        if (lectura) await precargarLectura(queryClient, { ...lectura, userId })
      }
    }
    const reloj = window.setTimeout(() => void correr(), 4_000)
    return () => {
      cancelado = true
      window.clearTimeout(reloj)
    }
  }, [queryClient, projectId, habilitada, userId, veResumen, cargaAvance])
}
