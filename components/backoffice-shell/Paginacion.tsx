"use client"

import { ChevronLeft, ChevronRight } from "lucide-react"

import { IconButton } from "@/library/atoms/button/IconButton"

type Props = { pagina: number; paginas: number; onCambiar: (pagina: number) => void; cargando?: boolean }

export function Paginacion({ pagina, paginas, onCambiar, cargando = false }: Props) {
  if (paginas <= 1) return null
  return (
    <nav aria-label="Páginas" className="flex items-center justify-end gap-compact">
      <IconButton icon={ChevronLeft} label="Página anterior" variant="outline" size="compact" disabled={cargando || pagina <= 1} onClick={() => onCambiar(pagina - 1)} />
      <p className="text-meta text-ink-muted tabular-nums" aria-live="polite">
        Página {pagina} de {paginas}
      </p>
      <IconButton icon={ChevronRight} label="Página siguiente" variant="outline" size="compact" disabled={cargando || pagina >= paginas} onClick={() => onCambiar(pagina + 1)} />
    </nav>
  )
}
