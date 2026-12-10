"use client"

/* Los rubros agrupados, a la izquierda: se elige uno con un clic y se ordenan arrastrando
   dentro de su grupo. Cada grupo tiene su «⋯» para renombrarlo o eliminarlo. */

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { GripVertical, MoreHorizontal, SquarePen, Trash2 } from "lucide-react"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { cn } from "@/library/lib/cn"
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/library/molecules/menu/Menu"
import type { RubroGroupDraft, RubroItemDraft } from "@/lib/projects/createProjectDraft"
import { newItemHighlightClass } from "@/components/projects/new/useNewItemHighlight"
import { NombreEnEdicion } from "@/components/projects/new/steps/rubros/PiezasDeRubros"

type Props = {
  groups: RubroGroupDraft[]
  selectedRubroId: string | null
  onSelect: (groupId: string, rubroId: string) => void
  onReorder: (groupId: string, rubros: RubroItemDraft[]) => void
  /** La incidencia que se muestra al costado («12 %»). */
  incidencia: (rubro: RubroItemDraft) => string
  conAviso: (rubro: RubroItemDraft) => boolean
  isHighlighted: (id: string) => boolean
  renombrandoGrupoId: string | null
  onRenombrarGrupo: (groupId: string | null) => void
  onGuardarNombreDeGrupo: (groupId: string, nombre: string) => void
  onEliminarGrupo: (groupId: string) => void
  nombreEnEdicion: string
  onNombreEnEdicionChange: (nombre: string) => void
}

export function ListaDeRubros(props: Props) {
  const { groups } = props
  return (
    <nav
      aria-label="Rubros por grupo"
      className="flex max-h-80 flex-col gap-group overflow-y-auto @3xl:max-h-none @3xl:overflow-visible"
    >
      {groups.map((group, groupIndex) => (
        <Grupo key={group.id} group={group} numero={groupIndex + 1} {...props} />
      ))}
    </nav>
  )
}

function Grupo({
  group,
  numero,
  selectedRubroId,
  onSelect,
  onReorder,
  incidencia,
  conAviso,
  isHighlighted,
  renombrandoGrupoId,
  onRenombrarGrupo,
  onGuardarNombreDeGrupo,
  onEliminarGrupo,
  nombreEnEdicion,
  onNombreEnEdicionChange,
}: Props & { group: RubroGroupDraft; numero: number }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const nombre = group.name.trim() || "Grupo sin nombre"

  const alSoltar = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const desde = group.rubros.findIndex((rubro) => rubro.id === active.id)
    const hasta = group.rubros.findIndex((rubro) => rubro.id === over.id)
    if (desde < 0 || hasta < 0) return
    onReorder(group.id, arrayMove(group.rubros, desde, hasta))
  }

  return (
    <section
      aria-label={nombre}
      data-new-item-id={group.id}
      className={cn("flex flex-col gap-related rounded-control", newItemHighlightClass(isHighlighted(group.id)))}
    >
      <header className="flex min-h-control-compact items-center gap-compact pl-related">
        {renombrandoGrupoId === group.id ? (
          <NombreEnEdicion
            value={nombreEnEdicion}
            onChange={onNombreEnEdicionChange}
            onSave={() => onGuardarNombreDeGrupo(group.id, nombreEnEdicion)}
            onCancel={() => onRenombrarGrupo(null)}
            label="Nombre del grupo"
          />
        ) : (
          <>
            <p className="min-w-0 flex-1 truncate text-meta font-medium text-ink-muted">
              <span className="tabular-nums">{numero}.</span> {nombre}
            </p>
            <Menu>
              <MenuTrigger asChild>
                <IconButton icon={MoreHorizontal} label={`Más acciones del grupo ${nombre}`} size="compact" />
              </MenuTrigger>
              <MenuContent>
                <MenuItem icon={SquarePen} onSelect={() => onRenombrarGrupo(group.id)}>
                  Renombrar grupo
                </MenuItem>
                <MenuItem icon={Trash2} tone="danger" onSelect={() => onEliminarGrupo(group.id)}>
                  Eliminar grupo
                </MenuItem>
              </MenuContent>
            </Menu>
          </>
        )}
      </header>

      {group.rubros.length === 0 ? (
        <p className="pl-related text-meta text-ink-subtle">Sin rubros todavía.</p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={alSoltar}>
          <SortableContext items={group.rubros.map((rubro) => rubro.id)} strategy={verticalListSortingStrategy}>
            <ol className="flex flex-col gap-related">
              {group.rubros.map((rubro, rubroIndex) => (
                <Rubro
                  key={rubro.id}
                  rubro={rubro}
                  numero={`${numero}.${rubroIndex + 1}`}
                  elegido={rubro.id === selectedRubroId}
                  incidencia={incidencia(rubro)}
                  conAviso={conAviso(rubro)}
                  resaltado={isHighlighted(rubro.id)}
                  onSelect={() => onSelect(group.id, rubro.id)}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
    </section>
  )
}

function Rubro({
  rubro,
  numero,
  elegido,
  incidencia,
  conAviso,
  resaltado,
  onSelect,
}: {
  rubro: RubroItemDraft
  numero: string
  elegido: boolean
  incidencia: string
  conAviso: boolean
  resaltado: boolean
  onSelect: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: rubro.id })
  const nombre = rubro.name.trim() || "Rubro sin nombre"

  return (
    <li
      ref={setNodeRef}
      data-new-item-id={rubro.id}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "relative flex items-center rounded-control border motion-color",
        elegido ? "border-action bg-action-soft" : "border-line bg-canvas-raised hover:border-line-strong",
        isDragging && "z-10 shadow-overlay",
        newItemHighlightClass(resaltado),
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Mover ${nombre}. Con el teclado: espacio para tomarlo, flechas para moverlo y espacio para soltarlo.`}
        className="focus-ring grid w-7 shrink-0 cursor-grab touch-none place-items-center self-stretch rounded-l-control text-ink-subtle hover:text-ink active:cursor-grabbing"
      >
        <Icon icon={GripVertical} size="sm" />
      </button>
      <button
        type="button"
        onClick={onSelect}
        aria-current={elegido ? "true" : undefined}
        className="focus-ring flex min-w-0 flex-1 cursor-pointer items-center gap-compact rounded-control py-related pr-snug text-left"
      >
        <span className="shrink-0 text-meta tabular-nums text-ink-muted">{numero}</span>
        <span className={cn("min-w-0 flex-1 truncate text-body", elegido && "text-action-text")}>{nombre}</span>
        <span className="shrink-0 text-meta tabular-nums text-ink-muted">{incidencia}</span>
        {conAviso ? (
          <span className="size-2 shrink-0 rounded-full bg-fn-caution-solid">
            <span className="sr-only">, tiene algo para revisar</span>
          </span>
        ) : null}
      </button>
    </li>
  )
}
