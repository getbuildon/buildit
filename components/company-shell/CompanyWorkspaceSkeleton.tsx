"use client"

import { usePathname } from "next/navigation"

import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { WorkspaceLayout } from "@/library/layouts/workspace/WorkspaceLayout"
import { Sidebar, SidebarSection } from "@/library/organisms/sidebar/Sidebar"

import { COMPANY_NAV_ITEMS } from "@/lib/company/navigation"

/** Qué pantalla de la empresa se está cargando: cada una tiene su forma. */
export type FormaDePantallaDeEmpresa = "suscripciones" | "miembros" | "informacion"

function formaSegunLaRuta(pathname: string | null): FormaDePantallaDeEmpresa {
  if (pathname?.endsWith("/members")) return "miembros"
  if (pathname?.endsWith("/informacion")) return "informacion"
  // Desde el inicio se entra a Suscripciones.
  return "suscripciones"
}

/** Logo, nombre y «Empresa», como IdentidadDeLaEmpresa. */
function IdentidadCargando() {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-snug">
      <Skeleton className="size-9 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-related">
        <Skeleton shape="text" className="w-28 text-label" />
        <Skeleton shape="text" className="w-16 text-meta" />
      </div>
    </div>
  )
}

/** El botón chico de «Volver al inicio». */
function VolverCargando() {
  return <Skeleton className="size-6 shrink-0 rounded-compact" />
}

/** La tarjeta del usuario al pie del menú, como CompanyUserMenuDropdown. */
function UsuarioCargando() {
  return (
    <div className="flex items-center gap-snug rounded-control bg-canvas-sunken p-snug">
      <Skeleton shape="circle" className="size-avatar-sm shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-related">
        <Skeleton shape="text" className="w-28 text-label" />
        <Skeleton shape="text" className="w-20 text-meta" />
      </div>
      <Skeleton className="size-6 shrink-0 rounded-compact" />
    </div>
  )
}

/** La empresa mientras se abre: el mismo marco de la librería (CompanyWorkspace) con lugares vacíos. */
export function CompanyWorkspaceSkeleton() {
  const forma = formaSegunLaRuta(usePathname())
  return (
    <div className="fixed inset-0 flex" aria-busy aria-label="Cargando empresa">
      <WorkspaceLayout
        className="w-full"
        sidebar={
          <Sidebar
            variant="floating"
            label="Secciones de la empresa"
            header={
              <>
                <IdentidadCargando />
                <VolverCargando />
              </>
            }
            footer={<UsuarioCargando />}
          >
            <SidebarSection>
              {COMPANY_NAV_ITEMS.map((item) => (
                <li key={item.segment}>
                  <Skeleton className="h-10" />
                </li>
              ))}
            </SidebarSection>
          </Sidebar>
        }
        topbar={
          <div className="flex h-20 items-center justify-between gap-snug bg-canvas-raised px-block">
            <IdentidadCargando />
            <div className="flex shrink-0 items-center gap-compact">
              <VolverCargando />
              <Skeleton className="size-control-large" />
            </div>
          </div>
        }
      >
        <PantallaDeEmpresaCargando forma={forma} />
      </WorkspaceLayout>
    </div>
  )
}

/** Título de la pantalla (text-headline: 28 → 32 → 38 de alto) y su bajada. */
function EncabezadoCargando({ conBajada }: { conBajada: boolean }) {
  return (
    <div className="flex flex-col gap-compact">
      <Skeleton className="h-7 w-[min(100%,220px)] sm:h-8 lg:h-[2.375rem]" />
      {conBajada ? <Skeleton className="h-5 w-64 max-w-full" /> : null}
    </div>
  )
}

const TARJETA = "rounded-surface border border-line bg-canvas-raised shadow-hint"

/** Suscripciones: una tarjeta por obra con el plan y cuatro datos. */
function SuscripcionesCargando() {
  return (
    <div className={`${TARJETA} flex flex-col gap-group p-group sm:p-block`}>
      <div className="flex flex-col gap-snug border-b border-line pb-group sm:flex-row sm:items-baseline sm:gap-block">
        <div className="flex flex-col gap-related">
          <Skeleton shape="text" className="w-40 text-section" />
          <Skeleton shape="text" className="w-24 text-body" />
        </div>
        <Skeleton shape="text" className="w-36 text-reading" />
      </div>
      <div className="grid gap-block sm:grid-cols-2 xl:grid-cols-4">
        {[3, 1, 2, 2].map((lineas, indice) => (
          <div key={indice} className="flex flex-col gap-snug">
            <Skeleton shape="text" className="w-20 text-label" />
            <div className="flex flex-col gap-related">
              {Array.from({ length: lineas }, (_, linea) => (
                <Skeleton key={linea} className="h-5 w-28" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Miembros: la lista de personas con su rol y el recuadro de los roles. */
function MiembrosCargando() {
  return (
    <>
      <div className={TARJETA}>
        {[0, 1, 2].map((indice) => (
          <div
            key={indice}
            className="flex flex-col gap-snug border-b border-line p-group last:border-b-0 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 flex-col gap-related">
              <Skeleton className="h-5 w-56 max-w-full" />
              <Skeleton shape="text" className="w-32 text-meta" />
            </div>
            <Skeleton className="h-6 w-24 self-start rounded-pill sm:self-auto" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-snug rounded-surface border border-line bg-canvas-sunken p-group">
        <Skeleton shape="text" className="w-28 text-meta" />
        <div className="grid gap-snug sm:grid-cols-2">
          {[0, 1, 2, 3].map((indice) => (
            <div key={indice} className="flex flex-col gap-related">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-4 w-full" />
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

/** Información: el logo y tres campos, con el botón de guardar. */
function InformacionCargando() {
  return (
    <div className={`${TARJETA} flex flex-col gap-group p-group sm:p-block`}>
      <div className="flex flex-col gap-compact">
        <Skeleton shape="text" className="w-32 text-label" />
        <div className="flex items-center gap-group p-compact">
          <Skeleton className="size-16 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-related">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-4 w-full max-w-72" />
          </div>
        </div>
      </div>
      {[0, 1, 2].map((indice) => (
        <div key={indice} className="flex flex-col gap-compact">
          <Skeleton shape="text" className="w-36 text-label" />
          <Skeleton className="h-control" />
        </div>
      ))}
      <Skeleton className="h-control-large w-full sm:w-48" />
    </div>
  )
}

/** El contenido de una pantalla de la empresa mientras carga, con la forma de esa pantalla. */
export function PantallaDeEmpresaCargando({
  etiqueta,
  forma = "suscripciones",
}: {
  etiqueta?: string
  forma?: FormaDePantallaDeEmpresa
}) {
  return (
    <div
      role={etiqueta ? "status" : undefined}
      aria-busy
      className={`mx-auto flex w-full flex-col gap-group py-compact sm:gap-block sm:py-block ${forma === "suscripciones" ? "max-w-240" : "max-w-reading"}`}
    >
      {etiqueta ? <span className="sr-only">{etiqueta}</span> : null}
      <EncabezadoCargando conBajada={forma !== "suscripciones"} />
      {forma === "miembros" ? <MiembrosCargando /> : forma === "informacion" ? <InformacionCargando /> : <SuscripcionesCargando />}
    </div>
  )
}
