import { Skeleton } from "@/library/atoms/skeleton/Skeleton"

/** Mientras baja una sección del backoffice ya pasada a la librería. */
export function EsqueletoDeSeccion() {
  return (
    <div role="status" aria-busy className="flex flex-col gap-block">
      <span className="sr-only">Cargando…</span>
      <Skeleton className="h-9 w-56" />
      <div className="grid gap-group sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  )
}
