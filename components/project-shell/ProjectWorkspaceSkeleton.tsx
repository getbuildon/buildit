"use client"

import { usePathname } from "next/navigation"

import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { WorkspaceLayout } from "@/library/layouts/workspace/WorkspaceLayout"
import { Sidebar, SidebarSection } from "@/library/organisms/sidebar/Sidebar"
import { Topbar } from "@/library/organisms/topbar/Topbar"
import { EsqueletoDeLaSeccion, esDireccionDeCliente } from "@/components/obra/EsqueletosDeLaObra"

/** Los grupos del menú del equipo (MarcoDeObra): cuántas secciones tiene cada uno y si lleva título. */
const GRUPOS_DEL_EQUIPO = [
  { titulo: false, secciones: 4 },
  { titulo: true, secciones: 2 },
  { titulo: true, secciones: 2 },
]
/** El cliente solo tiene «Mi unidad». */
const GRUPOS_DEL_CLIENTE = [{ titulo: false, secciones: 1 }]

type ProjectWorkspaceSkeletonProps = {
  /** A dónde se está yendo (si no es la dirección actual): elige el esqueleto de esa sección. */
  href?: string
  /** El portal de clientes: menú con «Mi unidad» y su pantalla. */
  cliente?: boolean
}

/** La obra mientras se abre: el mismo marco (MarcoDeObra, la propuesta) con lugares vacíos. */
export function ProjectWorkspaceSkeleton({ href, cliente }: ProjectWorkspaceSkeletonProps = {}) {
  const pathname = usePathname()
  const ruta = href ?? pathname
  const esCliente = cliente ?? esDireccionDeCliente(ruta)
  // La obra o la persona: el logo (o avatar), dos renglones y, para elegir, las flechitas.
  const fila = (avatar: boolean, flechas: boolean) => (
    <div className="flex w-full min-w-0 items-center gap-snug p-related">
      <Skeleton className={avatar ? "size-avatar-sm shrink-0 rounded-pill" : "size-9 shrink-0"} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-0.5">
        <Skeleton className="h-4 w-28 max-w-full" />
        <Skeleton className="h-3 w-20 max-w-full" />
      </div>
      {flechas ? <Skeleton className="size-icon-xs shrink-0 rounded-box" /> : null}
    </div>
  )
  const grupos = esCliente ? GRUPOS_DEL_CLIENTE : GRUPOS_DEL_EQUIPO
  return (
    <div className="fixed inset-0 flex" aria-busy aria-label="Cargando la obra">
      <WorkspaceLayout
        className="w-full"
        sidebar={
          <Sidebar label="Secciones de la obra" header={fila(false, !esCliente)} footer={fila(true, true)} className="h-full">
            {grupos.map((grupo, i) => (
              <div key={i} className="flex flex-col gap-related">
                {grupo.titulo ? (
                  <div className="px-snug pb-related">
                    <Skeleton className="my-0.5 h-3 w-16" />
                  </div>
                ) : null}
                <SidebarSection>
                  {Array.from({ length: grupo.secciones }, (_, j) => (
                    <li key={j} className="flex min-h-10 items-center gap-snug px-snug">
                      <Skeleton className="size-icon-sm shrink-0 rounded-compact" />
                      <Skeleton className="h-3.5 w-24" />
                    </li>
                  ))}
                </SidebarSection>
              </div>
            ))}
          </Sidebar>
        }
        topbar={
          <Topbar
            start={<Skeleton className="h-3.5 w-4.5 rounded-compact" />}
            place={
              // Como en la barra real: el logo, la obra y su empresa.
              <div className="flex items-center gap-snug p-related">
                <Skeleton className="size-9 rounded-control" />
                <div className="flex flex-col gap-1.5">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
            }
            end={
              <div className="flex items-center gap-snug">
                <Skeleton className="size-icon-md rounded-pill" />
                <Skeleton className="size-avatar-sm rounded-pill" />
              </div>
            }
          />
        }
      >
        <EsqueletoDeLaSeccion ruta={ruta} cliente={esCliente} />
      </WorkspaceLayout>
    </div>
  )
}
