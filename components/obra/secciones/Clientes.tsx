"use client"

import { useAuth } from "@/context/AuthContextSupabase"
import { claves, FRESCO_MS } from "@/lib/api/claves"
import { Clientes, ClientesCargando, ClientesError } from "@/components/obra/Clientes"
import { useLecturaConCopia } from "@/lib/api/useLecturaConCopia"
import { leerClientes } from "@/lib/api/clientes"
import { avisoDeCopia } from "@/components/obra/secciones/avisoDeCopia"

/** Clientes: la misma lectura de siempre, con copia en el dispositivo (se ve sin señal). */
export function ClientesSection({ projectId }: { projectId: string }) {
  const { user } = useAuth()
  const query = useLecturaConCopia({
    clave: claves.clientesDeObra(user?.id ?? "", projectId),
    leer: () => leerClientes(projectId),
    userId: user?.id ?? "",
    frescoMs: FRESCO_MS.clientesDeObra,
  })

  if (!query.data) {
    if (query.isError) return <ClientesError reintentar={() => void query.refetch()} />
    return <ClientesCargando />
  }
  return (
    <Clientes
      projectId={projectId}
      data={query.data}
      aviso={query.isError ? avisoDeCopia(query.error) : null}
    />
  )
}
