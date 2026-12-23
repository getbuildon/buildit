"use client";

import { useState, type ReactElement } from "react";
import { Slot } from "@radix-ui/react-slot";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CircleAlert, Copy, GripVertical, Trash2 } from "lucide-react";
import { IconButton } from "@/library/atoms/button/IconButton";
import { Icon } from "@/library/atoms/icon/Icon";
import { Input } from "@/library/atoms/input/Input";
import { Tooltip } from "@/library/atoms/tooltip/Tooltip";
import { cn } from "@/library/lib/cn";
import { InputGroup } from "@/library/molecules/input-group/InputGroup";
import { Select, SelectItem } from "@/library/molecules/select/Select";
import { newItemHighlightClass } from "@/components/projects/new/useNewItemHighlight";
import { AdjuntarImagen } from "@/components/projects/new/steps/estructura/AdjuntarImagen";
import { SelectorDeTipo } from "@/components/projects/new/steps/estructura/SelectorDeTipo";
import {
  finalizeTotalSurfaceInput,
  normalizeTotalSurfaceInput,
} from "@/lib/projects/totalSurfaceInput";
import type {
  StructureFloorDraft,
  StructureUnitDraft,
} from "@/lib/projects/createProjectDraft";
import {
  getUnitVariantField,
  getUnitVariantFieldLabel,
  isUnitTypeGroupId,
  isUnitVariantFieldEnabled,
  OFFICE_SIZE_OPTIONS,
  UNIT_ROOM_COUNT_OPTIONS,
} from "@/lib/projects/unitTypes";
import type { StructureUnitFieldErrors } from "@/lib/projects/createProjectStructureValidation";

const ENCABEZADOS = [
  "Orden",
  "ID",
  "Tipo",
  "m²",
  "Amb. / tamaño",
  "Imágenes",
  "",
];

type TablaDeLocalesProps = {
  floor: StructureFloorDraft;
  floorLabel: string;
  unitErrors?: Record<string, StructureUnitFieldErrors>;
  isUnitHighlighted: (unitId: string) => boolean;
  onUpdateUnit: (unitId: string, patch: Partial<StructureUnitDraft>) => void;
  onDuplicateUnit: (unitId: string) => void;
  onRemoveUnit: (unitId: string) => void;
  onReorderUnits: (activeId: string, overId: string) => void;
  onMoveUnit: (unitId: string, delta: -1 | 1) => void;
};

/**
 * Los locales del nivel en una grilla tipo planilla: todo a la vista y se edita en el lugar.
 * Se reordenan arrastrando el agarre, con las flechas del teclado sobre él o con los botones.
 */
export function TablaDeLocales({
  floor,
  floorLabel,
  unitErrors,
  isUnitHighlighted,
  onUpdateUnit,
  onDuplicateUnit,
  onRemoveUnit,
  onReorderUnits,
  onMoveUnit,
}: TablaDeLocalesProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );
  const [arrastrando, setArrastrando] = useState(false);

  function handleDragEnd(event: DragEndEvent) {
    setArrastrando(false);
    const overId = event.over?.id;
    if (!overId) return;
    onReorderUnits(String(event.active.id), String(overId));
  }

  // El contexto de arrastre va afuera de la tabla: agrega textos ocultos (instrucciones para
  // lector de pantalla) que dentro de <table> no son válidos.
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      autoScroll={false}
      onDragStart={() => setArrastrando(true)}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setArrastrando(false)}
    >
      <div
        role="region"
        aria-label={`Locales de ${floorLabel}`}
        tabIndex={0}
        className={cn(
          "relative focus-ring rounded-control border border-line",
          arrastrando ? "overflow-hidden" : "overflow-x-auto",
        )}
      >
        <table className="w-full min-w-200 border-collapse text-body">
          <caption className="sr-only">Locales de {floorLabel}</caption>
          <thead className="bg-canvas-sunken text-left text-meta text-ink-muted">
            <tr>
              {ENCABEZADOS.map((encabezado) => (
                <th
                  key={encabezado}
                  scope="col"
                  className="px-compact py-compact font-medium"
                >
                  {encabezado || <span className="sr-only">Acciones</span>}
                </th>
              ))}
            </tr>
          </thead>
          {floor.units.length === 0 ? (
            <tbody>
              <tr className="border-t border-line">
                <td
                  colSpan={ENCABEZADOS.length}
                  className="px-group py-block text-center text-meta text-ink-muted"
                >
                  Este nivel todavía no tiene locales.
                </td>
              </tr>
            </tbody>
          ) : (
            <SortableContext
              items={floor.units.map((unit) => unit.id)}
              strategy={verticalListSortingStrategy}
            >
              <tbody>
                {floor.units.map((unit, index) => (
                  <FilaDeLocal
                    key={unit.id}
                    unit={unit}
                    index={index}
                    total={floor.units.length}
                    isHighlighted={isUnitHighlighted(unit.id)}
                    errors={unitErrors?.[unit.id]}
                    onUpdate={(patch) => onUpdateUnit(unit.id, patch)}
                    onDuplicate={() => onDuplicateUnit(unit.id)}
                    onRemove={() => onRemoveUnit(unit.id)}
                    onMove={(delta) => onMoveUnit(unit.id, delta)}
                  />
                ))}
              </tbody>
            </SortableContext>
          )}
        </table>
      </div>
    </DndContext>
  );
}

