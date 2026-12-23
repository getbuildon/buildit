"use client"

/* Piezas chicas de Rubros y tareas: el nombre en edición y la fila de una tarea que se
   reordena arrastrando. */

import { useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { Check, ChevronDown, GripVertical, ListChecks, Trash2, X } from "lucide-react"
import { useRef, useState } from "react"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { Input } from "@/library/atoms/input/Input"
import { cn } from "@/library/lib/cn"
import { TitleField } from "@/library/molecules/title-field/TitleField"
import type { RubroSubtaskDraft, RubroTaskDraft } from "@/lib/projects/createProjectDraft"
import { SubtareasDeLaTarea } from "@/components/projects/new/steps/rubros/SubtareasDeLaTarea"
import { newItemHighlightClass } from "@/components/projects/new/useNewItemHighlight"

export function plural(cantidad: number, singular: string, varios: string) {
  return `${cantidad} ${cantidad === 1 ? singular : varios}`
}

/** Nombre en edición: Enter guarda, Escape cancela. */
export function NombreEnEdicion({
  value,
  onChange,
  onSave,
  onCancel,
  label,
}: {
  value: string
  onChange: (value: string) => void
  onSave: () => void
  onCancel: () => void
  label: string
}) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-related">
      <Input
        autoFocus
        onFocus={(event) => event.currentTarget.select()}
        size="compact"
        value={value}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault()
            onSave()
          }
          if (event.key === "Escape") onCancel()
        }}
        className="min-w-0 flex-1"
      />
      <IconButton icon={Check} label="Guardar" size="compact" onClick={onSave} />
      <IconButton icon={X} label="Cancelar" size="compact" onClick={onCancel} />
    </span>
  )
}

/**
 * El nombre de un rubro o de un grupo, que se cambia en su lugar. No puede quedar vacío: al
 * salir sin nombre vuelve el que tenía, igual que con Escape.
 */
export function NombreEditable({
  nombre,
  onCambiar,
  label,
  size,
  nuevo = false,
  onSalir,
}: {
  nombre: string
  onCambiar: (nombre: string) => void
  label: string
  size?: "heading" | "label"
  /** Recién creado: arranca con el nombre de muestra seleccionado, para escribir encima. */
  nuevo?: boolean
  /** Solo del recién creado: ya se le puso nombre. */
  onSalir?: () => void
}) {
  // Lo que se está escribiendo, tal cual (con espacios o vacío); null si no se está editando.
  const [texto, setTexto] = useState<string | null>(null)
  const anterior = useRef(nombre)
  return (
    <TitleField
      label={label}
      placeholder={label}
      size={size}
      autoFocus={nuevo}
      value={texto ?? nombre}
      onFocus={(event) => {
        anterior.current = nombre
        if (nuevo) event.currentTarget.select()
      }}
      onValueChange={(valor) => {
        setTexto(valor)
        onCambiar(valor.trim() || anterior.current)
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return
        onCambiar(anterior.current)
        event.currentTarget.blur()
      }}
      onBlur={() => {
        setTexto(null)
        if (nuevo) onSalir?.()
      }}
    />
  )
}

type FilaDeTareaProps = {
  task: RubroTaskDraft
  numero: string
  isEditing: boolean
  editingName: string
  onStartEditing: () => void
  onSaveEditing: () => void
  onCancelEditing: () => void
  onUpdateName: (name: string) => void
  onRemove: () => void
  /** Sin esto la tarea no muestra subtareas. */
  onChangeSubtasks?: (subtasks: RubroSubtaskDraft[]) => void
  isHighlighted?: boolean
}

export function FilaDeTarea({
  task,
  numero,
  isEditing,
  editingName,
  onStartEditing,
  onSaveEditing,
  onCancelEditing,
  onUpdateName,
  onRemove,
  onChangeSubtasks,
  isHighlighted = false,
}: FilaDeTareaProps) {
  const subtareas = task.subtasks ?? []
  const [abierta, setAbierta] = useState(false)
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  })
  const nombre = task.name.trim() || "Tarea sin nombre"

  return (
    <li
      ref={setNodeRef}
      data-new-item-id={task.id}
      // Solo la posición mientras se arrastra: es lo único que no puede ser una clase.
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex flex-col rounded-compact border border-line bg-canvas-raised",
        isDragging && "opacity-50",
        newItemHighlightClass(isHighlighted),
      )}
    >
      <div className="flex min-h-10 items-center gap-compact px-compact">
        {isEditing ? (
          <NombreEnEdicion
            value={editingName}
            onChange={onUpdateName}
            onSave={onSaveEditing}
            onCancel={onCancelEditing}
            label="Nombre de la tarea"
          />
        ) : (
          <>
            <button
              type="button"
              {...attributes}
              {...listeners}
              className="focus-ring grid size-6 shrink-0 cursor-grab touch-none place-items-center rounded-compact text-ink-subtle active:cursor-grabbing"
              aria-label={`Arrastrar para reordenar ${nombre}`}
            >
              <Icon icon={GripVertical} size="sm" />
            </button>
            <span className="shrink-0 text-meta text-ink-muted tabular-nums">{numero}</span>
            {/* Un clic en el nombre lo deja editar. */}
            <button
              type="button"
              onClick={onStartEditing}
              aria-label={`Renombrar la tarea ${nombre}`}
              className="focus-ring min-w-0 flex-1 cursor-text truncate rounded-compact py-related text-left text-body hover:text-action-text"
            >
              {nombre}
            </button>
            {onChangeSubtasks ? (
              // Abre la lista de chequeo. Con subtareas dice cuántas; sin, queda discreto.
              <button
                type="button"
                onClick={() => setAbierta(!abierta)}
                aria-expanded={abierta}
                aria-label={`${abierta ? "Ocultar" : "Ver"} las subtareas de ${nombre} (${subtareas.length})`}
                className={cn(
                  "focus-ring motion-color flex h-7 shrink-0 cursor-pointer items-center gap-related rounded-pill px-snug text-meta tabular-nums",
                  subtareas.length > 0 || abierta
                    ? "bg-canvas-sunken text-ink hover:text-action-text"
                    : "text-ink-muted hover:bg-canvas-sunken hover:text-action-text",
                )}
              >
                <Icon icon={ListChecks} size="xs" />
                <span aria-hidden>{subtareas.length > 0 ? subtareas.length : "Subtareas"}</span>
                <Icon icon={ChevronDown} size="xs" className={cn("transition-transform duration-(--duration-fast)", abierta && "rotate-180")} />
              </button>
            ) : null}
            <IconButton icon={Trash2} label={`Eliminar la tarea ${nombre}`} size="compact" onClick={onRemove} />
          </>
        )}
      </div>
      {abierta && onChangeSubtasks ? (
        <SubtareasDeLaTarea tarea={nombre} subtareas={subtareas} onChange={onChangeSubtasks} />
      ) : null}
    </li>
  )
}
