"use client"

import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { WorkspaceLayout } from "@/library/layouts/workspace/WorkspaceLayout"
import { Sidebar, SidebarSection } from "@/library/organisms/sidebar/Sidebar"

import { COMPANY_NAV_ITEMS } from "@/lib/company/navigation"

/** La empresa mientras se abre: el mismo marco de la librería (CompanyWorkspace) con lugares vacíos. */
export function CompanyWorkspaceSkeleton() {
  const identidad = (
    <div className="flex min-w-0 flex-1 items-center gap-snug">
      <Skeleton className="size-9 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-related">
        <Skeleton shape="text" className="w-28 text-label" />
        <Skeleton shape="text" className="w-16 text-meta" />
      </div>
    </div>
  )
  return (
    <div className="fixed inset-0 flex" aria-busy aria-label="Cargando empresa">
      <WorkspaceLayout
        className="w-full"
        sidebar={
          <Sidebar variant="floating" label="Secciones de la empresa" header={identidad} footer={<Skeleton className="h-14" />}>
            <SidebarSection>
              {COMPANY_NAV_ITEMS.map((item) => (
                <li key={item.segment}>
                  <Skeleton className="h-10" />
                </li>
              ))}
            </SidebarSection>
          </Sidebar>
        }
        topbar={<div className="flex h-20 items-center gap-snug bg-canvas-raised px-block">{identidad}</div>}
      >
        <PantallaDeEmpresaCargando />
      </WorkspaceLayout>
    </div>
  )
}

/** El contenido de una pantalla de la empresa mientras carga: título y dos tarjetas. */
export function PantallaDeEmpresaCargando({ etiqueta }: { etiqueta?: string }) {
  return (
    <div role={etiqueta ? "status" : undefined} aria-busy className="mx-auto flex w-full max-w-reading flex-col gap-group sm:gap-block">
      {etiqueta ? <span className="sr-only">{etiqueta}</span> : null}
      <div className="flex flex-col gap-compact">
        <Skeleton className="h-8 w-[min(100%,280px)]" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </div>
      <Skeleton className="h-48 w-full rounded-surface" />
      <Skeleton className="h-32 w-full rounded-surface" />
    </div>
  )
}
