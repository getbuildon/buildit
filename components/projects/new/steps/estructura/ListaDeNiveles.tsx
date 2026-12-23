"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus } from "lucide-react";
import { Icon } from "@/library/atoms/icon/Icon";
import { cn } from "@/library/lib/cn";
import { newItemHighlightClass } from "@/components/projects/new/useNewItemHighlight";
import { useElegidoALaVista } from "@/lib/dom/useElegidoALaVista";
import type { StructureFloorDraft } from "@/lib/projects/createProjectDraft";

type Props = {
  /** Como se guardan: de abajo hacia arriba. En pantalla se muestran al revés, como el edificio. */
  floors: StructureFloorDraft[];
  selectedId: string;
  onSelect: (floorId: string) => void;
  /** El orden nuevo, de abajo hacia arriba. */
  onReorder: (floors: StructureFloorDraft[]) => void;
  onAdd: () => void;
  conErrores: (floorId: string) => boolean;
  isHighlighted: (id: string) => boolean;
};

/**
 * El edificio como lista: el nivel más alto arriba. Se elige con un clic y se ordena
 * arrastrando el agarre (o con el teclado: espacio, flechas y espacio). En lugares angostos
 * la lista pasa a ser una fila de pastillas que se desliza de costado; si hay uno solo, ocupa
 * todo el ancho y muestra su nombre.
 */
export function ListaDeNiveles({
  floors,
  selectedId,
  onSelect,
  onReorder,
  onAdd,
  conErrores,
  isHighlighted,
}: Props) {
  const enPantalla = [...floors].reverse();
  const fila = useElegidoALaVista<HTMLOListElement>(selectedId);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const alSoltar = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const desde = enPantalla.findIndex((nivel) => nivel.id === active.id);
    const hasta = enPantalla.findIndex((nivel) => nivel.id === over.id);
    if (desde < 0 || hasta < 0) return;
    onReorder(arrayMove(enPantalla, desde, hasta).reverse());
  };

  return (
    <nav
      aria-label="Niveles del edificio"
      className="flex min-w-0 flex-col gap-compact"
    >
      {/* Arriba, como el piso nuevo: así no hay que bajar hasta el final de la lista. */}
      <button
        type="button"
        onClick={onAdd}
        className="focus-ring motion-color flex h-control @3xl:h-control-compact shrink-0 cursor-pointer items-center justify-center gap-compact rounded-control border border-dashed border-line-strong px-snug text-label text-ink-muted hover:border-action hover:text-action-text"
      >
        <Icon icon={Plus} size="sm" /> Nuevo nivel
      </button>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={alSoltar}
      >
        <SortableContext
          items={enPantalla.map((nivel) => nivel.id)}
          strategy={rectSortingStrategy}
        >
          <ol
            ref={fila}
            className="relative flex gap-compact overflow-x-auto pb-related @3xl:flex-col @3xl:overflow-visible @3xl:pb-0"
          >
            {enPantalla.map((nivel) => (
              <Nivel
                key={nivel.id}
                nivel={nivel}
                elegido={nivel.id === selectedId}
                conErrores={conErrores(nivel.id)}
                resaltado={isHighlighted(nivel.id)}
                onSelect={() => onSelect(nivel.id)}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
    </nav>
  );
}

function Nivel({
  nivel,
  elegido,
  conErrores,
  resaltado,
  onSelect,
}: {
  nivel: StructureFloorDraft;
  elegido: boolean;
  conErrores: boolean;
  resaltado: boolean;
  onSelect: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: nivel.id });
  const nombre = nivel.name.trim() || "Nivel sin nombre";
  const corto = nivel.identifier.trim() || "—";
  const locales = nivel.units.length;

  return (
    <li
      ref={setNodeRef}
      data-new-item-id={nivel.id}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "group/nivel relative flex min-h-control min-w-24 shrink-0 items-center rounded-control border motion-color only:w-full @3xl:min-h-0 @3xl:min-w-0",
        elegido
          ? "border-action bg-action-soft"
          : "border-line bg-canvas-raised hover:border-line-strong",
        isDragging && "z-10 shadow-overlay",
        newItemHighlightClass(resaltado),
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Mover ${nombre}. Con el teclado: espacio para tomarlo, flechas para moverlo y espacio para soltarlo.`}
        className="focus-ring hidden h-full w-7 shrink-0 cursor-grab touch-none place-items-center self-stretch rounded-l-control text-ink-subtle hover:text-ink active:cursor-grabbing @3xl:grid"
      >
        <Icon icon={GripVertical} size="sm" />
      </button>
      <button
        type="button"
        onClick={onSelect}
        aria-current={elegido ? "true" : undefined}
        className="focus-ring flex min-w-0 flex-1 cursor-pointer items-center gap-snug rounded-control py-related pr-snug pl-snug text-left @3xl:pl-0"
      >
        <span
          className={cn(
            "w-10 shrink-0 truncate text-label tabular-nums",
            // En la fila angosta, sin ID va el nombre en lugar de una raya.
            !nivel.identifier.trim() && "hidden @3xl:block",
            elegido ? "text-action-text" : "text-ink",
          )}
        >
          {corto}
        </span>
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-body text-ink-muted @3xl:block @3xl:max-w-none",
            nivel.identifier.trim() ? "hidden group-only/nivel:block" : "max-w-32 group-only/nivel:max-w-none",
          )}
        >
          {nombre}
        </span>
        <span className="ml-auto shrink-0 text-meta tabular-nums text-ink-muted">
          {locales}
          <span className="sr-only">
            {" "}
            {locales === 1 ? "local" : "locales"}
          </span>
        </span>
        {conErrores ? (
          <span className="size-2 shrink-0 rounded-full bg-fn-caution-solid">
            <span className="sr-only">, tiene algo para revisar</span>
          </span>
        ) : null}
      </button>
    </li>
  );
}
