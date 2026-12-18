import type { ReactNode } from "react"

import { MiPerfilCargando } from "@/components/perfil/MiPerfilCargando"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { cn } from "@/library/lib/cn"
import { parseProjectPath } from "@/lib/project/routes"

/**
 * Las pantallas de la obra mientras cargan, todas juntas y livianas (solo usan Skeleton):
 * así el marco y la espera de cada sección pueden mostrar la forma de la pantalla que se
 * está abriendo sin bajar el código de esa pantalla. Cada una copia la estructura de la
 * real (encabezado, indicadores, filtros, tabla o tarjetas) con los mismos espacios.
 */

const ENVOLTORIO = "flex flex-col gap-group py-compact sm:gap-block sm:py-block"
const TARJETA = "rounded-surface border border-line bg-canvas-raised p-group shadow-hint sm:p-block"

/* ------------------------------------------------------------------ Piezas */

/** Lo mismo que PageHeader: título (29 px), descripción y la acción a la derecha. */
function EncabezadoCargando({ titulo, descripcion, accion }: { titulo: string; descripcion: string; accion?: string }) {
  return (
    <div className="flex flex-col gap-group sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-1 flex-col gap-compact">
        <Skeleton className={cn("h-7.25", titulo)} />
        <Skeleton className={cn("my-0.5 h-4 max-w-full", descripcion)} />
      </div>
      {accion ? <Skeleton className={cn("h-control shrink-0", accion)} /> : null}
    </div>
  )
}

/** Lo mismo que MetricCard: nombre, dato grande, barra (si tiene) y la ayuda de abajo. */
function IndicadorCargando({ barra = false }: { barra?: boolean }) {
  return (
    <div className="flex flex-col gap-snug rounded-surface border border-line bg-canvas-raised p-group">
      <div className="flex items-center gap-compact">
        <Skeleton className="size-icon-sm rounded-compact" />
        <Skeleton className="h-3 w-28" />
      </div>
      <Skeleton className="h-9.5 w-24" />
      {barra ? <Skeleton className="h-2 rounded-pill" /> : null}
      <Skeleton className="my-0.5 h-3 w-40 max-w-full" />
    </div>
  )
}

function IndicadoresCargando({ cantidad, barra, className }: { cantidad: number; barra?: boolean; className?: string }) {
  return (
    <div className={cn("grid gap-group sm:grid-cols-2 lg:grid-cols-4", className)}>
      {Array.from({ length: cantidad }, (_, i) => (
        <IndicadorCargando key={i} barra={barra} />
      ))}
    </div>
  )
}

/** Un campo con su nombre arriba (Field + Input). */
function CampoCargando({ nombre = "w-32", alto = "h-control", className }: { nombre?: string; alto?: string; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-compact", className)}>
      <Skeleton className={cn("my-0.5 h-4", nombre)} />
      <Skeleton className={alto} />
    </div>
  )
}

const DESDE = { sm: "hidden sm:flex", md: "hidden md:flex", lg: "hidden lg:flex" } as const

type Columna = {
  /** Ancho de la columna: «w-28», o «flex-1» para la principal. */
  ancho: string
  /** Desde qué ancho de pantalla se ve (como hideBelow de la tabla). */
  desde?: keyof typeof DESDE
  celda: ReactNode
}

/** Lo mismo que DataTable: encabezado de columnas y filas con la misma altura. */
function TablaCargando({ columnas, casilla = false, accion, filas = 6 }: { columnas: Columna[]; casilla?: boolean; accion?: string; filas?: number }) {
  const fila = (encabezado: boolean, indice: number) => (
    <div key={indice} className={cn("flex items-center border-b border-line", !encabezado && "last:border-b-0")}>
      {casilla ? (
        <div className="flex w-10 shrink-0 pl-group">
          <Skeleton className="size-4 rounded-box" />
        </div>
      ) : null}
      {columnas.map((columna, i) => (
        <div key={i} className={cn("flex min-w-0 items-center px-snug py-snug", columna.ancho, columna.desde ? DESDE[columna.desde] : "flex")}>
          {encabezado ? <Skeleton className="my-0.5 h-3 w-14" /> : columna.celda}
        </div>
      ))}
      {accion ? (
        <div className="flex shrink-0 justify-end pr-compact">
          {encabezado ? <span className={cn("block", accion)} /> : <Skeleton className={cn("h-control-compact", accion)} />}
        </div>
      ) : null}
    </div>
  )
  return (
    <div className="overflow-hidden rounded-surface border border-line bg-canvas-raised">
      {fila(true, -1)}
      {Array.from({ length: filas }, (_, i) => fila(false, i))}
    </div>
  )
}

