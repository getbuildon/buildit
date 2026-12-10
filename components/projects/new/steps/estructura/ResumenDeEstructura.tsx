"use client"

import { Icon } from "@/library/atoms/icon/Icon"
import { Progress } from "@/library/atoms/progress/Progress"
import { formatArea } from "@/library/foundations/format/format"
import { cn } from "@/library/lib/cn"
import { FloorPlan } from "@/library/organisms/floor-plan/FloorPlan"
import type { StructureFloorDraft } from "@/lib/projects/createProjectDraft"
import { iconoDeTipoDeUnidad } from "@/lib/projects/iconoDeTipoDeUnidad"
import type { StructureSurfaceLimitState } from "@/lib/projects/structureSurfaceLimits"

/** Totales del edificio y la superficie usada del plan, debajo de la lista de niveles. */
export function TotalesDeEstructura({
  floorCount,
  unitCount,
  surface,
}: {
  floorCount: number
  unitCount: number
  surface: StructureSurfaceLimitState
}) {
  const max = surface.planSurfaceMaxM2
  return (
    <div className="flex flex-col gap-related px-related">
      <p className="text-meta text-ink-muted">
        {floorCount} {floorCount === 1 ? "nivel" : "niveles"} · {unitCount} {unitCount === 1 ? "local" : "locales"} ·{" "}
        {formatArea(surface.unitsSurfaceM2)}
      </p>
      {max != null ? (
        <>
          <Progress
            value={(surface.unitsSurfaceM2 / max) * 100}
            label="Superficie usada del plan"
            tone={surface.isOverLimit ? "danger" : "action"}
          />
          <p className={cn("text-meta", surface.isOverLimit ? "text-fn-danger" : "text-ink-subtle")}>
            de {formatArea(max)} del plan
          </p>
        </>
      ) : null}
    </div>
  )
}

/** Todo el edificio de un vistazo: cada local con el ícono de su tipo; al tocarlo, se va a su fila. */
export function MapaDelEdificio({
  floors,
  onSelectUnit,
}: {
  floors: StructureFloorDraft[]
  onSelectUnit: (floorId: string, unitId: string) => void
}) {
  const nivelDeLocal = new Map(floors.flatMap((floor) => floor.units.map((unit) => [unit.id, floor.id] as const)))
  const tipoDeLocal = new Map(floors.flatMap((floor) => floor.units.map((unit) => [unit.id, unit.type] as const)))

  return (
    <FloorPlan
      label="El edificio, piso por piso"
      legend={false}
      floors={[...floors].reverse().map((floor) => ({
        id: floor.id,
        label: floor.identifier || floor.name || "Sin nombre",
        detail: floor.level.trim() || undefined,
        units: floor.units.map((unit) => ({
          id: unit.id,
          name: unit.code || "—",
          progress: 0,
          status: "sin-empezar" as const,
        })),
      }))}
      renderLink={(unit) => {
        const floorId = nivelDeLocal.get(unit.id)
        const tipo = tipoDeLocal.get(unit.id)
        return (
          <button
            type="button"
            // Acá no hay avance: el nombre dice solo qué local es y a dónde lleva.
            aria-label={`Ir al local ${unit.name}${tipo ? `, ${tipo}` : ""}`}
            title={tipo || undefined}
            onClick={() => floorId && onSelectUnit(floorId, unit.id)}
            className="cursor-pointer"
          >
            <span className="truncate text-label">{unit.name}</span>
            <Icon icon={iconoDeTipoDeUnidad(tipo)} size="sm" aria-hidden className="self-end text-ink-muted" />
          </button>
        )
      }}
    />
  )
}
