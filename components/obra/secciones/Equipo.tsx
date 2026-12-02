"use client"

import { useAuth } from "@/context/AuthContextSupabase"
import { claves, FRESCO_MS } from "@/lib/api/claves"
import { useLecturaConCopia } from "@/lib/api/useLecturaConCopia"
import { Equipo, EquipoCargando, EquipoError } from "@/components/obra/Equipo"
import { leerEquipo } from "@/lib/api/equipo"
import { avisoDeCopia } from "@/components/obra/secciones/avisoDeCopia"

/** Equipo: la misma lectura de siempre, con copia en el dispositivo (se ve sin señal). */
export function EquipoSection({ projectId }: { projectId: string }) {
  const { user } = useAuth()
  const query = useLecturaConCopia({
    clave: claves.equipoDeObra(user?.id ?? "", projectId),
    leer: () => leerEquipo(projectId),
    userId: user?.id ?? "",
    frescoMs: FRESCO_MS.equipoDeObra,
  })

  if (!query.data) {
    if (query.isError) return <EquipoError reintentar={() => void query.refetch()} />
    return <EquipoCargando />
  }
  return (
    <Equipo projectId={projectId} data={query.data} aviso={query.isError ? avisoDeCopia(query.error) : null} />
  )
}
