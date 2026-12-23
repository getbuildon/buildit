"use client"

/* Los rubros agrupados, a la izquierda: se elige uno con un clic y se ordenan arrastrando.
   Los grupos también se arrastran (desde la manija de su título) y un rubro puede soltarse
   en otro grupo, incluso en uno vacío. Cada grupo tiene su «⋯» para renombrarlo o eliminarlo. */

import { useState } from "react"
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type UniqueIdentifier,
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
  /** Los grupos con el orden nuevo (de grupos, de rubros o con un rubro cambiado de grupo). */
  onReorder: (groups: RubroGroupDraft[]) => void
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

type Arrastrable = { tipo: "grupo" } | { tipo: "rubro"; groupId: string }

const tipoDe = (data: { current?: unknown } | undefined) => (data?.current as Arrastrable | undefined)?.tipo

/* Al arrastrar un grupo, solo cuentan los otros grupos. Al arrastrar un rubro, cuenta el grupo
   que está bajo el puntero: el rubro más cercano dentro de él, o el grupo mismo si está vacío. */
const colision: CollisionDetection = (args) => {
  const grupos = args.droppableContainers.filter((item) => tipoDe(item.data) === "grupo")
  if (tipoDe(args.active.data) === "grupo") return closestCenter({ ...args, droppableContainers: grupos })

  const rubros = args.droppableContainers.filter((item) => tipoDe(item.data) === "rubro")
  const [grupoBajo] = pointerWithin({ ...args, droppableContainers: grupos })
  if (grupoBajo) {
    const suyos = rubros.filter(
      (item) => (item.data.current as Arrastrable | undefined)?.tipo === "rubro" &&
        (item.data.current as { groupId: string }).groupId === grupoBajo.id,
    )
    return suyos.length > 0 ? closestCenter({ ...args, droppableContainers: suyos }) : [grupoBajo]
  }
  return closestCenter({ ...args, droppableContainers: rubros.length > 0 ? rubros : grupos })
}

function grupoDelRubro(groups: RubroGroupDraft[], id: UniqueIdentifier) {
  return groups.find((group) => group.rubros.some((rubro) => rubro.id === id))
}

export function ListaDeRubros(props: Props) {
  const { groups, onReorder } = props
  // Mientras se arrastra un rubro entre grupos, el orden provisorio vive acá.
  const [enArrastre, setEnArrastre] = useState<RubroGroupDraft[] | null>(null)
  const visibles = enArrastre ?? groups

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const alPasarPorEncima = ({ active, over }: DragOverEvent) => {
    if (!over || tipoDe(active.data) !== "rubro") return
    const actuales = enArrastre ?? groups
    const origen = grupoDelRubro(actuales, active.id)
    const destino =
      tipoDe(over.data) === "grupo"
        ? actuales.find((group) => group.id === over.id)
        : grupoDelRubro(actuales, over.id)
    if (!origen || !destino || origen.id === destino.id) return

    const rubro = origen.rubros.find((item) => item.id === active.id)
    if (!rubro) return
    const indiceSobre = destino.rubros.findIndex((item) => item.id === over.id)
    const indice = indiceSobre >= 0 ? indiceSobre : destino.rubros.length
    setEnArrastre(
      actuales.map((group) => {
        if (group.id === origen.id) return { ...group, rubros: group.rubros.filter((item) => item.id !== rubro.id) }
        if (group.id === destino.id) {
          const rubros = [...group.rubros]
          rubros.splice(indice, 0, rubro)
          return { ...group, rubros }
        }
        return group
      }),
    )
  }

  const alSoltar = ({ active, over }: DragEndEvent) => {
    const actuales = enArrastre ?? groups
    setEnArrastre(null)
    let final = actuales

    if (over && active.id !== over.id) {
      if (tipoDe(active.data) === "grupo") {
        const desde = actuales.findIndex((group) => group.id === active.id)
        const hasta = actuales.findIndex((group) => group.id === over.id)
        if (desde >= 0 && hasta >= 0) final = arrayMove(actuales, desde, hasta)
      } else {
        const grupo = grupoDelRubro(actuales, active.id)
        if (grupo) {
          const desde = grupo.rubros.findIndex((item) => item.id === active.id)
          const hasta = grupo.rubros.findIndex((item) => item.id === over.id)
          if (desde >= 0 && hasta >= 0 && desde !== hasta) {
            final = actuales.map((item) =>
              item.id === grupo.id ? { ...item, rubros: arrayMove(item.rubros, desde, hasta) } : item,
            )
          }
        }
      }
    }
    if (final !== groups) onReorder(final)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={colision}
      onDragStart={() => setEnArrastre(null)}
      onDragOver={alPasarPorEncima}
      onDragEnd={alSoltar}
      onDragCancel={() => setEnArrastre(null)}
    >
      <nav
        aria-label="Rubros por grupo"
        className="flex max-h-80 flex-col gap-group overflow-y-auto @3xl:max-h-none @3xl:overflow-visible"
      >
        <SortableContext items={visibles.map((group) => group.id)} strategy={verticalListSortingStrategy}>
          {visibles.map((group, groupIndex) => (
            <Grupo key={group.id} {...props} group={group} numero={groupIndex + 1} />
          ))}
        </SortableContext>
      </nav>
    </DndContext>
  )
}

