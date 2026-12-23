import type { ReactNode } from "react"

import { Skeleton } from "@/library/atoms/skeleton/Skeleton"

// Aparte y liviano: el marco de la obra y la carga de /perfil lo muestran sin bajar Mi perfil entero.

/** Lugar de un campo mientras carga: la etiqueta y el control, como Field. */
function CampoCargando() {
  return (
    <div className="flex flex-col gap-compact">
      <Skeleton shape="text" className="w-24 text-label" />
      <Skeleton className="h-control" />
    </div>
  )
}

/** Lugar de una tarjeta mientras carga: el título con su ícono, el contenido y el botón. */
function TarjetaCargando({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-group rounded-surface border border-line bg-canvas-raised p-group shadow-hint sm:p-block">
      <div className="flex h-[1.5625rem] items-center gap-compact">
        <Skeleton className="size-icon-sm shrink-0" />
        <Skeleton shape="text" className="w-44 text-section" />
      </div>
      {children}
      <Skeleton className="h-control w-40 self-end" />
    </div>
  )
}

/** Mientras cargan los datos: la forma de la pantalla, sin contenido. */
export function MiPerfilCargando({ showBackButton }: { showBackButton: boolean }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Cargando tu perfil"
      className="mx-auto flex w-full max-w-reading flex-col gap-5.5"
    >
      {showBackButton ? <Skeleton className="h-control-compact w-24" /> : null}
      <div className="flex flex-col gap-0.5">
        <Skeleton className="h-[1.8125rem] w-40" />
        {showBackButton ? <Skeleton className="h-5 w-[min(100%,340px)]" /> : null}
      </div>
      <TarjetaCargando>
        <div className="flex items-center gap-group">
          <Skeleton shape="circle" className="size-16 shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col gap-related">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-56 max-w-full" />
          </div>
        </div>
        <div className="grid gap-snug sm:grid-cols-2">
          <CampoCargando />
          <CampoCargando />
        </div>
        <CampoCargando />
      </TarjetaCargando>
      <TarjetaCargando>
        <CampoCargando />
      </TarjetaCargando>
      <TarjetaCargando>
        <CampoCargando />
        <CampoCargando />
        <CampoCargando />
      </TarjetaCargando>
    </div>
  )
}
