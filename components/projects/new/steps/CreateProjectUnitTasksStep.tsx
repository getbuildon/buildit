"use client"

import { Fragment, useMemo, useRef, useState, type ComponentProps, type CSSProperties } from "react"
import { ArrowLeft, ArrowRight, ChevronDown, TriangleAlert } from "lucide-react"
import { Button } from "@/library/atoms/button/Button"
import type {
  CreateProjectDraft,
  RubroItemDraft,
  StructureUnitDraft,
} from "@/lib/projects/createProjectDraft"
import { Checkbox } from "@/library/atoms/checkbox/Checkbox"
import { Tooltip } from "@/library/atoms/tooltip/Tooltip"
import { Icon } from "@/library/atoms/icon/Icon"
import { cn } from "@/library/lib/cn"
import { useElegidoALaVista } from "@/lib/dom/useElegidoALaVista"

type Props = {
  draft: CreateProjectDraft
  onChange: (patch: Partial<CreateProjectDraft>) => void
  /** Unidad → tareas que ya tienen avance cargado. Solo marca las celdas; no bloquea nada. */
  conAvance?: Record<string, string[]>
}

type CheckboxState = "checked" | "unchecked" | "indeterminate"

type FlatRubro = {
  rubro: RubroItemDraft
  groupNumber: number
  rubroNumber: number
}

function getNamedRubroTasks(rubro: RubroItemDraft) {
  return rubro.tasks.filter((task) => task.name.trim())
}

function getAllFlatRubros(groups: CreateProjectDraft["groups"]): FlatRubro[] {
  return groups.flatMap((group, groupIndex) =>
    group.rubros.map((rubro, rubroIndex) => ({
      rubro,
      groupNumber: groupIndex + 1,
      rubroNumber: rubroIndex + 1,
    })),
  )
}

function getFloorDisabledReason(floor: CreateProjectDraft["floors"][number]): string | null {
  if (floor.units.length === 0) return "sin locales"
  return null
}

function getRubroDisabledReason(rubro: RubroItemDraft): string | null {
  if (getNamedRubroTasks(rubro).length === 0) return "sin tareas"
  return null
}

function getUnitLabel(unit: StructureUnitDraft): string {
  const code = unit.code.trim()
  return code ? `${unit.type} · ${code}` : unit.type
}

function applyTaskToggle(
  exclusions: Record<string, string[]>,
  unitId: string,
  taskId: string,
  include: boolean,
): Record<string, string[]> {
  const current = exclusions[unitId] ?? []
  let next: string[]
  if (include) {
    next = current.filter((id) => id !== taskId)
  } else {
    next = current.includes(taskId) ? current : [...current, taskId]
  }
  if (next.length === 0) {
    const copy = { ...exclusions }
    delete copy[unitId]
    return copy
  }
  return { ...exclusions, [unitId]: next }
}

function applyRubroToggle(
  exclusions: Record<string, string[]>,
  unitId: string,
  rubro: RubroItemDraft,
  include: boolean,
): Record<string, string[]> {
  let result = exclusions
  for (const task of getNamedRubroTasks(rubro)) {
    result = applyTaskToggle(result, unitId, task.id, include)
  }
  return result
}

/** Estado de una casilla que resume varias: todas, ninguna o algunas. */
function stateFromCounts(included: number, total: number): CheckboxState {
  if (total === 0 || included === 0) return "unchecked"
  if (included === total) return "checked"
  return "indeterminate"
}

/** Pasa el estado propio de la casilla al formato de la casilla de la librería. */
function toCheckedValue(state: CheckboxState): boolean | "indeterminate" {
  if (state === "indeterminate") return "indeterminate"
  return state === "checked"
}

/* Celdas compartidas: la primera columna queda fija al desplazar la planilla de costado. */
const stickyCell =
  "sticky left-0 z-(--z-raised) bg-canvas-raised px-group py-compact text-left"
const unitCell = "px-compact py-compact text-center"
const allCell = "px-compact py-compact text-center border-r border-line"