function Grupo({
  group,
  numero,
  selectedRubroId,
  onSelect,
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
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: group.id, data: { tipo: "grupo" } satisfies Arrastrable })
  const nombre = group.name.trim() || "Grupo sin nombre"

  return (
    <section
      ref={setNodeRef}
      aria-label={nombre}
      data-new-item-id={group.id}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        // El grupo es una tarjeta; sus rubros, tarjetas más chicas adentro.
        "relative flex flex-col gap-snug rounded-surface border border-line bg-canvas-sunken p-compact",
        isDragging && "z-20 shadow-overlay",
        newItemHighlightClass(isHighlighted(group.id)),
      )}
    >
      <header className="flex min-h-control-compact items-center gap-compact">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Mover el grupo ${nombre}. Con el teclado: espacio para tomarlo, flechas para moverlo y espacio para soltarlo.`}
          className="focus-ring grid w-7 shrink-0 cursor-grab touch-none place-items-center self-stretch rounded-control text-ink-subtle hover:text-ink active:cursor-grabbing"
        >
          <Icon icon={GripVertical} size="sm" />
        </button>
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
            <p className="min-w-0 flex-1 truncate text-label text-ink">
              <span className="mr-related tabular-nums text-ink-muted">{numero}.</span>
              {nombre}
            </p>
            <span className="shrink-0 text-meta tabular-nums text-ink-muted">
              {group.rubros.length} {group.rubros.length === 1 ? "rubro" : "rubros"}
            </span>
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

      <SortableContext items={group.rubros.map((rubro) => rubro.id)} strategy={verticalListSortingStrategy}>
        {group.rubros.length === 0 ? (
          <p className="rounded-control border border-dashed border-line-strong bg-canvas-raised px-snug py-snug text-meta text-ink-subtle">
            Sin rubros todavía. Podés soltar uno acá.
          </p>
        ) : (
          <ol className="flex flex-col gap-related">
            {group.rubros.map((rubro, rubroIndex) => (
              <Rubro
                key={rubro.id}
                rubro={rubro}
                groupId={group.id}
                numero={`${numero}.${rubroIndex + 1}`}
                elegido={rubro.id === selectedRubroId}
                incidencia={incidencia(rubro)}
                conAviso={conAviso(rubro)}
                resaltado={isHighlighted(rubro.id)}
                onSelect={() => onSelect(group.id, rubro.id)}
              />
            ))}
          </ol>
        )}
      </SortableContext>
    </section>
  )
}

function Rubro({
  rubro,
  groupId,
  numero,
  elegido,
  incidencia,
  conAviso,
  resaltado,
  onSelect,
}: {
  rubro: RubroItemDraft
  groupId: string
  numero: string
  elegido: boolean
  incidencia: string
  conAviso: boolean
  resaltado: boolean
  onSelect: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: rubro.id,
    data: { tipo: "rubro", groupId } satisfies Arrastrable,
  })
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
