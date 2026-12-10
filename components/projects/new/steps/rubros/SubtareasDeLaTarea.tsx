"use client"

/* Subtareas de una tarea: la lista de chequeo que se tilda al cargar avance, igual para todos
   los locales donde va la tarea. Se escriben ahí mismo, se ordenan arrastrando y se quitan con
   la cruz. Enter en la última agrega otra; Escape en una vacía la quita. */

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
import { Circle, GripVertical, Plus, X } from "lucide-react"
import { useRef, useState } from "react"

import { IconButton } from "@/library/atoms/button/IconButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { cn } from "@/library/lib/cn"
import type { RubroSubtaskDraft } from "@/lib/projects/createProjectDraft"

export function SubtareasDeLaTarea({
  tarea,
  subtareas,
  onChange,
}: {
  /** Nombre de la tarea, para los textos del lector de pantalla. */
  tarea: string
  subtareas: RubroSubtaskDraft[]
  onChange: (subtareas: RubroSubtaskDraft[]) => void
}) {
  const lista = useRef<HTMLUListElement>(null)
  const [nueva, setNueva] = useState("")
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const enfocar = (indice: number) =>
    requestAnimationFrame(() => lista.current?.querySelectorAll<HTMLInputElement>("input")[indice]?.focus())

  const agregar = () => {
    const nombre = nueva.trim()
    if (!nombre) return
    onChange([...subtareas, { id: crypto.randomUUID(), name: nombre }])
    setNueva("")
  }

  const alSoltar = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const desde = subtareas.findIndex((sub) => sub.id === active.id)
    const hasta = subtareas.findIndex((sub) => sub.id === over.id)
    if (desde < 0 || hasta < 0) return
    onChange(arrayMove(subtareas, desde, hasta))
  }

  return (
    <div className="flex flex-col gap-related border-t border-line py-snug pr-compact pl-9">
      {subtareas.length > 0 ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={alSoltar}>
          <SortableContext items={subtareas.map((sub) => sub.id)} strategy={verticalListSortingStrategy}>
            <ul ref={lista} aria-label={`Subtareas de ${tarea}`} className="flex flex-col gap-0.5">
              {subtareas.map((sub, indice) => (
                <Subtarea
                  key={sub.id}
                  subtarea={sub}
                  onRename={(name) => onChange(subtareas.map((item) => (item.id === sub.id ? { ...item, name } : item)))}
                  onRemove={() => {
                    onChange(subtareas.filter((item) => item.id !== sub.id))
                    if (indice > 0) enfocar(indice - 1)
                  }}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      ) : null}

      {/* Escribir y Enter: se suma al final y el cursor queda listo para la siguiente. */}
      <label className="flex h-8 items-center gap-compact rounded-compact px-compact text-ink-muted focus-within:bg-canvas-sunken hover:bg-canvas-sunken">
        <Icon icon={Plus} size="xs" className="shrink-0" />
        <span className="sr-only">Nueva subtarea de {tarea}</span>
        <input
          value={nueva}
          placeholder={subtareas.length === 0 ? "Agregar la primera subtarea" : "Agregar subtarea"}
          onChange={(event) => setNueva(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              agregar()
            }
            if (event.key === "Escape") setNueva("")
          }}
          onBlur={agregar}
          maxLength={300}
          className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-muted"
        />
      </label>
    </div>
  )
}

function Subtarea({
  subtarea,
  onRename,
  onRemove,
}: {
  subtarea: RubroSubtaskDraft
  onRename: (name: string) => void
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: subtarea.id })
  const nombre = subtarea.name.trim() || "subtarea sin nombre"

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "group/subtarea flex h-8 items-center gap-compact rounded-compact pr-0.5 hover:bg-canvas-sunken",
        isDragging && "z-10 bg-canvas-raised shadow-overlay",
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Mover ${nombre}. Con el teclado: espacio para tomarla, flechas para moverla y espacio para soltarla.`}
        className="focus-ring grid size-6 shrink-0 cursor-grab touch-none place-items-center rounded-compact text-ink-subtle pointer-fine:opacity-0 pointer-fine:group-hover/subtarea:opacity-100 focus-visible:opacity-100 active:cursor-grabbing"
      >
        <Icon icon={GripVertical} size="xs" />
      </button>
      <Icon icon={Circle} size="xs" className="-ml-compact shrink-0 text-ink-subtle" />
      <input
        value={subtarea.name}
        aria-label="Nombre de la subtarea"
        onChange={(event) => onRename(event.target.value)}
        onBlur={() => {
          if (!subtarea.name.trim()) onRemove()
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !subtarea.name.trim()) onRemove()
        }}
        maxLength={300}
        className="focus-ring min-w-0 flex-1 rounded-compact bg-transparent px-related py-0.5 text-body text-ink outline-none"
      />
      <IconButton
        icon={X}
        label={`Quitar ${nombre}`}
        size="compact"
        variant="ghost"
        onClick={onRemove}
        className="pointer-fine:opacity-0 pointer-fine:group-hover/subtarea:opacity-100 focus-visible:opacity-100"
      />
    </li>
  )
}