type FilaDeLocalProps = {
  unit: StructureUnitDraft;
  index: number;
  total: number;
  isHighlighted: boolean;
  errors?: StructureUnitFieldErrors;
  onUpdate: (patch: Partial<StructureUnitDraft>) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onMove: (delta: -1 | 1) => void;
};

/**
 * Los controles de un local, para la fila de la planilla.
 */
function controlesDeLocal(
  { unit, index, errors, onUpdate, onDuplicate, onRemove }: FilaDeLocalProps,
  { enTarjeta, agarre }: { enTarjeta: boolean; agarre?: ReactElement },
) {
  const variantEnabled = isUnitVariantFieldEnabled(unit.type);
  const variantLabel = getUnitVariantFieldLabel(unit.type);
  const variantField = getUnitVariantField(unit.type);
  const variantValue =
    variantField === "officeSize" ? unit.officeSize : unit.roomCount;
  const unitLabel = unit.code || String(index + 1);

  return {
    unitLabel,
    variantLabel,
    orden: <span className="flex items-center">{agarre}</span>,
    id: (
      <ConError id={`unit-code-${unit.id}`} error={errors?.code}>
        <Input
          size="compact"
          maxLength={32}
          aria-label={`ID del local ${index + 1}`}
          aria-required
          value={unit.code}
          placeholder="Ej. 101"
          onChange={(event) => onUpdate({ code: event.target.value })}
          className={enTarjeta ? "w-full" : "w-24"}
        />
      </ConError>
    ),
    tipo: (
      <SelectorDeTipo
        aria-label={`Tipo del local ${unitLabel}`}
        className={enTarjeta ? "block w-full" : "block w-44"}
        value={unit.type}
        groupId={unit.typeCategory}
        onValueChange={(type, groupId) =>
          onUpdate({
            type,
            typeCategory: isUnitTypeGroupId(groupId)
              ? groupId
              : unit.typeCategory,
            roomCount: type === "Departamento" ? unit.roomCount : "",
            officeSize: type === "Departamento" ? "" : unit.officeSize,
          })
        }
      />
    ),
    m2: (
      <ConError id={`unit-m2-${unit.id}`} error={errors?.squareMeters}>
        <InputGroup
          size="compact"
          end="m²"
          inputMode="decimal"
          aria-label={`Superficie del local ${unitLabel}`}
          aria-required
          value={unit.squareMeters}
          placeholder="45,50"
          onChange={(event) =>
            onUpdate({
              squareMeters: normalizeTotalSurfaceInput(event.target.value),
            })
          }
          onBlur={() =>
            onUpdate({
              squareMeters: finalizeTotalSurfaceInput(unit.squareMeters),
            })
          }
          groupClassName={enTarjeta ? "w-full" : "w-28"}
        />
      </ConError>
    ),
    variante: (
      <Select
        size="compact"
        aria-label={`${variantLabel} del local ${unitLabel}`}
        value={variantValue || undefined}
        disabled={!variantEnabled}
        placeholder={variantField === "officeSize" ? "Tamaño" : "Amb."}
        onValueChange={(value) => {
          if (variantField === "officeSize") {
            onUpdate({ officeSize: value });
            return;
          }
          onUpdate({ roomCount: value });
        }}
        className={enTarjeta ? "w-full" : "w-24"}
      >
        {variantField === "officeSize"
          ? OFFICE_SIZE_OPTIONS.map((size) => (
              <SelectItem key={size} value={size}>
                {size}
              </SelectItem>
            ))
          : UNIT_ROOM_COUNT_OPTIONS.map((count) => (
              <SelectItem key={count} value={String(count)}>
                {count}
              </SelectItem>
            ))}
      </Select>
    ),
    planta: (
      <AdjuntarImagen
        titulo="Planta"
        descripcion={`planta del local ${unitLabel}`}
        value={unit.planImage}
        existingUrl={unit.planUrl}
        onChange={(planImage) =>
          onUpdate({
            planImage,
            ...(planImage ? { planRemoved: false } : {}),
          })
        }
        onRemoveExisting={() =>
          onUpdate({ planImage: null, planUrl: null, planRemoved: true })
        }
      />
    ),
    render: (
      <AdjuntarImagen
        titulo="Render"
        descripcion={`render del local ${unitLabel}`}
        value={unit.renderImage}
        existingUrl={unit.renderUrl}
        onChange={(renderImage) =>
          onUpdate({
            renderImage,
            ...(renderImage ? { renderRemoved: false } : {}),
          })
        }
        onRemoveExisting={() =>
          onUpdate({
            renderImage: null,
            renderUrl: null,
            renderRemoved: true,
          })
        }
      />
    ),
    acciones: (
      <span className="inline-flex items-center">
        <IconButton
          icon={Copy}
          label={`Duplicar el local ${unitLabel}`}
          size="compact"
          onClick={onDuplicate}
        />
        <IconButton
          icon={Trash2}
          label={`Eliminar el local ${unitLabel}`}
          size="compact"
          onClick={onRemove}
        />
      </span>
    ),
  };
}

