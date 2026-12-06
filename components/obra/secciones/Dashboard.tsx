"use client"

import { useQuery } from "@tanstack/react-query"
import { useAuth } from "@/context/AuthContextSupabase"
import { claves, FRESCO_MS } from "@/lib/api/claves"
import { apiDisponible } from "@/lib/api/navegador"
import type { ResumenDeObraApi } from "@/lib/api/tipos"
import { useLectura } from "@/lib/api/useLectura"
import type { DashboardCurve, DashboardFloor, DashboardStats } from "@/app/project/[projectId]/configuracion/actions"
import { useProjectMeta } from "@/components/project-shell/ProjectMetaProvider"
import { PROJECT_QUERY_GC_MS, PROJECT_QUERY_STALE_MS, projectQueryKeys } from "@/lib/project/projectQueryKeys"
import { ResumenDeObra, ResumenDeObraCargando, ResumenDeObraError } from "@/components/obra/ResumenDeObra"
import { getDashboardData } from "@/app/project/[projectId]/configuracion/actions"
import { avisoDeCopia } from "@/components/obra/secciones/avisoDeCopia"

export function DashboardSection({ projectId }: { projectId: string }) {
  return apiDisponible() ? (
    <DashboardConApi projectId={projectId} />
  ) : (
    <DashboardConServerActions projectId={projectId} />
  )
}

function dashboardDesdeApi(resumen: ResumenDeObraApi): {
  floors: DashboardFloor[]
  stats: DashboardStats
  curve: DashboardCurve | null
} {
  return {
    floors: resumen.pisos.map((piso) => ({
      id: piso.id,
      name: piso.nombre,
      identifier: piso.identificador,
      progress: piso.avance,
      units: piso.unidades.map((u) => ({
        id: u.id,
        code: u.codigo,
        name: u.nombre,
        unit_type: u.tipo,
        room_count: u.ambientes,
        progress: u.avance,
        hasBlockedTasks: u.bloqueada,
      })),
    })),
    stats: {
      totalFloors: resumen.numeros.pisos,
      totalUnits: resumen.numeros.unidades,
      generalProgress: resumen.numeros.avance,
      completedUnits: resumen.numeros.terminadas,
      certifiedTasks: resumen.numeros.certificadas,
      certifiedTasksThisWeek: resumen.numeros.certificadasEstaSemana,
      blockedTasks: resumen.numeros.bloqueadas,
    },
    curve: resumen.curva ?? null,
  }
}

/**
 * Camino nuevo: el servidor de datos, con copia en el dispositivo. Abre al instante con
 * lo último guardado y, sin señal, lo sigue mostrando con un aviso.
 */
function DashboardConApi({ projectId }: { projectId: string }) {
  const project = useProjectMeta()
  const { user } = useAuth()
  const userId = user?.id ?? ""
  const resumen = useLectura<ResumenDeObraApi>({
    clave: claves.resumenDeObra(userId, projectId),
    ruta: `/obras/${projectId}/resumen`,
    userId,
    frescoMs: FRESCO_MS.resumenDeObra,
  })

  if (!resumen.data) {
    if (resumen.isError) return <ResumenDeObraError reintentar={() => void resumen.refetch()} />
    return <ResumenDeObraCargando />
  }
  const aviso = resumen.isError ? avisoDeCopia(resumen.error) : null
  return (
    <ResumenDeObra
      project={{ id: project.id, name: project.name }}
      dashboard={dashboardDesdeApi(resumen.data)}
      aviso={aviso}
    />
  )
}

/** Camino anterior (server actions de Next), mientras el ambiente no tenga servidor de datos. */
function DashboardConServerActions({ projectId }: { projectId: string }) {
  const project = useProjectMeta()
  const query = useQuery({
    queryKey: projectQueryKeys.dashboard(projectId),
    queryFn: async () => {
      const dashboard = await getDashboardData(projectId)
      if (!dashboard) throw new Error("empty")
      return dashboard
    },
    staleTime: PROJECT_QUERY_STALE_MS,
    gcTime: PROJECT_QUERY_GC_MS,
  })

  if (query.isPending) return <ResumenDeObraCargando />
  if (query.isError || !query.data) {
    return <ResumenDeObraError reintentar={() => void query.refetch()} />
  }
  return (
    <ResumenDeObra
      project={{ id: project.id, name: project.name }}
      dashboard={query.data}
    />
  )
}
