"use client"

import { useAuth } from "@/context/AuthContextSupabase"
import { claves, FRESCO_MS } from "@/lib/api/claves"
import { useLecturaConCopia } from "@/lib/api/useLecturaConCopia"
import { leerConfiguracion } from "@/lib/api/configuracion"
import { ConfiguracionView } from "@/app/project/[projectId]/configuracion/ConfiguracionView"
import { ConfiguracionSectionsSkeleton } from "@/app/project/[projectId]/configuracion/ConfiguracionSectionsSkeleton"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"

/** Configuración: la misma lectura de siempre, con copia en el dispositivo (se ve sin señal). */
export function ConfiguracionSection({ projectId }: { projectId: string }) {
  const { user } = useAuth()
  const query = useLecturaConCopia({
    clave: claves.configuracionDeObra(user?.id ?? "", projectId),
    leer: async () => {
      const data = await leerConfiguracion(projectId)
      if (!data) throw new Error("No pudimos cargar la configuración.")
      return data
    },
    userId: user?.id ?? "",
    frescoMs: FRESCO_MS.configuracionDeObra,
  })

  if (!query.data) {
    if (query.isError) return <p className="py-chapter text-center text-body text-ink-muted">No pudimos cargar la configuración.</p>
    return (
      <div role="status" aria-busy className="flex flex-col gap-group py-compact sm:gap-block sm:py-block">
        <span className="sr-only">Cargando la configuración…</span>
        <Skeleton className="h-9 w-72 max-w-full" />
        <ConfiguracionSectionsSkeleton />
      </div>
    )
  }
  return (
    <ConfiguracionView
      project={query.data.project}
      planSurfaceMaxM2={query.data.planSurfaceMaxM2}
      initialFloors={query.data.floors}
      initialUnits={query.data.units}
      initialGroups={query.data.groups}
      initialAssignmentsByUnit={query.data.assignments.byUnit}
    />
  )
}