type Avance = "ninguno" | "con-avance" | "quitado"

const avanceLabel: Record<Avance, string> = {
  ninguno: "",
  "con-avance": " (ya tiene avance)",
  quitado: " (ya tiene avance)",
}

/** Casilla con la marca de avance al costado, sin correrla del centro de la celda. */
function CasillaConAvance({ avance, ...props }: ComponentProps<typeof Checkbox> & { avance: Avance }) {
  return (
    <span className="relative inline-flex align-middle">
      <Checkbox {...props} />
      {/* Marca con explicación al pasar el mouse (o con el teclado sobre la marca). */}
      {avance === "con-avance" ? (
        <Tooltip content="Ya hay avance cargado acá.">
          <span
            tabIndex={0}
            aria-label="Ya hay avance cargado acá"
            className="focus-ring absolute top-1/2 -right-4 flex size-3 -translate-y-1/2 cursor-help items-center justify-center rounded-full"
          >
            <span className="size-1.5 rounded-full bg-ink-muted" />
          </span>
        </Tooltip>
      ) : avance === "quitado" ? (
        <Tooltip content="Hay avance cargado y lo estás quitando de este local. Al guardar, ese avance deja de contar; si lo volvés a tildar, vuelve a contar.">
          <span
            tabIndex={0}
            aria-label="Hay avance cargado y lo estás quitando"
            className="focus-ring absolute top-1/2 -right-5 flex -translate-y-1/2 cursor-help rounded-box text-fn-caution"
          >
            <Icon icon={TriangleAlert} size="xs" />
          </span>
        </Tooltip>
      ) : null}
    </span>
  )
}

