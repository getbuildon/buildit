"use client"

import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { WorkspaceLayout } from "@/library/layouts/workspace/WorkspaceLayout"
import { Sidebar, SidebarSection } from "@/library/organisms/sidebar/Sidebar"
import { Topbar } from "@/library/organisms/topbar/Topbar"
import { ResumenDeObraCargando } from "@/components/obra/ResumenDeObra"

const CANTIDAD_DE_SECCIONES = 6

/** La obra mientras se abre: el mismo marco (MarcoDeObra, la propuesta) con lugares vacíos. */
export function ProjectWorkspaceSkeleton() {
  const fila = (redonda: boolean) => (
    <div className="flex w-full min-w-0 items-center gap-snug p-related">
      <Skeleton className={redonda ? "size-8 shrink-0 rounded-pill" : "size-9 shrink-0"} />
      <div className="flex min-w-0 flex-1 flex-col gap-related">
        <Skeleton shape="text" className="w-28 text-label" />
        <Skeleton shape="text" className="w-20 text-meta" />
      </div>
    </div>
  )
  return (
    <div className="fixed inset-0 flex" aria-busy aria-label="Cargando la obra">
      <WorkspaceLayout
        className="w-full"
        sidebar={
          <Sidebar label="Secciones de la obra" header={fila(false)} footer={fila(true)} className="h-full">
            <SidebarSection>
              {Array.from({ length: CANTIDAD_DE_SECCIONES }, (_, i) => (
                <li key={i}>
                  <Skeleton className="h-10" />
                </li>
              ))}
            </SidebarSection>
          </Sidebar>
        }
        topbar={<Topbar start={<Skeleton className="size-10 rounded-control" />} title={<Skeleton shape="text" className="w-40 text-label" />} />}
      >
        <ResumenDeObraCargando />
      </WorkspaceLayout>
    </div>
  )
}
