"use client"

/* Paso de rubros y tareas (lo usan Crear obra y Configuración), con el mismo armado que
   Estructura: a la izquierda los rubros agrupados; a la derecha el rubro elegido, con su
   incidencia y sus tareas. La otra vista, «Reparto del avance», muestra todas las
   incidencias juntas para ajustarlas de corrido. */

import { useState } from "react"
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { FolderInput, FolderPlus, Layers, MoreHorizontal, Plus, SquarePen, Trash2 } from "lucide-react"
import { Button } from "@/library/atoms/button/Button"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { Link } from "@/library/atoms/link/Link"
import { formatPercent } from "@/library/foundations/format/format"
import { ConfirmDialog } from "@/library/molecules/confirm-dialog/ConfirmDialog"
import { Dialog, DialogContent } from "@/library/molecules/dialog/Dialog"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/library/molecules/menu/Menu"
import { Notice } from "@/library/molecules/notice/Notice"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import {
  createDefaultRubroItem,
  createDefaultRubroTask,
  createRubroGroup,
  type CreateProjectDraft,
  type RubroGroupDraft,
  type RubroItemDraft,
  type RubroTaskDraft,
} from "@/lib/projects/createProjectDraft"
import {
  getAllRubrosFromGroups,
  getManualRubroWeightTotal,
  isManualRubroWeightOverLimit,
  isRubroWeightAuto,
  resolveRubroEffectiveWeights,
  rubroDraftToWeightInput,
} from "@/lib/projects/rubroWeights"
import { useNewItemHighlight } from "@/components/projects/new/useNewItemHighlight"
import { IncidenciaDelRubro } from "@/components/projects/new/steps/rubros/IncidenciaDelRubro"
import { ListaDeRubros } from "@/components/projects/new/steps/rubros/ListaDeRubros"
import { FilaDeTarea, NombreEnEdicion, plural } from "@/components/projects/new/steps/rubros/PiezasDeRubros"
import { RepartoDelAvance } from "@/components/projects/new/steps/rubros/RepartoDelAvance"

const RUBRO_STRUCTURE_DELETE_CONFIRM = {
  title: "Confirmar cambios",
  description: "Los cambios se verán reflejados en todos los locales. ¿Deseás continuar?",
  confirmLabel: "Confirmar",
} as const

type VistaDeRubros = "rubros" | "reparto"

type PendingRubroStructureDelete =
  | { kind: "group"; groupId: string }
  | { kind: "rubro"; groupId: string; rubroId: string }
  | { kind: "task"; groupId: string; rubroId: string; taskId: string }

type CreateProjectTasksStepProps = {
  draft: CreateProjectDraft
  onChange: (patch: Partial<CreateProjectDraft>) => void
}

