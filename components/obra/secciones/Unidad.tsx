"use client"

import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { useAuth } from "@/context/AuthContextSupabase"
import { claves, FRESCO_MS } from "@/lib/api/claves"
import { apiDisponible } from "@/lib/api/navegador"
import { useLectura } from "@/lib/api/useLectura"
import { useColaDeObra } from "@/lib/api/useColaDeObra"
import { certificacionesDeLaCola, conLaCola, pendientesDeLaCola } from "@/lib/projects/colaDeTrabajo"
import { PROJECT_QUERY_GC_MS, PROJECT_QUERY_STALE_MS, projectQueryKeys } from "@/lib/project/projectQueryKeys"
import { DetalleDeUnidad, DetalleDeUnidadCargando, DetalleDeUnidadError } from "@/components/obra/DetalleDeUnidad"
import { armarDetalleDeUnidad, type CrudosDelDetalleDeUnidad } from "@/lib/projects/armarDetalleDeUnidad"
import { getUnitDetailData } from "@/app/project/[projectId]/unidades/actions"
import { avisoDeCopia } from "@/components/obra/secciones/avisoDeCopia"

export function UnitSection({ projectId, unitId }: { projectId: string; unitId: string }) {
  return apiDisponible() ? (
    <UnitConApi projectId={projectId} unitId={unitId} />
  ) : (
    <UnitConServerActions projectId={projectId} unitId={unitId} />
  )
}

/** Camino nuevo: filas del servidor de datos con copia; lo de la cola se ve al instante. */
function UnitConApi({ projectId, unitId }: { projectId: string; unitId: string }) {
  const { user } = useAuth()
  const userId = user?.id ?? ""
  const lectura = useLectura<CrudosDelDetalleDeUnidad>({
    clave: claves.detalleDeUnidad(userId, projectId, unitId),
    ruta: `/obras/${projectId}/unidades/${unitId}`,
    userId,
    frescoMs: FRESCO_MS.detalleDeUnidad,
  })
  const cola = useColaDeObra(userId, projectId)
  const crudos = lectura.data
  const data = useMemo(
    () =>
      crudos
        ? armarDetalleDeUnidad({
            ...crudos,
            avances: conLaCola(crudos.avances, cola),
            validaciones: [...certificacionesDeLaCola(cola), ...crudos.validaciones],
          })
        : null,
    [crudos, cola],
  )
  const pendientes = useMemo(() => pendientesDeLaCola(cola), [cola])

  if (!data) {
    if (lectura.isError) return <DetalleDeUnidadError reintentar={() => void lectura.refetch()} />
    return <DetalleDeUnidadCargando />
  }
  return (
    <DetalleDeUnidad
      projectId={projectId}
      data={data}
      pendientes={pendientes}
      aviso={lectura.isError ? avisoDeCopia(lectura.error) : null}
    />
  )
}

/** Camino anterior (server actions de Next), mientras el ambiente no tenga servidor de datos. */
function UnitConServerActions({ projectId, unitId }: { projectId: string; unitId: string }) {
  const query = useQuery({
    queryKey: projectQueryKeys.unit(projectId, unitId),
    queryFn: async () => {
      const data = await getUnitDetailData(projectId, unitId)
      if (!data) throw new Error("empty")
      return data
    },
    staleTime: PROJECT_QUERY_STALE_MS,
    gcTime: PROJECT_QUERY_GC_MS,
  })

  if (query.isPending) return <DetalleDeUnidadCargando />
  if (query.isError || !query.data) return <DetalleDeUnidadError reintentar={() => void query.refetch()} />
  return <DetalleDeUnidad projectId={projectId} data={query.data} />
}
