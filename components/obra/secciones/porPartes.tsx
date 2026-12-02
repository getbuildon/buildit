"use client"

import { AlertTriangle } from "lucide-react"
import { useEffect, useState, useSyncExternalStore, type ComponentType } from "react"

import { Button } from "@/library/atoms/button/Button"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"

/** Si la sección tarda en bajar más que esto, recién ahí se muestra un esqueleto. */
const DEMORA_MS = 300

function Esperando() {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const reloj = window.setTimeout(() => setVisible(true), DEMORA_MS)
    return () => window.clearTimeout(reloj)
  }, [])
  return (
    <div role="status" aria-busy className="flex flex-col gap-group py-compact sm:gap-block sm:py-block">
      <span className="sr-only">Cargando…</span>
      {visible ? (
        <>
          <Skeleton className="h-9 w-72 max-w-full" />
          <Skeleton className="h-28" />
          <Skeleton className="h-70" />
        </>
      ) : null}
    </div>
  )
}

export type SeccionPorPartes<P extends object> = ComponentType<P> & { precargar: () => Promise<void> }

/**
 * Una sección que se descarga aparte. A diferencia de next/dynamic, si ya bajó se dibuja en
 * el momento, sin pasar por el esqueleto: el equipo las precarga todas y no nota el corte.
 */
export function porPartes<P extends object>(cargar: () => Promise<ComponentType<P>>): SeccionPorPartes<P> {
  let lista: ComponentType<P> | null = null
  let enCurso: Promise<void> | null = null

  const precargar = () => {
    enCurso ??= cargar().then(
      (componente) => {
        lista = componente
        for (const aviso of avisos) aviso()
      },
      (error) => {
        enCurso = null
        throw error
      },
    )
    return enCurso
  }

  const avisos = new Set<() => void>()
  const escuchar = (aviso: () => void) => {
    avisos.add(aviso)
    return () => void avisos.delete(aviso)
  }

  function Seccion(props: P) {
    // En el servidor (y al hidratar) todavía no está: el primer dibujo coincide.
    const Componente = useSyncExternalStore(
      escuchar,
      () => lista,
      () => null,
    )
    const [fallo, setFallo] = useState(false)

    useEffect(() => {
      if (Componente) return
      let vigente = true
      precargar().catch(() => vigente && setFallo(true))
      return () => {
        vigente = false
      }
    }, [Componente])

    // eslint-disable-next-line react-hooks/static-components -- no se crea acá: es el que bajó, siempre el mismo
    if (Componente) return <Componente {...props} />
    if (!fallo) return <Esperando />
    return (
      <EmptyState
        icon={AlertTriangle}
        title="No pudimos abrir esta sección"
        description="Todavía no está guardada en este dispositivo. Probá de nuevo con señal."
        action={
          <Button variant="outline" onClick={() => window.location.reload()}>
            Reintentar
          </Button>
        }
        className="min-h-[40vh] justify-center"
      />
    )
  }

  return Object.assign(Seccion, { precargar })
}
