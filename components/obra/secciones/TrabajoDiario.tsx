"use client"

import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { useAuth } from "@/context/AuthContextSupabase"
import { claves, FRESCO_MS } from "@/lib/api/claves"
import { apiDisponible } from "@/lib/api/navegador"
import type { TrabajoDeObraApi } from "@/lib/api/tipos"
import { useLectura } from "@/lib/api/useLectura"
import { useColaDeObra } from "@/lib/api/useColaDeObra"
import { conLaCola, pendientesDeLaCola } from "@/lib/projects/colaDeTrabajo"
import { PROJECT_QUERY_GC_MS, PROJECT_QUERY_STALE_MS, projectQueryKeys } from "@/lib/project/projectQueryKeys"
import { getTrabajoDiarioData, type TrabajoDiarioData } from "@/app/project/[projectId]/trabajo-diario/actions"
import { TrabajoDiario, TrabajoDiarioCargando, TrabajoDiarioError } from "@/components/obra/TrabajoDiario"
import { armarTrabajoDiario, type DatosCrudosDeTrabajo } from "@/lib/projects/armarTrabajoDiario"
import { conLosTildesDeLaCola } from "@/lib/projects/subtareasDeLaCarga"
import { avisoDeCopia } from "@/components/obra/secciones/avisoDeCopia"

const EMPTY_TRABAJO_DIARIO: TrabajoDiarioData = {
  floors: [],
  tasks: [],
  rubroGroups: [],
  assignmentsByUnit: {},
  loadedUnitTaskKeys: [],
  unitTaskStatuses: {},
}

export function TrabajoDiarioSection({ projectId }: { projectId: string }) {
  return apiDisponible() ? (
    <TrabajoDiarioConApi projectId={projectId} />
  ) : (
    <TrabajoDiarioConServerActions projectId={projectId} />
  )
}

/** Camino nuevo: las filas del servidor de datos, con copia en el dispositivo. */
function TrabajoDiarioConApi({ projectId }: { projectId: string }) {
  const { user } = useAuth()
  const userId = user?.id ?? ""
  const trabajo = useLectura<TrabajoDeObraApi>({
    clave: claves.trabajoDeObra(userId, projectId),
    ruta: `/obras/${projectId}/trabajo`,
    userId,
    frescoMs: FRESCO_MS.trabajoDeObra,
  })
  const crudos = trabajo.data
  // Lo cargado que todavía no llegó al servidor se muestra igual, marcado «Sin enviar».
  const cola = useColaDeObra(userId, projectId)
  // Se arma con la misma función que el camino viejo; solo se rehace si cambian las filas.
  const data = useMemo(
    () =>
      crudos
        ? armarTrabajoDiario({
            floors: crudos.pisos,
            units: crudos.unidades,
            rubroGroups: crudos.grupos,
            assignmentsByUnit: crudos.asignaciones,
            entries: conLaCola(crudos.avances, cola),
            subtasks: crudos.subtareas && conLosTildesDeLaCola(crudos.subtareas, cola),
          } satisfies DatosCrudosDeTrabajo)
        : null,
    [crudos, cola],
  )
  const pendientes = useMemo(() => pendientesDeLaCola(cola), [cola])

  if (!data) {
    if (trabajo.isError) return <TrabajoDiarioError reintentar={() => void trabajo.refetch()} />
    return <TrabajoDiarioCargando />
  }
  return (
    <TrabajoDiario
      projectId={projectId}
      data={data}
      pendientes={pendientes}
      aviso={trabajo.isError ? avisoDeCopia(trabajo.error) : null}
    />
  )
}

/** Camino anterior (server actions de Next), mientras el ambiente no tenga servidor de datos. */
function TrabajoDiarioConServerActions({ projectId }: { projectId: string }) {
  const query = useQuery({
    queryKey: projectQueryKeys.trabajoDiario(projectId),
    queryFn: async () => {
      const data = await getTrabajoDiarioData(projectId)
      return data ?? EMPTY_TRABAJO_DIARIO
    },
    staleTime: PROJECT_QUERY_STALE_MS,
    gcTime: PROJECT_QUERY_GC_MS,
  })

  if (query.isPending) return <TrabajoDiarioCargando />
  if (query.isError || !query.data) {
    return <TrabajoDiarioError reintentar={() => void query.refetch()} />
  }
  return <TrabajoDiario projectId={projectId} data={query.data} />
}
