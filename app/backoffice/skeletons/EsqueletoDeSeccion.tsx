import type { ReactNode } from "react"

import { Skeleton } from "@/library/atoms/skeleton/Skeleton"

/*
 * Esqueletos del backoffice: cada sección carga con la forma de su pantalla (encabezado,
 * indicadores, tarjetas, tabla), así nada salta cuando llegan los datos.
 */

/** El encabezado de la pantalla (PageHeader): volver, título, bajada, estado y acciones. */
export function EsqueletoDeEncabezado({
  volver = false,
  meta = false,
  acciones = 0,
}: {
  volver?: boolean
  meta?: boolean
  acciones?: number
}) {
  return (
    <div className="flex flex-col gap-group">
      {volver ? <Skeleton shape="text" className="w-28 text-label" /> : null}
      <div className="flex flex-col gap-group sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-compact">
          <Skeleton className="h-[1.8125rem] w-56 max-w-full" />
          <Skeleton className="h-5 w-[min(100%,360px)]" />
          {meta ? <Skeleton className="h-6 w-24 rounded-pill" /> : null}
        </div>
        {acciones > 0 ? (
          <div className="flex shrink-0 flex-wrap gap-snug">
            {Array.from({ length: acciones }, (_, i) => (
              <Skeleton key={i} className={i === 0 ? "h-control w-36" : "size-control"} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** Un indicador (MetricCard): nombre, número y, si tiene, la aclaración de abajo. */
export function EsqueletoDeMetrica({ ayuda = false }: { ayuda?: boolean }) {
  return (
    <div className="flex flex-col gap-snug rounded-surface border border-line bg-canvas-raised p-group">
      <div className="flex h-[1.0625rem] items-center gap-compact">
        <Skeleton className="size-icon-sm shrink-0" />
        <Skeleton shape="text" className="w-24 text-meta" />
      </div>
      <Skeleton className="h-[2.375rem] w-32" />
      {ayuda ? <Skeleton shape="text" className="w-40 max-w-full text-meta" /> : null}
    </div>
  )
}

/** Una tarjeta (Card) con su título y, si tiene, la bajada. */
export function EsqueletoDeTarjeta({
  descripcion = false,
  className,
  children,
}: {
  descripcion?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <div className={`flex flex-col rounded-surface border border-line bg-canvas-raised ${className ?? ""}`}>
      <div className="flex flex-col gap-related px-group pt-group">
        <Skeleton shape="text" className="w-36 text-section" />
        {descripcion ? <Skeleton shape="text" className="w-48 max-w-full text-meta" /> : null}
      </div>
      <div className="flex flex-col gap-snug p-group">{children}</div>
    </div>
  )
}

/** Datos de una ficha (DatoDeFicha): nombre y valor. */
function EsqueletoDeDatos({ cantidad, className }: { cantidad: number; className: string }) {
  return (
    <div className={className}>
      {Array.from({ length: cantidad }, (_, i) => (
        <div key={i} className="flex min-w-0 flex-col gap-related">
          <Skeleton shape="text" className="w-20 text-meta" />
          <Skeleton className="h-5 w-28 max-w-full" />
        </div>
      ))}
    </div>
  )
}

/** Una tabla (DataTable): la fila de títulos y filas del alto de las de verdad. */
export function EsqueletoDeTabla({ filas = 5 }: { filas?: number }) {
  return (
    <div className="overflow-hidden rounded-surface border border-line bg-canvas-raised">
      <div className="flex items-center gap-block border-b border-line px-snug py-snug">
        <Skeleton shape="text" className="w-24 text-meta" />
        <Skeleton shape="text" className="hidden w-20 text-meta sm:block" />
        <Skeleton shape="text" className="hidden w-20 text-meta md:block" />
        <Skeleton shape="text" className="ml-auto w-16 text-meta" />
      </div>
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="flex h-11 items-center gap-block border-b border-line px-snug last:border-b-0">
          <Skeleton className="h-4 w-40 max-w-[40%]" />
          <Skeleton className="hidden h-4 w-24 sm:block" />
          <Skeleton className="hidden h-4 w-24 md:block" />
          <Skeleton className="ml-auto h-4 w-16" />
        </div>
      ))}
    </div>
  )
}

/** Buscador de la lista (ListToolbar) con la cantidad a la derecha. */
function EsqueletoDeBuscador() {
  return (
    <div className="flex flex-col gap-snug md:flex-row md:items-center">
      <Skeleton className="h-control w-full md:max-w-80" />
      <Skeleton shape="text" className="w-16 text-meta md:ml-auto" />
    </div>
  )
}

/** Un campo (Field): la etiqueta y el control. */
export function EsqueletoDeCampo({ ancho = "w-28" }: { ancho?: string }) {
  return (
    <div className="flex flex-col gap-compact">
      <Skeleton shape="text" className={`${ancho} text-label`} />
      <Skeleton className="h-control" />
    </div>
  )
}

/** Los campos de una suscripción (CamposDeSuscripcion): plan, superficie, facturación e inicio. */
export function EsqueletoDeSuscripcion() {
  return (
    <div className="flex flex-col gap-group">
      <div className="grid gap-group sm:grid-cols-2">
        <EsqueletoDeCampo />
        <EsqueletoDeCampo ancho="w-20" />
      </div>
      <div className="grid gap-group sm:grid-cols-2">
        <div className="flex flex-col gap-compact">
          <Skeleton shape="text" className="w-20 text-label" />
          <Skeleton className="h-10 w-44" />
        </div>
        <EsqueletoDeCampo ancho="w-36" />
      </div>
    </div>
  )
}

export type FormaDeSeccion =
  | "resumen"
  | "cobranzas"
  | "obras"
  | "empresas"
  | "usuarios"
  | "ficha-obra"
  | "ficha-empresa"
  | "ficha-usuario"

function Resumen() {
  return (
    <>
      <EsqueletoDeEncabezado />
      <div className="grid gap-group sm:grid-cols-2 lg:grid-cols-4">
        {[false, false, true, true].map((ayuda, i) => (
          <EsqueletoDeMetrica key={i} ayuda={ayuda} />
        ))}
      </div>
      <div className="grid gap-block lg:grid-cols-[minmax(0,1fr)_24rem]">
        <EsqueletoDeTarjeta descripcion>
          <Skeleton className="h-60" />
        </EsqueletoDeTarjeta>
        <EsqueletoDeTarjeta descripcion>
          <Skeleton className="h-60" />
        </EsqueletoDeTarjeta>
      </div>
      <EsqueletoDelResumenDeAbajo />
    </>
  )
}

/** La parte de abajo del Resumen: suscripciones y planes; actividad y totales. */
export function EsqueletoDelResumenDeAbajo() {
  return (
    <>
      <div className="grid gap-block lg:grid-cols-2">
        <EsqueletoDeTarjeta descripcion>
          <div className="flex flex-col items-center gap-group sm:flex-row">
            <Skeleton shape="circle" className="size-52 shrink-0" />
            <div className="flex w-full min-w-0 flex-col gap-related">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-9" />
              ))}
            </div>
          </div>
        </EsqueletoDeTarjeta>
        <EsqueletoDeTarjeta descripcion>
          <Skeleton className="h-60" />
        </EsqueletoDeTarjeta>
      </div>
      <div className="grid gap-block lg:grid-cols-2">
        {[0, 1].map((tarjeta) => (
          <EsqueletoDeTarjeta key={tarjeta} descripcion>
            <div className="flex flex-col divide-y divide-line">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="flex items-center justify-between gap-snug py-compact">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-4 w-10" />
                </div>
              ))}
            </div>
          </EsqueletoDeTarjeta>
        ))}
      </div>
    </>
  )
}

