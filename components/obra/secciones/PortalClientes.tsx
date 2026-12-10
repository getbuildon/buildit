"use client"

import { useAuth } from "@/context/AuthContextSupabase"
import { claves, FRESCO_MS } from "@/lib/api/claves"
import { useLecturaConCopia } from "@/lib/api/useLecturaConCopia"
import { leerPortal } from "@/lib/api/portal"
import { PortalClientes, PortalClientesCargando, PortalClientesError } from "@/components/obra/PortalClientes"
import { avisoDeCopia } from "@/components/obra/secciones/avisoDeCopia"

/** Portal Clientes (lo edita el equipo): la lectura de siempre, con copia en el dispositivo. */
export function PortalClientesSection({ projectId }: { projectId: string }) {
  const { user } = useAuth()
  const query = useLecturaConCopia({
    clave: claves.portalDeObra(user?.id ?? "", projectId),
    leer: () => leerPortal(projectId),
    userId: user?.id ?? "",
    frescoMs: FRESCO_MS.portalDeObra,
  })

  if (!query.data) {
    if (query.isError) return <PortalClientesError reintentar={() => void query.refetch()} />
    return <PortalClientesCargando />
  }
  return (
    <PortalClientes
      projectId={projectId}
      initialData={query.data.data}
      previewContext={query.data.previewContext}
      portalVersion={query.data.portalVersion}
      alVerLoUltimo={() => void query.refetch()}
      aviso={query.isError ? avisoDeCopia(query.error) : null}
    />
  )
}