function FilaDeLocal(props: FilaDeLocalProps) {
  const { unit, isHighlighted, onMove } = props;
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: unit.id });
  const unitLabel = unit.code || String(props.index + 1);
  const c = controlesDeLocal(props, {
    enTarjeta: false,
    agarre: (
      // Se reordena arrastrando con el mouse o, con el foco en el agarre, con las flechas.
      <Tooltip content="Arrastrá o mové con las flechas ↑ ↓">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-roledescription="agarre para reordenar"
          aria-label={`Mover el local ${unitLabel}. Arrastrá o usá las flechas arriba y abajo.`}
          onKeyDown={(event) => {
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            event.preventDefault();
            onMove(event.key === "ArrowUp" ? -1 : 1);
          }}
          className="focus-ring grid h-control-compact w-7 shrink-0 cursor-grab touch-none place-items-center rounded-control text-ink-muted hover:text-ink active:cursor-grabbing"
        >
          <Icon icon={GripVertical} size="sm" />
        </button>
      </Tooltip>
    ),
  });

  return (
    <tr
      ref={setNodeRef}
      data-new-item-id={unit.id}
      data-structure-unit-id={unit.id}
      className={cn(
        "border-t border-line bg-canvas-raised align-top",
        isDragging && "relative z-10 opacity-55",
        newItemHighlightClass(isHighlighted),
      )}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <td className="px-compact py-related">{c.orden}</td>
      <td className="px-compact py-related">{c.id}</td>
      <td className="px-compact py-related">{c.tipo}</td>
      <td className="px-compact py-related">{c.m2}</td>
      <td className="px-compact py-related">{c.variante}</td>
      <td className="px-compact py-related">
        <span className="flex items-center gap-related">
          {c.planta}
          {c.render}
        </span>
      </td>
      <td className="px-compact py-related text-right">{c.acciones}</td>
    </tr>
  );
}

/** Error escrito debajo del control de la celda y conectado a él (la tabla no lleva etiquetas visibles). */
function ConError({
  id,
  error,
  children,
}: {
  id: string;
  error?: string;
  children: ReactElement;
}) {
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-related">
      <Slot
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      >
        {children}
      </Slot>
      {error ? (
        <p
          id={errorId}
          className="flex max-w-40 items-start gap-related text-meta text-fn-danger"
        >
          <Icon icon={CircleAlert} size="xs" className="mt-0.5 shrink-0" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
