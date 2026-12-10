"use client"

/* El reparto del avance a la vista: cuánto pesa cada grupo de rubros y si llega al 100%. */

import { formatPercent } from "@/library/foundations/format/format"
import { cn } from "@/library/lib/cn"
import type { RubroGroupDraft, RubroItemDraft } from "@/lib/projects/createProjectDraft"
import {
  getManualRubroWeightTotal,
  isManualRubroWeightOverLimit,
  resolveRubroEffectiveWeights,
  rubroDraftToWeightInput,
} from "@/lib/projects/rubroWeights"

const COLORES = ["bg-action", "bg-fn-info-solid", "bg-fn-ok-solid", "bg-fn-caution-solid"]

export function RepartoDelAvance({
  groups,
  rubros,
}: {
  groups: RubroGroupDraft[]
  /** Todos los rubros, con lo que se esté escribiendo ya aplicado. */
  rubros: RubroItemDraft[]
}) {
  const pesos = resolveRubroEffectiveWeights(rubros.map(rubroDraftToWeightInput))
  const sePasa = isManualRubroWeightOverLimit(rubros)
  const porGrupo = groups.map((group) => ({
    id: group.id,
    nombre: group.name,
    valor: group.rubros.reduce((suma, rubro) => suma + (pesos.get(rubro.id) ?? 0), 0),
  }))
  const total = porGrupo.reduce((suma, grupo) => suma + grupo.valor, 0)
  const completo = Math.abs(total - 100) < 0.05

  return (
    <div className="flex flex-col gap-compact rounded-control border border-line p-group">
      <div className="flex flex-wrap items-center justify-between gap-compact">
        <p className="text-label">Cómo se reparte el avance</p>
        <p
          className={cn(
            "text-label tabular-nums",
            sePasa ? "text-fn-danger" : completo ? "text-fn-ok" : "text-ink-muted",
          )}
        >
          {sePasa
            ? `${formatPercent(getManualRubroWeightTotal(rubros), 1)} · se pasa del 100%`
            : `${formatPercent(total, 1)} asignado`}
        </p>
      </div>
      <div aria-hidden className="flex h-3 overflow-hidden rounded-pill bg-canvas-track">
        {porGrupo.map((grupo, index) => (
          <span
            key={grupo.id}
            className={cn("h-full", COLORES[index % COLORES.length])}
            // El ancho sale del dato: es lo único que no puede ser una clase.
            style={{ width: `${Math.min(100, grupo.valor)}%` }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-group gap-y-related text-meta text-ink-muted">
        {porGrupo.map((grupo, index) => (
          <li key={grupo.id} className="flex items-center gap-related">
            <span
              aria-hidden
              className={cn("size-2.5 shrink-0 rounded-pill", COLORES[index % COLORES.length])}
            />
            {grupo.nombre} · {formatPercent(grupo.valor, 1)}
          </li>
        ))}
      </ul>
    </div>
  )
}
