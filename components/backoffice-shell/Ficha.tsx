"use client"

import { EnlaceDelBackoffice } from "@/components/backoffice-shell/LinkAFicha"
import { ChevronLeft, SearchX } from "lucide-react"
import type { ReactNode } from "react"

import { EsqueletoDeSeccion, type FormaDeSeccion } from "@/app/backoffice/skeletons/EsqueletoDeSeccion"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Notice } from "@/library/molecules/notice/Notice"
import { PageHeader, type PageHeaderProps } from "@/library/organisms/page-header/PageHeader"
import { backofficeHref } from "@/lib/backoffice/navigation"

const LISTAS = { usuarios: "Usuarios", empresas: "Empresas", proyectos: "Obras y suscripciones", ayuda: "Centro de ayuda" } as const
type Tipo = keyof typeof LISTAS

/** La forma del esqueleto de cada ficha mientras carga. */
const ESQUELETOS: Record<Tipo, FormaDeSeccion | undefined> = {
  usuarios: "ficha-usuario",
  empresas: "ficha-empresa",
  proyectos: "ficha-obra",
  ayuda: undefined,
}

/** El encabezado de una ficha, con «volver» a su lista. */
export function EncabezadoDeFicha({ tipo, ...props }: Omit<PageHeaderProps, "back"> & { tipo: Tipo }) {
  return (
    <PageHeader
      {...props}
      back={
        <EnlaceDelBackoffice href={backofficeHref(tipo)}>
          <Icon icon={ChevronLeft} /> {LISTAS[tipo]}
        </EnlaceDelBackoffice>
      }
    />
  )
}

/** Cargando, con error o inexistente; si hay datos, la ficha. */
export function EstadoDeFicha<T>({
  tipo,
  query,
  children,
}: {
  tipo: Tipo
  query: { data: T | null | undefined; isPending: boolean; isError: boolean; refetch: () => unknown }
  children: (datos: T) => ReactNode
}) {
  if (query.data) return children(query.data)
  if (query.isPending) return <EsqueletoDeSeccion forma={ESQUELETOS[tipo]} />
  if (query.isError) {
    return (
      <Notice
        tone="danger"
        action={
          <Button variant="outline" size="compact" onClick={() => void query.refetch()}>
            Reintentar
          </Button>
        }
      >
        No pudimos cargar la ficha.
      </Notice>
    )
  }
  return (
    <EmptyState
      icon={SearchX}
      title="No encontramos este registro"
      description="Puede que lo hayan eliminado."
      action={
        <Button asChild variant="outline">
          <EnlaceDelBackoffice href={backofficeHref(tipo)}>Volver a {LISTAS[tipo]}</EnlaceDelBackoffice>
        </Button>
      }
    />
  )
}

/** Un dato con su nombre. */
export function DatoDeFicha({ nombre, children, peligro }: { nombre: string; children: ReactNode; peligro?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-related">
      <dt className="text-meta text-ink-muted">{nombre}</dt>
      <dd className={peligro ? "text-label break-words text-fn-danger" : "text-body break-words"}>{children}</dd>
    </div>
  )
}