export function CreateProjectUnitTasksStep({
  draft,
  onChange,
  conAvance,
}: Props) {
  const firstFloorWithUnits =
    draft.floors.find((floor) => floor.units.length > 0) ?? draft.floors[0]
  const [floorId, setFloorId] = useState<string | undefined>(firstFloorWithUnits?.id)
  const filaDeNiveles = useElegidoALaVista<HTMLElement>(floorId ?? null)
  const [expandedRubros, setExpandedRubros] = useState<Set<string>>(new Set())

  const exclusions = draft.unitTaskExclusions
  const allFlatRubros = useMemo(() => getAllFlatRubros(draft.groups), [draft.groups])
  // Rubros con al menos una tarea con nombre: los únicos que entran en las casillas de "todos".
  const assignableRubros = useMemo(
    () => allFlatRubros.map(({ rubro }) => rubro).filter((rubro) => getRubroDisabledReason(rubro) === null),
    [allFlatRubros],
  )
  const hasAssignableRubros = assignableRubros.length > 0
  const planillaRef = useRef<HTMLDivElement>(null)
  // Por nivel, cuántos locales se quedaron sin ninguna tarea (para el punto de la pastilla).
  const localesSinTareas = useMemo(() => {
    const tareas = assignableRubros.flatMap((rubro) => getNamedRubroTasks(rubro).map((task) => task.id))
    const porNivel = new Map<string, number>()
    if (tareas.length === 0) return porNivel
    for (const item of draft.floors) {
      const vacios = item.units.filter((unit) => {
        const excluidas = new Set(exclusions[unit.id] ?? [])
        return tareas.every((id) => excluidas.has(id))
      }).length
      if (vacios > 0) porNivel.set(item.id, vacios)
    }
    return porNivel
  }, [assignableRubros, draft.floors, exclusions])

  // Si el nivel elegido ya no existe (lo borraron en Estructura), se vuelve al primero con unidades.
  const floor =
    draft.floors.find((item) => item.id === floorId) ?? firstFloorWithUnits

  // Tareas quitadas por unidad como Set: consultar cada celda no recorre listas.
  const excludedByUnit = useMemo(() => {
    const map = new Map<string, Set<string>>()
    for (const [unitId, taskIds] of Object.entries(exclusions)) {
      map.set(unitId, new Set(taskIds))
    }
    return map
  }, [exclusions])

  // Tareas con avance por unidad, también como Set.
  const avanceByUnit = useMemo(() => {
    const map = new Map<string, Set<string>>()
    for (const [unitId, taskIds] of Object.entries(conAvance ?? {})) {
      if (taskIds.length > 0) map.set(unitId, new Set(taskIds))
    }
    return map
  }, [conAvance])

  // Estado de "todos los rubros" por unidad y de "todos los locales" por rubro, una vez por nivel.
  const { unitStates, rubroRowStates } = useMemo(() => {
    const units = floor?.units ?? []
    const unitStates = new Map<string, CheckboxState>()
    const rubroRowStates = new Map<string, CheckboxState>()
    const unitCounts = new Map<string, { included: number; total: number }>()
    for (const rubro of assignableRubros) {
      const tasks = getNamedRubroTasks(rubro)
      let rubroIncluded = 0
      for (const unit of units) {
        const excluded = excludedByUnit.get(unit.id)
        const counts = unitCounts.get(unit.id) ?? { included: 0, total: 0 }
        for (const task of tasks) {
          counts.total += 1
          if (!excluded?.has(task.id)) {
            counts.included += 1
            rubroIncluded += 1
          }
        }
        unitCounts.set(unit.id, counts)
      }
      rubroRowStates.set(rubro.id, stateFromCounts(rubroIncluded, tasks.length * units.length))
    }
    for (const unit of units) {
      const counts = unitCounts.get(unit.id)
      unitStates.set(unit.id, stateFromCounts(counts?.included ?? 0, counts?.total ?? 0))
    }
    return { unitStates, rubroRowStates }
  }, [floor, assignableRubros, excludedByUnit])

  function isIncluded(unitId: string, taskId: string) {
    return !excludedByUnit.get(unitId)?.has(taskId)
  }

  function getRubroState(unitId: string, rubro: RubroItemDraft): CheckboxState {
    const tasks = getNamedRubroTasks(rubro)
    if (tasks.length === 0) return "unchecked"
    const includedCount = tasks.filter((task) => isIncluded(unitId, task.id)).length
    if (includedCount === tasks.length) return "checked"
    if (includedCount === 0) return "unchecked"
    return "indeterminate"
  }

  function getTaskAvance(unitId: string, taskId: string): Avance {
    if (!avanceByUnit.get(unitId)?.has(taskId)) return "ninguno"
    return isIncluded(unitId, taskId) ? "con-avance" : "quitado"
  }

  // Rubro con avance: alguna tarea lo tiene. Se marca fuerte si alguna con avance quedó quitada.
  function getRubroAvance(unitId: string, rubro: RubroItemDraft): Avance {
    const avance = avanceByUnit.get(unitId)
    if (!avance) return "ninguno"
    let result: Avance = "ninguno"
    for (const task of getNamedRubroTasks(rubro)) {
      if (!avance.has(task.id)) continue
      if (!isIncluded(unitId, task.id)) return "quitado"
      result = "con-avance"
    }
    return result
  }

  // Todos los rubros asignables en una unidad.
  function toggleUnit(unitId: string, include: boolean) {
    let result = exclusions
    for (const rubro of assignableRubros) {
      result = applyRubroToggle(result, unitId, rubro, include)
    }
    onChange({ unitTaskExclusions: result })
  }

  // Un rubro en todos los locales del nivel.
  function toggleRubroInFloor(units: StructureUnitDraft[], rubro: RubroItemDraft, include: boolean) {
    let result = exclusions
    for (const unit of units) {
      result = applyRubroToggle(result, unit.id, rubro, include)
    }
    onChange({ unitTaskExclusions: result })
  }

  // Una tarea en todos los locales del nivel.
  function toggleTaskInFloor(units: StructureUnitDraft[], taskId: string, include: boolean) {
    let result = exclusions
    for (const unit of units) {
      result = applyTaskToggle(result, unit.id, taskId, include)
    }
    onChange({ unitTaskExclusions: result })
  }

  function toggleExpanded(rubroId: string) {
    setExpandedRubros((prev) => {
      const next = new Set(prev)
      if (next.has(rubroId)) next.delete(rubroId)
      else next.add(rubroId)
      return next
    })
  }

  // En pantalla, del nivel más alto al más bajo (como el edificio).
  const niveles = [...draft.floors].reverse()
  const habilitados = niveles.filter((item) => getFloorDisabledReason(item) === null)
  const posicion = floor ? habilitados.findIndex((item) => item.id === floor.id) : -1
  const anterior = posicion > 0 ? habilitados[posicion - 1] : null
  const siguiente = posicion >= 0 && posicion < habilitados.length - 1 ? habilitados[posicion + 1] : null
  const irANivel = (id: string) => {
    setFloorId(id)
    planillaRef.current?.scrollTo({ top: 0 })
    planillaRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }

  if (!floor) {
    return (
      <p className="text-body text-ink-muted">
        No hay niveles definidos. Agregá niveles en el paso de estructura.
      </p>
    )
  }

  const floorDisabledReason = getFloorDisabledReason(floor)

  return (
    <div className="flex flex-col gap-group">
      <div className="flex flex-col gap-snug">
        {/* Los niveles como pastillas, del más alto al más bajo: un clic para cambiar. */}
        <nav ref={filaDeNiveles} aria-label="Niveles" className="relative flex gap-compact overflow-x-auto pb-related">
          {niveles.map((item) => {
            const reason = getFloorDisabledReason(item)
            const elegido = item.id === floor.id
            const sinTareas = localesSinTareas.get(item.id) ?? 0
            return (
              <button
                key={item.id}
                type="button"
                disabled={reason !== null}
                aria-current={elegido ? "true" : undefined}
                title={reason ? `${item.name} (${reason})` : item.name}
                onClick={() => setFloorId(item.id)}
                className={cn(
                  "focus-ring motion-color flex min-h-control min-w-16 shrink-0 cursor-pointer items-center justify-center gap-compact rounded-pill border px-snug py-related text-label sm:min-h-0 sm:min-w-0 disabled:cursor-not-allowed disabled:opacity-50",
                  elegido
                    ? "border-action bg-action-soft text-action-text"
                    : "border-line bg-canvas-raised hover:border-line-strong",
                )}
              >
                <span className="tabular-nums">{item.identifier.trim() || item.name || "—"}</span>
                <span className="text-meta tabular-nums text-ink-muted">{item.units.length}</span>
                {sinTareas > 0 ? (
                  <span className="size-2 rounded-full bg-fn-caution-solid">
                    <span className="sr-only">
                      , {sinTareas} {sinTareas === 1 ? "local sin tareas" : "locales sin tareas"}
                    </span>
                  </span>
                ) : null}
              </button>
            )
          })}
        </nav>
        <p className="max-w-reading text-body text-ink-muted">
          {hasAssignableRubros
            ? "Todos los rubros y tareas vienen asignados a todos los locales. Destildá lo que no le corresponda a cada uno; abrí un rubro para ajustar sus tareas."
            : "Completá la estructura del edificio y definí rubros con tareas para poder asignarlos por local."}
        </p>
      </div>

      {floorDisabledReason ? (
        <p className="text-body text-ink-muted">
          {floor.name} está {floorDisabledReason}. Agregalas en el paso de estructura.
        </p>
      ) : allFlatRubros.length === 0 ? (
        <p className="text-body text-ink-muted">
          No hay rubros definidos. Agregalos en el paso de rubros y tareas.
        </p>
      ) : (
        // Matriz rubro × unidad (como una planilla): todo el nivel de un vistazo.
        // En pantallas angostas se desplaza de costado con la columna de rubros fija.
        <div
          role="region"
          aria-label={`Rubros por local de ${floor.name}`}
          tabIndex={0}
          ref={planillaRef}
          // Se desplaza adentro (de costado y hacia abajo) para que los nombres de los locales y
          // la columna de rubros queden fijos, como en una hoja de cálculo.
          className="relative focus-ring max-h-[70dvh] scroll-mt-block overflow-auto rounded-control border border-line"
        >
          {/* La columna de rubros mide siempre lo mismo; las unidades se reparten el resto. Con
              muchas unidades (menos de 5rem cada una) la planilla se desplaza de costado. */}
          <table
            className="w-full min-w-[calc(16rem+var(--unidades)*5rem)] table-fixed border-collapse text-body sm:min-w-[calc(24rem+var(--unidades)*5rem)]"
            style={{ "--unidades": floor.units.length } as CSSProperties}
          >
            <caption className="sr-only">Rubros por local de {floor.name}</caption>
            <colgroup>
              <col className="w-48 sm:w-80" />
              <col className="w-16" />
              {floor.units.map((unit) => (
                <col key={unit.id} />
              ))}
            </colgroup>
            <thead className="sticky top-0 z-(--z-sticky) text-meta text-ink-muted shadow-[0_1px_0_var(--color-line)]">
              <tr className="bg-canvas-sunken">
                <th
                  scope="col"
                  className={cn(stickyCell, "bg-canvas-sunken font-medium")}
                >
                  Rubro
                </th>
                <th scope="col" className={cn(allCell, "font-medium")}>
                  Todas
                </th>
                {floor.units.map((unit) => {
                  const unitState = unitStates.get(unit.id) ?? "unchecked"
                  const unitName = unit.code.trim() || unit.type
                  return (
                    <th
                      key={unit.id}
                      scope="col"
                      title={getUnitLabel(unit)}
                      className={cn(unitCell, "font-medium")}
                    >
                      <span className="flex flex-col items-center gap-compact">
                        <span className="w-full truncate whitespace-nowrap">{unitName}</span>
                        {/* Todos los rubros en este local. */}
                        <Checkbox
                          aria-label={`Todos los rubros en ${unitName}`}
                          checked={hasAssignableRubros ? toCheckedValue(unitState) : false}
                          disabled={!hasAssignableRubros}
                          onCheckedChange={() => toggleUnit(unit.id, unitState !== "checked")}
                        />
                      </span>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {allFlatRubros.map(({ rubro, groupNumber, rubroNumber }) => {
                const rubroDisabledReason = getRubroDisabledReason(rubro)
                const rubroDisabled = rubroDisabledReason !== null
                const expanded = !rubroDisabled && expandedRubros.has(rubro.id)
                const prefix = `${groupNumber}.${rubroNumber}`
                const rubroRowState = rubroRowStates.get(rubro.id) ?? "unchecked"

                return (
                  <Fragment key={rubro.id}>
                    <tr className={cn("border-t border-line", rubroDisabled && "opacity-50")}>
                      <th scope="row" className={cn(stickyCell, "font-regular")}>
                        <button
                          type="button"
                          aria-expanded={rubroDisabled ? undefined : expanded}
                          disabled={rubroDisabled}
                          onClick={() => toggleExpanded(rubro.id)}
                          className={cn(
                            "focus-ring flex min-h-8 w-full cursor-pointer items-center gap-compact rounded-box text-left",
                            rubroDisabled && "cursor-not-allowed",
                          )}
                        >
                          <Icon
                            icon={ChevronDown}
                            size="xs"
                            className={cn(
                              "shrink-0 text-ink-muted transition-transform",
                              !expanded && "-rotate-90",
                            )}
                          />
                          <span className="min-w-0">
                            <span className="text-ink-muted">{prefix}.</span> {rubro.name}
                            {rubroDisabledReason ? (
                              <span className="text-meta text-ink-muted">{` (${rubroDisabledReason})`}</span>
                            ) : null}
                          </span>
                        </button>
                      </th>
                      <td className={allCell}>
                        <Checkbox
                          aria-label={`${rubro.name} en todos los locales de ${floor.name}`}
                          checked={rubroDisabled ? false : toCheckedValue(rubroRowState)}
                          disabled={rubroDisabled}
                          onCheckedChange={() =>
                            toggleRubroInFloor(floor.units, rubro, rubroRowState !== "checked")
                          }
                        />
                      </td>
                      {floor.units.map((unit) => {
                        const state = getRubroState(unit.id, rubro)
                        const avance = rubroDisabled ? "ninguno" : getRubroAvance(unit.id, rubro)
                        return (
                          <td key={unit.id} className={unitCell}>
                            <CasillaConAvance
                              avance={avance}
                              aria-label={`${rubro.name} en ${getUnitLabel(unit)}${avanceLabel[avance]}`}
                              checked={rubroDisabled ? false : toCheckedValue(state)}
                              disabled={rubroDisabled}
                              onCheckedChange={() =>
                                onChange({
                                  unitTaskExclusions: applyRubroToggle(
                                    exclusions,
                                    unit.id,
                                    rubro,
                                    state !== "checked",
                                  ),
                                })
                              }
                            />
                          </td>
                        )
                      })}
                    </tr>

                    {/* Tareas del rubro abierto: misma grilla, una fila por tarea. */}
                    {expanded
                      ? rubro.tasks.map((task, taskIndex) => {
                          if (!task.name.trim()) return null
                          let includedUnits = 0
                          for (const unit of floor.units) {
                            if (isIncluded(unit.id, task.id)) includedUnits += 1
                          }
                          const taskRowState = stateFromCounts(includedUnits, floor.units.length)
                          return (
                            <tr
                              key={task.id}
                              className="border-t border-line bg-canvas-sunken"
                            >
                              <th
                                scope="row"
                                className={cn(stickyCell, "bg-canvas-sunken pl-10 font-regular text-ink-muted")}
                              >
                                {prefix}.{taskIndex + 1}. {task.name}
                              </th>
                              <td className={allCell}>
                                <Checkbox
                                  aria-label={`${task.name} (${rubro.name}) en todos los locales de ${floor.name}`}
                                  checked={toCheckedValue(taskRowState)}
                                  onCheckedChange={() =>
                                    toggleTaskInFloor(floor.units, task.id, taskRowState !== "checked")
                                  }
                                />
                              </td>
                              {floor.units.map((unit) => {
                                const included = isIncluded(unit.id, task.id)
                                const avance = getTaskAvance(unit.id, task.id)
                                return (
                                  <td key={unit.id} className={unitCell}>
                                    <CasillaConAvance
                                      avance={avance}
                                      aria-label={`${task.name} (${rubro.name}) en ${getUnitLabel(unit)}${avanceLabel[avance]}`}
                                      checked={included}
                                      onCheckedChange={() =>
                                        onChange({
                                          unitTaskExclusions: applyTaskToggle(
                                            exclusions,
                                            unit.id,
                                            task.id,
                                            !included,
                                          ),
                                        })
                                      }
                                    />
                                  </td>
                                )
                              })}
                            </tr>
                          )
                        })
                      : null}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Piso por piso, sin volver arriba. */}
      {anterior || siguiente ? (
        <div className="flex items-center justify-between gap-snug">
          {anterior ? (
            <Button variant="ghost" size="compact" onClick={() => irANivel(anterior.id)}>
              <Icon icon={ArrowLeft} /> {nombreCorto(anterior)}
            </Button>
          ) : (
            <span />
          )}
          {siguiente ? (
            <Button variant="ghost" size="compact" onClick={() => irANivel(siguiente.id)}>
              {nombreCorto(siguiente)} <Icon icon={ArrowRight} />
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function nombreCorto(floor: CreateProjectDraft["floors"][number]) {
  const id = floor.identifier.trim()
  const nombre = floor.name.trim()
  return id && nombre ? `${id} · ${nombre}` : id || nombre || "Nivel"
}
