"use client"

import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { useAuth } from "@/context/AuthContextSupabase"
import { claves, FRESCO_MS } from "@/lib/api/claves"
import { apiDisponible } from "@/lib/api/navegador"
import type { CertificacionesDeObraApi } from "@/lib/api/tipos"
import { useLectura } from "@/lib/api/useLectura"
import { useColaDeObra } from "@/lib/api/useColaDeObra"
import { certificacionesDeLaCola, conLaCola, pendientesDeLaCola } from "@/lib/projects/colaDeTrabajo"
import { PROJECT_QUERY_GC_MS, PROJECT_QUERY_STALE_MS, projectQueryKeys } from "@/lib/project/projectQueryKeys"
import { Certificaciones, CertificacionesCargando, CertificacionesError } from "@/components/obra/Certificaciones"
import { armarCertificaciones } from "@/lib/projects/armarCertificaciones"
import { getCertificacionesData } from "@/app/project/[projectId]/certificaciones/actions"
import { avisoDeCopia } from "@/components/obra/secciones/avisoDeCopia"

export function CertificacionesSection({ projectId }: { projectId: string }) {
  return apiDisponible() ? (
    <CertificacionesConApi projectId={projectId} />
  ) : (
    <CertificacionesConServerActions projectId={projectId} />
  )
}

/** Camino nuevo: filas del servidor de datos con copia; lo de la cola se ve al instante. */
function CertificacionesConApi({ projectId }: { projectId: string }) {
  const { user } = useAuth()
  const userId = user?.id ?? ""
  const lectura = useLectura<CertificacionesDeObraApi>({
    clave: claves.certificacionesDeObra(userId, projectId),
    ruta: `/obras/${projectId}/certificaciones`,
    userId,
    frescoMs: FRESCO_MS.certificacionesDeObra,
  })
  const cola = useColaDeObra(userId, projectId)
  const crudos = lectura.data
  const data = useMemo(
    () =>
      crudos
        ? armarCertificaciones(
            {
              floors: crudos.pisos,
              units: crudos.unidades,
              rubroGroups: crudos.grupos,
              assignmentsByUnit: crudos.asignaciones,
              entries: conLaCola(crudos.avances, cola),
              validations: [...certificacionesDeLaCola(cola), ...crudos.validaciones],
              nombres: crudos.nombres,
            },
            crudos.puedeCertificar,
            new Date(),
          )
        : null,
    [crudos, cola],
  )
  const pendientes = useMemo(() => pendientesDeLaCola(cola), [cola])

  if (!data) {
    if (lectura.isError) return <CertificacionesError reintentar={() => void lectura.refetch()} />
    return <CertificacionesCargando />
  }
  return (
    <Certificaciones
      projectId={projectId}
      data={data}
      pendientes={pendientes}
      aviso={lectura.isError ? avisoDeCopia(lectura.error) : null}
    />
  )
}

/** Camino anterior (server actions de Next), mientras el ambiente no tenga servidor de datos. */
function CertificacionesConServerActions({ projectId }: { projectId: string }) {
  const query = useQuery({
    queryKey: projectQueryKeys.certificaciones(projectId),
    queryFn: async () => {
      const data = await getCertificacionesData(projectId)
      if (!data) throw new Error("empty")
      return data
    },
    staleTime: PROJECT_QUERY_STALE_MS,
    gcTime: PROJECT_QUERY_GC_MS,
  })

  if (query.isPending) return <CertificacionesCargando />
  if (query.isError || !query.data) {
    return <CertificacionesError reintentar={() => void query.refetch()} />
  }
  return <Certificaciones projectId={projectId} data={query.data} />
}