const texto = (ancho: string) => <Skeleton className={cn("h-4", ancho)} />
const insignia = (ancho = "w-24") => <Skeleton className={cn("h-6 rounded-compact", ancho)} />

/** La tarea en la tabla: nombre, código y, en pantallas chicas, la ubicación y el estado. */
function CeldaDeTarea({ conEstado = false }: { conEstado?: boolean }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-0.5">
      <Skeleton className="h-4 w-[min(100%,240px)]" />
      <Skeleton className="h-3 w-16" />
      <Skeleton className="h-3 w-28 md:hidden" />
      {conEstado ? <Skeleton className="mt-related h-6 w-20 rounded-compact sm:hidden" /> : null}
    </div>
  )
}

/** Avatar, nombre y mail. */
function CeldaDePersona() {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-snug">
      <Skeleton className="size-avatar-sm shrink-0 rounded-pill" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-0.5">
        <Skeleton className="h-4 w-36 max-w-full" />
        <Skeleton className="h-3 w-48 max-w-full" />
      </div>
    </div>
  )
}

/** Período, estado, ubicación y búsqueda: cuatro columnas en escritorio, dos en tablet. */
function FiltrosCargando({ cantidad = 4 }: { cantidad?: number }) {
  return (
    <div className="grid gap-snug sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: cantidad }, (_, i) => (
        <Skeleton key={i} className="h-control w-full" />
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ Resumen */

/** El Resumen mientras carga: la misma pantalla con lugares vacíos. */
export function ResumenDeObraCargando() {
  return (
    <div role="status" aria-busy className={ENVOLTORIO}>
      <span className="sr-only">Cargando el resumen de la obra…</span>
      <EncabezadoCargando titulo="w-[min(100%,280px)]" descripcion="w-[min(100%,200px)]" accion="w-40" />
      <IndicadoresCargando cantidad={4} barra />
      <div className="flex flex-col gap-group">
        <div className="flex flex-wrap items-center justify-between gap-snug">
          <Skeleton className="h-7.25 w-40" />
          <div className="flex flex-wrap items-center gap-compact">
            <Skeleton className="h-control-compact w-36" />
            <Skeleton className="h-control-compact w-24" />
          </div>
        </div>
        {/* Los pisos arrancan cerrados: solo la fila de cada uno. */}
        <div className="flex flex-col gap-snug">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="overflow-hidden rounded-surface border border-line bg-canvas-raised shadow-hint">
              <div className="flex flex-col gap-snug px-group py-snug sm:flex-row sm:items-center sm:gap-block sm:py-2.75">
                <Skeleton className="h-4 w-22" />
                <div className="flex min-w-0 flex-1 items-center gap-compact">
                  <Skeleton className="h-2 min-w-0 flex-1 rounded-pill" />
                  <Skeleton className="h-3.5 w-8" />
                </div>
                <Skeleton className="h-3.5 w-23" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Trabajo diario */

/** Trabajo diario mientras carga: la misma pantalla con lugares vacíos. */
export function TrabajoDiarioCargando() {
  return (
    <div role="status" aria-busy className={ENVOLTORIO}>
      <span className="sr-only">Cargando el trabajo diario…</span>
      <EncabezadoCargando titulo="w-50" descripcion="w-[min(100%,360px)]" accion="w-40" />
      <FiltrosCargando />
      <TablaCargando
        accion="w-28"
        columnas={[
          { ancho: "w-28 shrink-0", celda: texto("w-16") },
          { ancho: "flex-1", celda: <CeldaDeTarea conEstado /> },
          { ancho: "w-32 shrink-0", desde: "lg", celda: texto("w-24") },
          { ancho: "w-36 shrink-0", desde: "md", celda: texto("w-28") },
          { ancho: "w-28 shrink-0", desde: "sm", celda: insignia() },
        ]}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ Certificaciones */

/** Certificaciones mientras carga: la misma forma que la pantalla. */
export function CertificacionesCargando() {
  return (
    <div role="status" aria-busy className={ENVOLTORIO}>
      <span className="sr-only">Cargando las certificaciones…</span>
      <EncabezadoCargando titulo="w-50" descripcion="w-[min(100%,420px)]" accion="w-48" />
      <IndicadoresCargando cantidad={3} className="lg:grid-cols-3" />
      <FiltrosCargando />
      <TablaCargando
        casilla
        accion="w-24"
        columnas={[
          { ancho: "w-28 shrink-0", celda: texto("w-14") },
          { ancho: "flex-1", celda: <CeldaDeTarea /> },
          { ancho: "w-32 shrink-0", desde: "lg", celda: texto("w-24") },
          { ancho: "w-36 shrink-0", desde: "md", celda: texto("w-28") },
          {
            ancho: "w-40 shrink-0",
            desde: "lg",
            celda: (
              <div className="flex items-center gap-compact">
                <Skeleton className="size-avatar-sm shrink-0 rounded-pill" />
                {texto("w-20")}
              </div>
            ),
          },
          { ancho: "w-28 shrink-0", celda: insignia("w-20") },
        ]}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ Equipo */

/** Equipo mientras carga: la misma forma que la pantalla, para que no salte al llegar. */
export function EquipoCargando() {
  return (
    <div role="status" aria-busy className="mx-auto flex w-full max-w-252.75 flex-col gap-group py-compact pb-10 sm:gap-block sm:py-block">
      <span className="sr-only">Cargando el equipo…</span>
      <EncabezadoCargando titulo="w-32" descripcion="w-[min(100%,360px)]" accion="w-32" />
      <IndicadoresCargando cantidad={3} barra className="lg:grid-cols-3" />
      <div className="grid gap-snug sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-control w-full" />
        <Skeleton className="h-control w-full" />
        <Skeleton className="h-control w-full sm:col-span-2 lg:col-span-1" />
      </div>
      <TablaCargando
        filas={5}
        accion="w-9"
        columnas={[
          { ancho: "flex-1", celda: <CeldaDePersona /> },
          { ancho: "w-28 shrink-0", celda: insignia("w-20") },
          { ancho: "w-40 shrink-0", desde: "md", celda: texto("w-28") },
        ]}
      />
      {/* «Qué puede hacer cada tipo», cerrado. */}
      <div className="flex items-center gap-compact rounded-surface border border-line bg-canvas-raised p-group">
        <Skeleton className="size-icon-sm rounded-compact" />
        <Skeleton className="h-4 w-56 max-w-full flex-none" />
        <span className="flex-1" />
        <Skeleton className="size-icon-sm rounded-compact" />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Clientes */

/** Clientes mientras carga: la misma forma que la pantalla. */
export function ClientesCargando() {
  return (
    <div role="status" aria-busy className="mx-auto flex w-full max-w-255.5 flex-col gap-group py-compact sm:gap-block sm:py-block">
      <span className="sr-only">Cargando los clientes…</span>
      <EncabezadoCargando titulo="w-32" descripcion="w-[min(100%,360px)]" accion="w-40" />
      <IndicadoresCargando cantidad={3} barra className="lg:grid-cols-3" />
      <div className="flex flex-col gap-snug md:flex-row md:items-center">
        <Skeleton className="h-control w-80 max-w-full shrink-0" />
        <Skeleton className="h-control w-full md:flex-1" />
      </div>
      <TablaCargando
        filas={5}
        accion="w-9"
        columnas={[
          { ancho: "flex-1", celda: <CeldaDePersona /> },
          { ancho: "w-36 shrink-0", desde: "lg", celda: texto("w-24") },
          { ancho: "w-32 shrink-0", celda: insignia("w-16") },
          { ancho: "w-28 shrink-0", desde: "md", celda: insignia("w-20") },
        ]}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ Mi unidad */

/** Mi unidad mientras carga. Se acomoda al lugar que tiene, como la pantalla. */
export function MiUnidadCargando() {
  return (
    <div role="status" aria-busy className="@container">
      <span className="sr-only">Cargando tu unidad…</span>
      <div className="flex flex-col gap-group py-compact @xl:gap-block @xl:py-block">
        <div className="flex flex-col gap-group @xl:flex-row @xl:items-center @xl:justify-between">
          <div className="flex min-w-0 flex-col gap-related">
            <Skeleton className="h-7 w-[min(100%,260px)] sm:h-8 lg:h-9.5" />
            <Skeleton className="my-0.5 h-5 w-72 max-w-full" />
          </div>
          <Skeleton className="h-14.25 w-44 shrink-0 self-start @xl:self-auto" />
        </div>
        <div className="flex flex-col gap-snug">
          <Skeleton className="h-7.25 w-56 max-w-full" />
          <div className="flex min-h-28 overflow-hidden rounded-surface border border-line bg-canvas-raised shadow-hint">
            <Skeleton className="w-27.5 shrink-0 self-stretch rounded-none" />
            <div className="flex min-w-0 flex-1 flex-col justify-center gap-compact px-4.5 py-snug">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-48 max-w-full" />
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-snug">
          <Skeleton className="h-7.25 w-48 max-w-full" />
          <Skeleton className="h-70 rounded-surface @xl:h-95" />
        </div>
        <div className="rounded-surface border border-line bg-canvas-raised p-block shadow-hint">
          <Skeleton className="h-7.25 w-56 max-w-full" />
          <div className="flex flex-col pt-group">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex gap-snug">
                <Skeleton className="size-7 shrink-0 rounded-pill" />
                <div className={cn("flex min-w-0 flex-1 flex-col gap-1.5 pt-0.5", i < 2 && "pb-block")}>
                  <Skeleton className="h-5 w-44 max-w-full" />
                  <Skeleton className="h-4 w-72 max-w-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Unidad */

/** La unidad mientras carga: volver, la tarjeta con el avance, la planta y las tareas. */
export function DetalleDeUnidadCargando() {
  return (
    <div role="status" aria-busy className={ENVOLTORIO}>
      <span className="sr-only">Cargando la unidad…</span>
      <Skeleton className="h-control-compact w-36" />
      <div className="flex flex-col gap-group lg:flex-row">
        <div className={cn("flex min-w-0 flex-1 flex-col gap-group", TARJETA)}>
          <div className="flex flex-wrap items-start justify-between gap-group">
            <div className="flex min-w-0 flex-1 flex-col gap-related">
              <Skeleton className="h-3 w-20" />
              <div className="flex flex-wrap items-center gap-snug">
                <Skeleton className="h-7 w-28 sm:h-8 lg:h-9.5" />
                <Skeleton className="h-6 w-24 rounded-pill" />
              </div>
            </div>
            <div className="flex shrink-0 gap-chapter">
              {Array.from({ length: 2 }, (_, i) => (
                <div key={i} className="flex flex-col items-center gap-related">
                  <Skeleton className="h-6 w-16 sm:h-7.25" />
                  <Skeleton className="h-3 w-24" />
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-compact">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-2 rounded-pill" />
            <div className="flex justify-between">
              <Skeleton className="h-3 w-6" />
              <Skeleton className="h-3 w-7" />
              <Skeleton className="h-3 w-8" />
            </div>
          </div>
        </div>
        <div className={cn("flex shrink-0 items-center justify-center lg:size-45", TARJETA)}>
          <Skeleton className="size-32" />
        </div>
      </div>
      <div className={cn("flex flex-col gap-group", TARJETA)}>
        <Skeleton className="h-5 w-48" />
        <div className="flex flex-col gap-snug lg:flex-row lg:items-center lg:justify-between">
          <Skeleton className="h-control-compact w-80 max-w-full" />
          <Skeleton className="h-control w-full lg:max-w-80" />
        </div>
        {/* Los rubros: el primero abierto, como en la pantalla. */}
        <div className="divide-y divide-line overflow-hidden rounded-surface border border-line bg-canvas-raised">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i}>
              <div className="flex min-h-control items-center gap-snug px-group py-snug">
                <Skeleton className="size-7 shrink-0" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-0.5">
                  <Skeleton className="h-4 w-40 max-w-full" />
                  <Skeleton className="h-3 w-14" />
                </div>
                <Skeleton className="size-icon-sm rounded-compact" />
              </div>
              {i === 0
                ? Array.from({ length: 4 }, (_, j) => (
                    <div key={j} className="flex items-center gap-snug border-t border-line px-group py-snug">
                      <Skeleton className="h-3 w-10 shrink-0" />
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <Skeleton className="h-4 w-[min(100%,260px)]" />
                        <Skeleton className="h-3 w-40 max-w-full" />
                      </div>
                      {insignia("w-24 shrink-0")}
                    </div>
                  ))
                : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Portal de clientes */

/** El editor del portal mientras carga: la lista a la izquierda y la novedad elegida. */
export function PortalClientesCargando() {
  return (
    <div role="status" aria-busy className="@container flex w-full flex-col gap-group sm:gap-block">
      <span className="sr-only">Cargando el portal de clientes…</span>
      <EncabezadoCargando titulo="w-[min(100%,260px)]" descripcion="w-[min(100%,520px)]" accion="w-44" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-block @3xl:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-group">
          <Skeleton className="h-control-compact w-full" />
          <div className="flex min-w-0 flex-col gap-compact">
            <div className="flex gap-compact overflow-hidden pb-related @3xl:flex-col @3xl:pb-0">
              {Array.from({ length: 3 }, (_, i) => (
                <div
                  key={i}
                  className="flex w-48 shrink-0 items-center gap-snug rounded-control border border-line bg-canvas-raised py-related pr-snug pl-related @3xl:w-auto @3xl:pl-7"
                >
                  <Skeleton className="size-8 shrink-0 rounded-compact" />
                  <Skeleton className="h-4 min-w-0 flex-1" />
                </div>
              ))}
            </div>
            <div className="h-control-compact rounded-control border border-dashed border-line-strong" />
          </div>
          <div className="hidden flex-col gap-related border-t border-line pt-group @3xl:flex">
            <Skeleton className="h-3 w-36" />
            <div className="flex items-center gap-snug">
              <Skeleton className="h-2 flex-1 rounded-pill" />
              <Skeleton className="h-3 w-8" />
            </div>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-block">
          <div className="box-content flex h-control items-center gap-snug border-b border-line pb-snug">
            <Skeleton className="h-7.25 w-40" />
            <Skeleton className="h-3 w-10" />
            <Skeleton className="ml-auto size-control-compact" />
          </div>
          <div className="grid max-w-2xl content-start gap-group">
            <div className="flex flex-col gap-compact">
              <Skeleton className="my-0.5 h-4 w-36" />
              <Skeleton className="aspect-video w-full" />
              <div className="flex gap-compact">
                <Skeleton className="h-control-compact w-28" />
                <Skeleton className="h-control-compact w-20" />
              </div>
            </div>
            <CampoCargando nombre="w-16" />
            <CampoCargando nombre="w-24" alto="h-24" />
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Configuración */

/** La configuración mientras carga: pestañas y la de «General» (la obra a la izquierda, sus datos a la derecha). */
export function ConfiguracionCargando() {
  return (
    <div role="status" aria-busy className="flex w-full flex-col gap-group sm:gap-block">
      <span className="sr-only">Cargando la configuración…</span>
      <EncabezadoCargando titulo="w-48" descripcion="w-[min(100%,440px)]" />
      <div>
        <div className="flex gap-group overflow-hidden border-b border-line">
          {["w-14", "w-20", "w-28", "w-28"].map((ancho, i) => (
            <div key={i} className={cn("flex h-control shrink-0 items-center border-b-2", i === 0 ? "border-line-strong" : "border-transparent")}>
              <Skeleton className={cn("h-4", ancho)} />
            </div>
          ))}
        </div>
        <div className="@container pt-block">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-block @3xl:grid-cols-[15rem_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-group">
              <div className="flex flex-col gap-compact">
                <Skeleton className="my-0.5 h-4 w-36" />
                <Skeleton className="aspect-video w-full" />
              </div>
              <div className="flex min-w-0 flex-col gap-related px-related">
                <Skeleton className="my-0.5 h-4 w-40 max-w-full" />
                <Skeleton className="h-3 w-32 max-w-full" />
              </div>
              <div className="flex flex-col gap-compact rounded-control border border-line p-group">
                {Array.from({ length: 3 }, (_, i) => (
                  <div key={i} className="flex items-center justify-between gap-snug py-0.5">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-4 w-14" />
                  </div>
                ))}
              </div>
            </div>
            <div className="flex min-w-0 flex-col gap-block">
              <div className="box-content flex h-control items-center border-b border-line pb-snug">
                <Skeleton className="h-7.25 w-44" />
              </div>
              <div className="grid max-w-3xl content-start gap-group">
                <CampoCargando nombre="w-36" />
                <CampoCargando nombre="w-20" />
              </div>
              <div className="flex max-w-3xl flex-col gap-snug">
                <Skeleton className="my-0.5 h-4 w-16" />
                <div className="grid gap-group sm:grid-cols-2">
                  <CampoCargando nombre="w-28" />
                  <CampoCargando nombre="w-24" />
                </div>
                <div className="flex flex-col gap-related">
                  <Skeleton className="h-2 rounded-pill" />
                  <div className="flex justify-between">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
              </div>
              <div className="flex max-w-3xl flex-col gap-snug">
                <CampoCargando nombre="w-32" className="sm:max-w-[calc(50%-var(--spacing-group)/2)]" />
                <Skeleton className="h-24" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Elegir por dirección */

/** Una pantalla sin esqueleto propio: el encabezado y dos tarjetas. */
function PantallaCargando() {
  return (
    <div role="status" aria-busy className={ENVOLTORIO}>
      <span className="sr-only">Cargando…</span>
      <EncabezadoCargando titulo="w-40" descripcion="w-[min(100%,320px)]" />
      <Skeleton className="h-60 rounded-surface" />
      <Skeleton className="h-40 rounded-surface" />
    </div>
  )
}

/**
 * El esqueleto de la sección de la obra que muestra una dirección (/project/…/equipo).
 * Los clientes entran por «Mi unidad»; con `cliente`, el inicio también es su unidad.
 */
export function EsqueletoDeLaSeccion({ ruta, cliente = false }: { ruta: string; cliente?: boolean }) {
  const seccion = parseProjectPath(ruta.split(/[?#]/)[0])?.rest.split("/").filter(Boolean)[0] ?? ""
  switch (seccion) {
    case "":
      return cliente ? <MiUnidadCargando /> : <ResumenDeObraCargando />
    case "mi-unidad":
      return <MiUnidadCargando />
    case "trabajo-diario":
      return <TrabajoDiarioCargando />
    case "certificaciones":
      return <CertificacionesCargando />
    case "equipo":
      return <EquipoCargando />
    case "clientes":
      return <ClientesCargando />
    case "configuracion":
      return <ConfiguracionCargando />
    case "portal-clientes":
      return <PortalClientesCargando />
    case "unidades":
      return <DetalleDeUnidadCargando />
    case "perfil":
      return <MiPerfilCargando showBackButton={false} />
    default:
      return cliente ? <MiUnidadCargando /> : <PantallaCargando />
  }
}

/** Si la dirección es de un cliente (solo ellos tienen «Mi unidad»). */
export function esDireccionDeCliente(ruta: string): boolean {
  return parseProjectPath(ruta.split(/[?#]/)[0])?.rest.split("/").filter(Boolean)[0] === "mi-unidad"
}
