"use client"

import { useHayBorrador } from "@/lib/borradores"
import { useCallback, useState } from "react"

import { useAuth } from "@/context/AuthContextSupabase"
import { claves, FRESCO_MS } from "@/lib/api/claves"
import { useLecturaConCopia } from "@/lib/api/useLecturaConCopia"
import { leerConfiguracion } from "@/lib/api/configuracion"
import { ConfiguracionView } from "@/app/project/[projectId]/configuracion/ConfiguracionView"
import { ConfiguracionCargando } from "@/components/obra/EsqueletosDeLaObra"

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
  // Otra persona guardó mientras se editaba: se trae lo último y la pantalla arranca de nuevo.
  const [vuelta, setVuelta] = useState(0)
  const { refetch } = query
  const verLoUltimo = useCallback(() => {
    void refetch().then(() => setVuelta((v) => v + 1))
  }, [refetch])
  // Si otra persona guardó (aviso del canal en vivo) y acá no hay nada sin guardar, la
  // pantalla pasa a lo nuevo. Con cambios sin guardar se queda: al guardar se combinan.
  const hayBorrador = useHayBorrador(user?.id ?? "", "configuracion", projectId)
  const [versionMostrada, setVersionMostrada] = useState(query.data?.configVersion)
  if (!hayBorrador && query.data && query.data.configVersion !== versionMostrada) {
    setVersionMostrada(query.data.configVersion)
  }

  if (!query.data) {
    if (query.isError) return <p className="py-chapter text-center text-body text-ink-muted">No pudimos cargar la configuración.</p>
    return <ConfiguracionCargando />
  }
  return (
    <ConfiguracionView
      key={`${vuelta}:${versionMostrada ?? ""}`}
      configVersion={query.data.configVersion}
      alVerLoUltimo={verLoUltimo}
      project={query.data.project}
      planSurfaceMaxM2={query.data.planSurfaceMaxM2}
      initialFloors={query.data.floors}
      initialUnits={query.data.units}
      initialGroups={query.data.groups}
      initialAssignmentsByUnit={query.data.assignments.byUnit}
      conAvance={query.data.conAvance}
    />
  )
}