function Lista({ forma }: { forma: "cobranzas" | "obras" | "empresas" | "usuarios" }) {
  return (
    <>
      <EsqueletoDeEncabezado acciones={forma === "cobranzas" ? 0 : 1} />
      {forma === "cobranzas" ? (
        <div className="grid gap-group sm:grid-cols-2 lg:grid-cols-3">
          <EsqueletoDeMetrica ayuda />
          <EsqueletoDeMetrica ayuda />
          <EsqueletoDeMetrica />
        </div>
      ) : null}
      {forma === "empresas" ? null : <Skeleton className="h-10 w-72 max-w-full self-start" />}
      <EsqueletoDeBuscador />
      <EsqueletoDeTabla />
    </>
  )
}

function FichaDeObra() {
  return (
    <>
      <EsqueletoDeEncabezado volver meta acciones={2} />
      <EsqueletoDeTarjeta>
        <EsqueletoDeDatos cantidad={8} className="grid grid-cols-2 gap-group lg:grid-cols-4" />
      </EsqueletoDeTarjeta>
      <div className="flex flex-col">
        <div className="flex h-control items-center gap-group border-b border-line">
          <Skeleton shape="text" className="w-24 text-label" />
          <Skeleton shape="text" className="w-24 text-label" />
          <Skeleton shape="text" className="w-24 text-label" />
        </div>
        <div className="max-w-reading pt-group">
          <EsqueletoDeSuscripcion />
        </div>
      </div>
    </>
  )
}

