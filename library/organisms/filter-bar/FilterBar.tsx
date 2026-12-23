import { SlidersHorizontal } from "lucide-react"
import { useState, type ReactNode } from "react"
import { cn } from "../../lib/cn"
import { Button } from "../../atoms/button/Button"
import { Icon } from "../../atoms/icon/Icon"
import { Sheet, SheetContent } from "../sheet/Sheet"

export type FilterBarProps = {
  /** Cada filtro con su nombre. El nombre se ve en el panel del celular; el control lleva además su aria-label. */
  filters: { label: string; control: ReactNode }[]
  /** El buscador (InputGroup). En el celular queda siempre a la vista. */
  search: ReactNode
  /** Algo que no es un filtro y se ve siempre, antes de los filtros (un Segmented). */
  leading?: ReactNode
  /** Cuántos filtros están puestos: el número al lado de «Filtros». */
  active: number
  /** Saca los filtros. Se ofrece en el panel si hay alguno puesto. */
  onClear: () => void
  /** El botón que cierra el panel, con lo que se va a ver: «Ver 12 trabajos». */
  resultLabel: string
  /** Solo en el celular, debajo: qué se está viendo, porque los filtros quedan guardados en el panel. */
  summary?: ReactNode
  /** Columnas en escritorio, contando el buscador. */
  columns?: 3 | 4
}

/**
 * Los filtros de una lista. En escritorio y tablet, todos en columnas iguales. En el celular,
 * el buscador y un botón «Filtros» que abre el resto en un panel desde abajo: apilados se
 * llevaban un tercio de la pantalla antes de la primera fila.
 */
export function FilterBar({ filters, search, leading, active, onClear, resultLabel, summary, columns = 4 }: FilterBarProps) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col gap-snug">
      <div className={cn("flex flex-wrap gap-snug sm:grid sm:grid-cols-2", columns === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
        {leading ? <div className="w-full sm:contents">{leading}</div> : null}
        {/* contents: en escritorio cada filtro es una columna más de la grilla. */}
        <div className="hidden sm:contents">
          {filters.map((filter) => (
            <div key={filter.label} className="min-w-0">
              {filter.control}
            </div>
          ))}
        </div>
        {/* Con tres columnas, en tablet el buscador queda solo en su renglón: lo ocupa entero. */}
        <div className={cn("min-w-0 flex-1", columns === 3 ? "sm:col-span-2 lg:col-span-1" : null)}>{search}</div>
        <Button variant="outline" className="sm:hidden" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          <Icon icon={SlidersHorizontal} /> Filtros
          {active > 0 ? (
            <span className="min-w-5 rounded-pill bg-action-soft px-related text-center text-micro text-action-text tabular-nums">
              {active}
              <span className="sr-only"> {active === 1 ? "puesto" : "puestos"}</span>
            </span>
          ) : null}
        </Button>
      </div>
      {summary ? (
        <p className="text-meta text-ink-muted sm:hidden" aria-live="polite">
          {summary}
        </p>
      ) : null}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          title="Filtros"
          side="bottom"
          className="sm:hidden"
          // Sin foco en el primer filtro: en el celular no hace falta y lo dejaba marcado al abrir.
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            ;(event.currentTarget as HTMLElement | null)?.focus()
          }}
          footer={
            <>
              {active > 0 ? (
                <Button variant="ghost" onClick={onClear}>
                  Quitar filtros
                </Button>
              ) : null}
              <Button onClick={() => setOpen(false)}>{resultLabel}</Button>
            </>
          }
        >
          <div className="flex flex-col gap-group p-group">
            {filters.map((filter) => (
              <div key={filter.label} className="flex flex-col gap-compact">
                <span aria-hidden className="text-label">
                  {filter.label}
                </span>
                {filter.control}
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
