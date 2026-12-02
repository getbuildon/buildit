"use client"

import { useQuery } from "@tanstack/react-query"

import { MiUnidad, MiUnidadCargando, MiUnidadError } from "@/components/obra/MiUnidad"
import { useAuth } from "@/context/AuthContextSupabase"
import { leerMiUnidad } from "@/lib/api/miUnidad"
import { claves, FRESCO_MS } from "@/lib/api/claves"

/** El portal del cliente: con señal, sin copia en el dispositivo. */
export function MiUnidadSection({ projectId }: { projectId: string }) {
  const { user } = useAuth()
  const userId = user?.id ?? ""
  const query = useQuery({
    queryKey: claves.miUnidad(userId, projectId),
    queryFn: () => leerMiUnidad(projectId),
    enabled: Boolean(userId),
    staleTime: FRESCO_MS.miUnidad,
    retry: 1,
  })

  if (query.isPending) return <MiUnidadCargando />
  if (query.isError || !query.data) {
    return <MiUnidadError reintentar={() => void query.refetch()} />
  }
  const { greetingName, ...pageData } = query.data
  return <MiUnidad projectId={projectId} data={pageData} greetingName={greetingName} />
}