export function CreateProjectTasksStep({ draft, onChange }: CreateProjectTasksStepProps) {
  const { markAsNew, isHighlighted } = useNewItemHighlight()
  const [vista, setVista] = useState<VistaDeRubros>("rubros")
  const [selected, setSelected] = useState<{ groupId: string; rubroId: string } | null>(null)
  // Lo que se está renombrando: un grupo, el rubro elegido o una tarea (por su id).
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState("")
  const [progressHelpOpen, setProgressHelpOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<PendingRubroStructureDelete | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const allRubros = getAllRubrosFromGroups(draft.groups)
  const manualWeightOverLimit = isManualRubroWeightOverLimit(allRubros)
  const totalTareas = allRubros.reduce((suma, rubro) => suma + rubro.tasks.length, 0)
  // Cuánto pesa cada rubro (fijo o repartido).
  const pesos = resolveRubroEffectiveWeights(allRubros.map(rubroDraftToWeightInput))

  // El rubro elegido; si ya no existe (se borró), el primero que haya.
  const primerRubro = (() => {
    for (const group of draft.groups) {
      if (group.rubros[0]) return { groupId: group.id, rubroId: group.rubros[0].id }
    }
    return null
  })()
  const actual =
    selected &&
    draft.groups.some(
      (group) => group.id === selected.groupId && group.rubros.some((rubro) => rubro.id === selected.rubroId),
    )
      ? selected
      : primerRubro
  const groupIndex = actual ? draft.groups.findIndex((group) => group.id === actual.groupId) : -1
  const group = groupIndex >= 0 ? draft.groups[groupIndex] : null
  const rubroIndex = group && actual ? group.rubros.findIndex((rubro) => rubro.id === actual.rubroId) : -1
  const rubro = group && rubroIndex >= 0 ? group.rubros[rubroIndex] : null
  const nombreRubro = rubro ? rubro.name.trim() || "Rubro sin nombre" : ""
  const numeroRubro = `${groupIndex + 1}.${rubroIndex + 1}`

  const conAviso = (item: RubroItemDraft) =>
    item.tasks.length === 0 || (manualWeightOverLimit && !isRubroWeightAuto(item))

  /* ---------------------------------------------------------------- Cambios */

  // Al tocar los rubros de un grupo, deja de usar los conteos de la plantilla.
  const sinSemilla: Partial<RubroGroupDraft> = { seedRubrosCount: undefined, seedTasksCount: undefined }

  const updateGroup = (groupId: string, patch: Partial<RubroGroupDraft>) => {
    onChange({ groups: draft.groups.map((item) => (item.id === groupId ? { ...item, ...patch } : item)) })
  }

  const updateRubro = (groupId: string, rubroId: string, patch: Partial<RubroItemDraft>) => {
    const target = draft.groups.find((item) => item.id === groupId)
    if (!target) return
    updateGroup(groupId, {
      rubros: target.rubros.map((item) => (item.id === rubroId ? { ...item, ...patch } : item)),
      ...sinSemilla,
    })
  }

  const updateTasks = (groupId: string, rubroId: string, tasks: RubroTaskDraft[]) =>
    updateRubro(groupId, rubroId, { tasks })

  const empezarARenombrar = (id: string, nombre: string) => {
    setEditingId(id)
    setEditingName(nombre)
  }
  const dejarDeRenombrar = () => {
    setEditingId(null)
    setEditingName("")
  }

  const addGroup = () => {
    const nuevo = createRubroGroup("Nuevo grupo")
    onChange({ groups: [...draft.groups, nuevo] })
    markAsNew(nuevo.id)
    empezarARenombrar(nuevo.id, nuevo.name)
  }

  const addRubro = () => {
    const destino = group ?? draft.groups[draft.groups.length - 1]
    if (!destino) return
    const nuevo = createDefaultRubroItem()
    nuevo.name = "Nuevo rubro"
    updateGroup(destino.id, { rubros: [...destino.rubros, nuevo], ...sinSemilla })
    setSelected({ groupId: destino.id, rubroId: nuevo.id })
    setVista("rubros")
    markAsNew(nuevo.id)
    empezarARenombrar(`rubro-${nuevo.id}`, nuevo.name)
  }

  const addTask = () => {
    if (!group || !rubro) return
    const nueva = createDefaultRubroTask()
    nueva.name = "Nueva tarea"
    updateTasks(group.id, rubro.id, [...rubro.tasks, nueva])
    markAsNew(nueva.id)
    empezarARenombrar(nueva.id, nueva.name)
  }

  const moverRubroAGrupo = (destinoId: string) => {
    if (!group || !rubro || destinoId === group.id) return
    onChange({
      groups: draft.groups.map((item) => {
        if (item.id === group.id) return { ...item, rubros: item.rubros.filter((r) => r.id !== rubro.id), ...sinSemilla }
        if (item.id === destinoId) return { ...item, rubros: [...item.rubros, rubro], ...sinSemilla }
        return item
      }),
    })
    setSelected({ groupId: destinoId, rubroId: rubro.id })
  }

  // Grupos reordenados o rubros movidos (dentro de su grupo o a otro), desde la lista.
  const reordenarGrupos = (nuevos: RubroGroupDraft[]) => {
    const rubrosDe = (item: RubroGroupDraft) => item.rubros.map((r) => r.id).join("|")
    const antes = new Map(draft.groups.map((item) => [item.id, rubrosDe(item)]))
    onChange({
      groups: nuevos.map((item) => (antes.get(item.id) === rubrosDe(item) ? item : { ...item, ...sinSemilla })),
    })
    if (rubro) {
      const nuevoGrupo = nuevos.find((item) => item.rubros.some((r) => r.id === rubro.id))
      if (nuevoGrupo && nuevoGrupo.id !== group?.id) setSelected({ groupId: nuevoGrupo.id, rubroId: rubro.id })
    }
  }

  const reordenarTareas = ({ active, over }: DragEndEvent) => {
    if (!group || !rubro || !over || active.id === over.id) return
    const desde = rubro.tasks.findIndex((task) => task.id === active.id)
    const hasta = rubro.tasks.findIndex((task) => task.id === over.id)
    if (desde < 0 || hasta < 0) return
    updateTasks(group.id, rubro.id, arrayMove(rubro.tasks, desde, hasta))
  }

  const handleConfirmDelete = () => {
    if (!pendingDelete) return
    dejarDeRenombrar()
    const target = draft.groups.find((item) => item.id === pendingDelete.groupId)
    if (pendingDelete.kind === "group") {
      onChange({ groups: draft.groups.filter((item) => item.id !== pendingDelete.groupId) })
    } else if (target && pendingDelete.kind === "rubro") {
      updateGroup(target.id, {
        rubros: target.rubros.filter((item) => item.id !== pendingDelete.rubroId),
        ...sinSemilla,
      })
    } else if (target && pendingDelete.kind === "task") {
      const delRubro = target.rubros.find((item) => item.id === pendingDelete.rubroId)
      if (delRubro) {
        updateTasks(
          target.id,
          delRubro.id,
          delRubro.tasks.filter((task) => task.id !== pendingDelete.taskId),
        )
      }
    }
    setPendingDelete(null)
  }

  const irAlRubro = (groupId: string, rubroId: string) => {
    setSelected({ groupId, rubroId })
    setVista("rubros")
  }

  /* ---------------------------------------------------------------- Pantalla */

  return (
    <div className="flex flex-col gap-group">
      {draft.workStage === "in_execution" ? (
        <Notice tone="info">
          No te preocupes por el estado de avance actual. En un siguiente paso vas a poder indicar qué rubros ya
          están completados o en proceso.
        </Notice>
      ) : null}

      {manualWeightOverLimit ? (
        <Notice tone="danger" title="La suma de los porcentajes fijos supera el 100%">
          Hoy suman {formatPercent(getManualRubroWeightTotal(allRubros), 1)}. Bajá alguno para que el total no
          pase del 100%.
        </Notice>
      ) : null}

      {draft.groups.length === 0 ? (
        <EmptyState
          icon={Layers}
          size="compact"
          title="Todavía no hay rubros"
          description="Creá un grupo (por ejemplo, «Obra gruesa») y sumale sus rubros y tareas."
          action={
            <Button onClick={addGroup}>
              <Icon icon={FolderPlus} /> Agregar grupo
            </Button>
          }
          className="rounded-control border border-dashed border-line-strong"
        />
      ) : (
        <div className="@container">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-block @3xl:grid-cols-[22rem_minmax(0,1fr)]">
            {/* Izquierda: cómo verlo, los rubros agrupados y los totales. */}
            <div className="flex min-w-0 flex-col gap-group">
              <Segmented
                label="Cómo ver los rubros"
                size="compact"
                value={vista}
                onValueChange={(valor) => setVista(valor as VistaDeRubros)}
                options={[
                  { value: "rubros", label: "Por rubro" },
                  { value: "reparto", label: "Reparto del avance" },
                ]}
                className="w-full [&>button]:flex-1"
              />
              {/* Arriba, para no tener que bajar hasta el final cuando la lista crece. */}
              <div className="grid grid-cols-2 gap-compact">
                <BotonPunteado onClick={addRubro} disabled={draft.groups.length === 0}>
                  <Icon icon={Plus} size="sm" /> Rubro
                </BotonPunteado>
                <BotonPunteado onClick={addGroup}>
                  <Icon icon={FolderPlus} size="sm" /> Grupo
                </BotonPunteado>
              </div>
              <ListaDeRubros
                groups={draft.groups}
                selectedRubroId={vista === "rubros" ? (rubro?.id ?? null) : null}
                onSelect={irAlRubro}
                onReorder={reordenarGrupos}
                incidencia={(item) => formatPercent(pesos.get(item.id) ?? 0, 1)}
                conAviso={conAviso}
                isHighlighted={isHighlighted}
                renombrandoGrupoId={draft.groups.some((item) => item.id === editingId) ? editingId : null}
                onRenombrarGrupo={(groupId) => {
                  const target = draft.groups.find((item) => item.id === groupId)
                  if (target) empezarARenombrar(target.id, target.name)
                  else dejarDeRenombrar()
                }}
                onGuardarNombreDeGrupo={(groupId, nombre) => {
                  if (nombre.trim()) updateGroup(groupId, { name: nombre.trim() })
                  dejarDeRenombrar()
                }}
                onEliminarGrupo={(groupId) => setPendingDelete({ kind: "group", groupId })}
                nombreEnEdicion={editingName}
                onNombreEnEdicionChange={setEditingName}
              />
              <p className="px-related text-meta text-ink-muted">
                {plural(allRubros.length, "rubro", "rubros")} · {plural(totalTareas, "tarea", "tareas")}
              </p>
            </div>

            {/* Derecha: el rubro elegido, o el reparto de todos. */}
            {vista === "reparto" ? (
              <section aria-label="Reparto del avance" className="flex min-w-0 flex-col gap-group">
                <header className="flex box-content h-control items-center gap-snug border-b border-line pb-snug">
                  <h3 className="flex-1 text-heading">Reparto del avance</h3>
                  <Link asChild>
                    <button type="button" className="cursor-pointer text-label" onClick={() => setProgressHelpOpen(true)}>
                      ¿Cómo se calcula?
                    </button>
                  </Link>
                </header>
                <RepartoDelAvance groups={draft.groups} rubros={allRubros} />
                {/* Una sola lista: cada grupo con su total y sus rubros. */}
                <div className="overflow-hidden rounded-control border border-line">
                  {draft.groups.map((item, index) => {
                    const totalDelGrupo = item.rubros.reduce((suma, r) => suma + (pesos.get(r.id) ?? 0), 0)
                    return (
                      <section key={item.id} aria-label={item.name.trim() || "Grupo sin nombre"}>
                        <header className="flex items-center gap-snug border-b border-line bg-canvas-sunken px-snug py-compact">
                          <p className="min-w-0 flex-1 truncate text-meta font-medium text-ink-muted">
                            {index + 1}. {item.name.trim() || "Grupo sin nombre"}
                          </p>
                          <p className="text-meta tabular-nums text-ink-muted">{formatPercent(totalDelGrupo, 1)}</p>
                        </header>
                        <ul className="divide-y divide-line">
                          {item.rubros.length === 0 ? (
                            <li className="px-snug py-snug text-meta text-ink-subtle">Sin rubros todavía.</li>
                          ) : null}
                          {item.rubros.map((itemRubro, itemIndex) => {
                            const nombre = itemRubro.name.trim() || "Rubro sin nombre"
                            return (
                              <li
                                key={itemRubro.id}
                                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-group gap-y-related px-snug py-related"
                              >
                                <button
                                  type="button"
                                  onClick={() => irAlRubro(item.id, itemRubro.id)}
                                  className="focus-ring flex min-w-0 cursor-pointer items-center gap-compact rounded-compact text-left hover:text-action-text"
                                >
                                  <span className="w-8 shrink-0 text-meta tabular-nums text-ink-muted">
                                    {index + 1}.{itemIndex + 1}
                                  </span>
                                  <span className="min-w-0 truncate text-body">{nombre}</span>
                                </button>
                                <IncidenciaDelRubro
                                  compacta
                                  rubro={itemRubro}
                                  nombre={nombre}
                                  rubros={allRubros}
                                  conError={manualWeightOverLimit && !isRubroWeightAuto(itemRubro)}
                                  onChange={(weightPercent) => updateRubro(item.id, itemRubro.id, { weightPercent })}
                                />
                              </li>
                            )
                          })}
                        </ul>
                      </section>
                    )
                  })}
                </div>
              </section>
            ) : group && rubro ? (
              <section aria-label={nombreRubro} className="flex min-w-0 flex-col gap-block">
                {/* El título arriba, unido al botón de acciones por la línea de abajo. */}
                <header className="flex box-content h-control items-center gap-snug border-b border-line pb-snug">
                  {editingId === `rubro-${rubro.id}` ? (
                    <NombreEnEdicion
                      value={editingName}
                      onChange={setEditingName}
                      onSave={() => {
                        if (editingName.trim()) updateRubro(group.id, rubro.id, { name: editingName.trim() })
                        dejarDeRenombrar()
                      }}
                      onCancel={dejarDeRenombrar}
                      label="Nombre del rubro"
                    />
                  ) : (
                    <>
                      <h3 className="min-w-0 flex-1 truncate text-heading">
                        <span className="mr-compact align-middle font-ui text-body tabular-nums text-ink-muted">{numeroRubro}</span>
                        {nombreRubro}
                      </h3>
                      <Menu>
                        <MenuTrigger asChild>
                          <IconButton icon={MoreHorizontal} label={`Más acciones de ${nombreRubro}`} variant="ghost" />
                        </MenuTrigger>
                        <MenuContent>
                          <MenuItem icon={SquarePen} onSelect={() => empezarARenombrar(`rubro-${rubro.id}`, rubro.name)}>
                            Renombrar rubro
                          </MenuItem>
                          {draft.groups.length > 1 ? (
                            <>
                              <MenuSeparator />
                              <MenuLabel>Mover a</MenuLabel>
                              {draft.groups
                                .filter((item) => item.id !== group.id)
                                .map((item) => (
                                  <MenuItem key={item.id} icon={FolderInput} onSelect={() => moverRubroAGrupo(item.id)}>
                                    {item.name.trim() || "Grupo sin nombre"}
                                  </MenuItem>
                                ))}
                              <MenuSeparator />
                            </>
                          ) : null}
                          <MenuItem
                            icon={Trash2}
                            tone="danger"
                            onSelect={() => setPendingDelete({ kind: "rubro", groupId: group.id, rubroId: rubro.id })}
                          >
                            Eliminar rubro
                          </MenuItem>
                        </MenuContent>
                      </Menu>
                    </>
                  )}
                </header>

                <div className="flex flex-col gap-related">
                  <h4 className="text-label">Incidencia en el avance</h4>
                  <IncidenciaDelRubro
                    key={rubro.id}
                    rubro={rubro}
                    nombre={nombreRubro}
                    rubros={allRubros}
                    conError={manualWeightOverLimit && !isRubroWeightAuto(rubro)}
                    onChange={(weightPercent) => updateRubro(group.id, rubro.id, { weightPercent })}
                  />
                </div>

                <div className="flex flex-col gap-snug">
                  <div className="flex items-center gap-snug">
                    <h4 className="flex-1 text-label">
                      Tareas <span className="text-ink-muted tabular-nums">({rubro.tasks.length})</span>
                    </h4>
                    <Button variant="outline" size="compact" onClick={addTask}>
                      <Icon icon={Plus} /> Agregar tarea
                      <span className="sr-only"> a {nombreRubro}</span>
                    </Button>
                  </div>
                  {rubro.tasks.length === 0 ? (
                    <p className="rounded-control border border-dashed border-line-strong px-group py-block text-center text-body text-ink-muted">
                      Este rubro todavía no tiene tareas. Sin tareas no se puede cargar avance.
                    </p>
                  ) : (
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={reordenarTareas}>
                      <SortableContext items={rubro.tasks.map((task) => task.id)} strategy={verticalListSortingStrategy}>
                        <ul aria-label={`Tareas de ${nombreRubro}`} className="flex flex-col gap-related">
                          {rubro.tasks.map((task, taskIndex) => (
                            <FilaDeTarea
                              key={task.id}
                              task={task}
                              numero={`${numeroRubro}.${taskIndex + 1}`}
                              isEditing={editingId === task.id}
                              editingName={editingName}
                              onStartEditing={() => empezarARenombrar(task.id, task.name)}
                              onSaveEditing={() => {
                                if (editingName.trim()) {
                                  updateTasks(
                                    group.id,
                                    rubro.id,
                                    rubro.tasks.map((item) =>
                                      item.id === task.id ? { ...item, name: editingName.trim() } : item,
                                    ),
                                  )
                                }
                                dejarDeRenombrar()
                              }}
                              onCancelEditing={dejarDeRenombrar}
                              onUpdateName={setEditingName}
                              onRemove={() =>
                                setPendingDelete({ kind: "task", groupId: group.id, rubroId: rubro.id, taskId: task.id })
                              }
                              onChangeSubtasks={(subtasks) =>
                                updateTasks(
                                  group.id,
                                  rubro.id,
                                  rubro.tasks.map((item) => (item.id === task.id ? { ...item, subtasks } : item)),
                                )
                              }
                              isHighlighted={isHighlighted(task.id)}
                            />
                          ))}
                        </ul>
                      </SortableContext>
                    </DndContext>
                  )}
                </div>
              </section>
            ) : (
              <p className="text-body text-ink-muted">Elegí un rubro de la lista o creá uno nuevo.</p>
            )}
          </div>
        </div>
      )}

      <Dialog open={progressHelpOpen} onOpenChange={setProgressHelpOpen}>
        <DialogContent title="Cómo se calcula el avance de la obra" size="wide">
          <div className="flex flex-col gap-snug text-body">
            <p>
              Cada rubro aporta un porcentaje al avance general de la obra. Por defecto, los tres rubros de
              estructura representan el 30% del avance total, ya que suelen concentrar la mayor parte del progreso
              en una obra tradicional. El resto del porcentaje se distribuye automáticamente entre los demás
              rubros.
            </p>
            <p>Podés fijar estos valores si tu proyecto requiere una distribución diferente.</p>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={pendingDelete != null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        title={RUBRO_STRUCTURE_DELETE_CONFIRM.title}
        description={RUBRO_STRUCTURE_DELETE_CONFIRM.description}
        confirmLabel={RUBRO_STRUCTURE_DELETE_CONFIRM.confirmLabel}
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}

function BotonPunteado({
  onClick,
  disabled = false,
  children,
}: {
  onClick: () => void
  disabled?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="focus-ring motion-color flex h-control-compact cursor-pointer items-center justify-center gap-compact rounded-control border border-dashed border-line-strong px-snug text-label text-ink-muted hover:border-action hover:text-action-text disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </button>
  )
}