function FichaDeEmpresa() {
  return (
    <>
      <EsqueletoDeEncabezado volver acciones={1} />
      <div className="grid gap-block lg:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="flex min-w-0 flex-col gap-block">
          <EsqueletoDeTarjeta>
            <EsqueletoDeDatos cantidad={6} className="grid gap-group sm:grid-cols-3" />
          </EsqueletoDeTarjeta>
          <div className="flex flex-col gap-snug">
            <Skeleton className="h-[1.8125rem] w-28" />
            <EsqueletoDeTabla filas={3} />
          </div>
        </div>
        <EsqueletoDeTarjeta className="self-start">
          <EsqueletoDePersonasDeEmpresa />
        </EsqueletoDeTarjeta>
      </div>
    </>
  )
}

function FichaDeUsuario() {
  return (
    <>
      <EsqueletoDeEncabezado volver meta acciones={2} />
      <div className="grid gap-block lg:grid-cols-2">
        <EsqueletoDeTarjeta>
          <EsqueletoDeDatos cantidad={3} className="grid gap-group sm:grid-cols-2" />
        </EsqueletoDeTarjeta>
        <EsqueletoDeTarjeta descripcion>
          <div className="flex flex-col divide-y divide-line">
            {[0, 1].map((i) => (
              <div key={i} className="flex items-center justify-between gap-snug py-compact">
                <Skeleton className="h-5 w-40" />
                <Skeleton shape="text" className="w-16 text-meta" />
              </div>
            ))}
          </div>
        </EsqueletoDeTarjeta>
      </div>
      <div className="flex flex-col gap-snug">
        <Skeleton className="h-[1.8125rem] w-28" />
        <EsqueletoDeTabla filas={3} />
      </div>
    </>
  )
}

/** Las personas de una empresa (PersonasDeEmpresa): la aclaración y un bloque por rol. */
export function EsqueletoDePersonasDeEmpresa() {
  return (
    <div className="flex flex-col gap-block">
      <div className="flex flex-col gap-related">
        <Skeleton shape="text" className="w-full text-meta" />
        <Skeleton shape="text" className="w-full text-meta" />
        <Skeleton shape="text" className="w-2/3 text-meta" />
      </div>
      {[0, 1, 2, 3].map((rol) => (
        <div key={rol} className="flex flex-col gap-compact">
          <div className="flex items-center justify-between gap-snug">
            <Skeleton shape="text" className="w-28 text-label" />
            <Skeleton className="h-control-compact w-20" />
          </div>
          <div className="flex items-center gap-compact rounded-control border border-line px-snug py-compact">
            <Skeleton shape="circle" className="size-avatar-sm shrink-0" />
            <div className="flex min-w-0 flex-1 flex-col gap-related">
              <Skeleton shape="text" className="w-32 text-body" />
              <Skeleton shape="text" className="w-44 max-w-full text-meta" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

/** Mientras baja una sección del backoffice: la forma de esa pantalla. */
export function EsqueletoDeSeccion({ forma = "resumen" }: { forma?: FormaDeSeccion }) {
  return (
    <div role="status" aria-busy className="flex flex-col gap-block">
      <span className="sr-only">Cargando…</span>
      {forma === "resumen" ? (
        <Resumen />
      ) : forma === "ficha-obra" ? (
        <FichaDeObra />
      ) : forma === "ficha-empresa" ? (
        <FichaDeEmpresa />
      ) : forma === "ficha-usuario" ? (
        <FichaDeUsuario />
      ) : (
        <Lista forma={forma} />
      )}
    </div>
  )
}
