"use client";

import { IconoDeNivel } from "@/library/atoms/icon/IconoDeNivel";
import { InputGroup } from "@/library/molecules/input-group/InputGroup";
import { useEffect, useMemo, useRef, useState } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import {
  Building2,
  Copy,
  ListPlus,
  MoreHorizontal,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/library/atoms/button/Button";
import { Icon } from "@/library/atoms/icon/Icon";
import { Input } from "@/library/atoms/input/Input";
import { ConfirmDialog } from "@/library/molecules/confirm-dialog/ConfirmDialog";
import { EmptyState } from "@/library/molecules/empty-state/EmptyState";
import { Field } from "@/library/molecules/field/Field";
import { Notice } from "@/library/molecules/notice/Notice";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
} from "@/library/molecules/menu/Menu";
import { Segmented } from "@/library/molecules/segmented/Segmented";
import { IconButton } from "@/library/atoms/button/IconButton";
import { RequestPlanUpgradeModal } from "@/components/team/RequestPlanUpgradeModal";
import { useNewItemHighlight } from "@/components/projects/new/useNewItemHighlight";
import { ListaDeNiveles } from "@/components/projects/new/steps/estructura/ListaDeNiveles";
import {
  AgregarVariosLocales,
  type DatosDeVariosLocales,
} from "@/components/projects/new/steps/estructura/AgregarVariosLocales";
import { renumerarParaNivelSiguiente } from "@/components/projects/new/steps/estructura/numeracionDeLocales";
import {
  MapaDelEdificio,
  TotalesDeEstructura,
} from "@/components/projects/new/steps/estructura/ResumenDeEstructura";
import { TablaDeLocales } from "@/components/projects/new/steps/estructura/TablaDeLocales";
import {
  cloneStructureFloor,
  cloneStructureUnit,
  countStructureUnits,
  createDefaultFloor,
  createDefaultUnit,
  nextDuplicateCopyLabel,
  type CreateProjectDraft,
  type StructureFloorDraft,
  type StructureUnitDraft,
} from "@/lib/projects/createProjectDraft";
import {
  getFirstStructureFieldErrorTarget,
  type StructureFloorFieldErrors,
  type StructureStepFieldErrors,
} from "@/lib/projects/createProjectStructureValidation";
import {
  formatSquareMeters,
  getStructureSurfaceLimitState,
  scrollToStructureSurfaceLimitBanner,
} from "@/lib/projects/structureSurfaceLimits";

/* Constante para que «sin errores» sea siempre el mismo objeto entre renders. */
const SIN_ERRORES: StructureStepFieldErrors = {};

const STRUCTURE_DELETE_CONFIRM = {
  title: "Confirmar cambios",
  confirmLabel: "Confirmar",
  floorDescription:
    "Al eliminar el nivel se eliminan todos sus locales y, con ellos, todas las asignaciones de tareas que tienen. ¿Deseás continuar?",
  unitDescription:
    "Al eliminar este local se eliminan todas las asignaciones de tareas que tiene. ¿Deseás continuar?",
} as const;

type VistaDeEstructura = "niveles" | "edificio";

type PendingStructureDelete =
  | { kind: "floor"; floorId: string }
  | { kind: "unit"; floorId: string; unitId: string };

function stripUnitTaskExclusions(
  exclusions: CreateProjectDraft["unitTaskExclusions"],
  unitIds: string[],
): CreateProjectDraft["unitTaskExclusions"] {
  if (unitIds.length === 0) return exclusions;

  const next = { ...exclusions };
  for (const unitId of unitIds) {
    delete next[unitId];
  }
  return next;
}

function copyUnitTaskExclusions(
  exclusions: CreateProjectDraft["unitTaskExclusions"],
  pairs: Array<{ from: string; to: string }>,
): CreateProjectDraft["unitTaskExclusions"] {
  if (pairs.length === 0) return exclusions;

  let next: CreateProjectDraft["unitTaskExclusions"] | null = null;
  for (const { from, to } of pairs) {
    const source = exclusions[from];
    if (!source?.length) continue;
    if (!next) next = { ...exclusions };
    next[to] = [...source];
  }
  return next ?? exclusions;
}

type CreateProjectStructureStepProps = {
  draft: CreateProjectDraft;
  onChange: (patch: Partial<CreateProjectDraft>) => void;
  fieldErrors?: StructureStepFieldErrors;
  projectId?: string | null;
  planSurfaceMaxM2?: number | null;
};

export function CreateProjectStructureStep({
  draft,
  onChange,
  fieldErrors = SIN_ERRORES,
  projectId = null,
  planSurfaceMaxM2 = null,
}: CreateProjectStructureStepProps) {
  const { markAsNew, isHighlighted } = useNewItemHighlight();
  const [pendingDelete, setPendingDelete] =
    useState<PendingStructureDelete | null>(null);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [agregarVariosOpen, setAgregarVariosOpen] = useState(false);
  const [vista, setVista] = useState<VistaDeEstructura>("niveles");
  // Se edita un nivel a la vez; si el elegido ya no existe, se muestra el primero.
  const [selectedFloorId, setSelectedFloorId] = useState<string | null>(null);
  const selectedFloor =
    draft.floors.find((floor) => floor.id === selectedFloorId) ??
    draft.floors[0] ??
    null;

  // Cuando llegan errores nuevos, se abre el nivel del primero para que se vea (y el scroll lo encuentre).
  const [prevFieldErrors, setPrevFieldErrors] = useState(fieldErrors);
  if (prevFieldErrors !== fieldErrors) {
    setPrevFieldErrors(fieldErrors);
    const target = getFirstStructureFieldErrorTarget(fieldErrors);
    if (target && target.floorId !== selectedFloor?.id)
      setSelectedFloorId(target.floorId);
  }
  const surfaceLimitState = useMemo(
    () => getStructureSurfaceLimitState(draft.floors, planSurfaceMaxM2),
    [draft.floors, planSurfaceMaxM2],
  );
  const wasOverSurfaceLimit = useRef(false);

  useEffect(() => {
    if (surfaceLimitState.isOverLimit && !wasOverSurfaceLimit.current) {
      scrollToStructureSurfaceLimitBanner();
    }
    wasOverSurfaceLimit.current = surfaceLimitState.isOverLimit;
  }, [surfaceLimitState.isOverLimit, surfaceLimitState.unitsSurfaceM2]);
  const unitCount = countStructureUnits(draft.floors);

  const setFloors = (floors: StructureFloorDraft[]) => {
    onChange({ floors });
  };

  const updateFloor = (
    floorId: string,
    patch: Partial<StructureFloorDraft>,
  ) => {
    setFloors(
      draft.floors.map((floor) =>
        floor.id === floorId ? { ...floor, ...patch } : floor,
      ),
    );
  };

  const addFloor = () => {
    const floor = createDefaultFloor(draft.floors.length + 1);
    setFloors([...draft.floors, floor]);
    setSelectedFloorId(floor.id);
    markAsNew(floor.id);
  };

  const removeFloor = (floorId: string) => {
    const floor = draft.floors.find((item) => item.id === floorId);
    const unitIds = floor?.units.map((unit) => unit.id) ?? [];
    // Queda elegido el nivel vecino (el anterior, o el siguiente si era el primero).
    const index = draft.floors.findIndex((item) => item.id === floorId);
    const remaining = draft.floors.filter((item) => item.id !== floorId);
    setSelectedFloorId(remaining[Math.max(0, index - 1)]?.id ?? null);

    onChange({
      floors: draft.floors.filter((item) => item.id !== floorId),
      unitTaskExclusions: stripUnitTaskExclusions(
        draft.unitTaskExclusions,
        unitIds,
      ),
    });
  };

  const addUnit = (floorId: string) => {
    const unit = createDefaultUnit();
    updateFloor(floorId, {
      units: [
        ...(draft.floors.find((f) => f.id === floorId)?.units ?? []),
        unit,
      ],
    });
    markAsNew(unit.id);
  };

  /** Varios locales de una vez: mismo molde que «Agregar local», con su ID y los datos comunes. */
  const addUnits = (
    floorId: string,
    codes: string[],
    datos: DatosDeVariosLocales,
  ) => {
    const units = codes.map((code) => ({
      ...createDefaultUnit(),
      type: datos.type,
      typeCategory: datos.typeCategory,
      squareMeters: datos.squareMeters,
      roomCount: datos.roomCount,
      officeSize: datos.officeSize,
      code,
    }));
    if (units.length === 0) return;
    updateFloor(floorId, {
      units: [
        ...(draft.floors.find((f) => f.id === floorId)?.units ?? []),
        ...units,
      ],
    });
    for (const unit of units) markAsNew(unit.id);
  };

  const collectStructureIds = () => [
    ...draft.floors.map((item) => item.identifier),
    ...draft.floors.flatMap((item) => item.units.map((unit) => unit.code)),
  ];

  const duplicateFloor = (floorId: string) => {
    const floor = draft.floors.find((item) => item.id === floorId);
    if (!floor) return;
    const clone = cloneStructureFloor(floor);
    const takenIds = collectStructureIds();
    clone.name = nextDuplicateCopyLabel(
      floor.name,
      draft.floors.map((item) => item.name),
    );
    clone.identifier = nextDuplicateCopyLabel(floor.identifier, takenIds, {
      caseInsensitive: true,
    });
    if (clone.identifier) takenIds.push(clone.identifier);
    // Si los IDs siguen el número del nivel (801…808 en el Nivel 8), pasan al siguiente (901…908).
    const renumerados = renumerarParaNivelSiguiente(
      floor,
      floor.units.map((unit) => unit.code),
      takenIds,
    );
    clone.units = clone.units.map((unit, unitIndex) => {
      if (renumerados) return { ...unit, code: renumerados[unitIndex] };
      const code = nextDuplicateCopyLabel(
        floor.units[unitIndex]?.code ?? unit.code,
        takenIds,
        { caseInsensitive: true },
      );
      if (code) takenIds.push(code);
      return { ...unit, code };
    });
    const index = draft.floors.findIndex((item) => item.id === floorId);
    const next = [...draft.floors];
    next.splice(index + 1, 0, clone);
    onChange({
      floors: next,
      unitTaskExclusions: copyUnitTaskExclusions(
        draft.unitTaskExclusions,
        floor.units.map((unit, unitIndex) => ({
          from: unit.id,
          to: clone.units[unitIndex].id,
        })),
      ),
    });
    setSelectedFloorId(clone.id);
    markAsNew(clone.id);
    for (const unit of clone.units) markAsNew(unit.id);
  };

  const duplicateUnit = (floorId: string, unitId: string) => {
    const floor = draft.floors.find((item) => item.id === floorId);
    const unit = floor?.units.find((item) => item.id === unitId);
    if (!floor || !unit) return;
    const clone = {
      ...cloneStructureUnit(unit),
      code: nextDuplicateCopyLabel(unit.code, collectStructureIds(), {
        caseInsensitive: true,
      }),
    };
    const index = floor.units.findIndex((item) => item.id === unitId);
    const units = [...floor.units];
    units.splice(index + 1, 0, clone);
    onChange({
      floors: draft.floors.map((item) =>
        item.id === floorId ? { ...item, units } : item,
      ),
      unitTaskExclusions: copyUnitTaskExclusions(draft.unitTaskExclusions, [
        { from: unit.id, to: clone.id },
      ]),
    });
    markAsNew(clone.id);
  };

  const reorderUnits = (floorId: string, activeId: string, overId: string) => {
    const floor = draft.floors.find((item) => item.id === floorId);
    if (!floor || activeId === overId) return;
    const oldIndex = floor.units.findIndex((unit) => unit.id === activeId);
    const newIndex = floor.units.findIndex((unit) => unit.id === overId);
    if (oldIndex < 0 || newIndex < 0) return;
    updateFloor(floorId, { units: arrayMove(floor.units, oldIndex, newIndex) });
  };

  /** Mueve un local un lugar arriba o abajo (desde el teclado, con el agarre). */
  const moveUnit = (floorId: string, unitId: string, delta: -1 | 1) => {
    const floor = draft.floors.find((item) => item.id === floorId);
    if (!floor) return;
    const oldIndex = floor.units.findIndex((unit) => unit.id === unitId);
    const newIndex = oldIndex + delta;
    if (oldIndex < 0 || newIndex < 0 || newIndex >= floor.units.length) return;
    updateFloor(floorId, { units: arrayMove(floor.units, oldIndex, newIndex) });
  };

  const updateUnit = (
    floorId: string,
    unitId: string,
    patch: Partial<StructureUnitDraft>,
  ) => {
    const floor = draft.floors.find((f) => f.id === floorId);
    if (!floor) return;
    updateFloor(floorId, {
      units: floor.units.map((unit) =>
        unit.id === unitId ? { ...unit, ...patch } : unit,
      ),
    });
  };

  const removeUnit = (floorId: string, unitId: string) => {
    onChange({
      floors: draft.floors.map((item) =>
        item.id === floorId
          ? { ...item, units: item.units.filter((unit) => unit.id !== unitId) }
          : item,
      ),
      unitTaskExclusions: stripUnitTaskExclusions(draft.unitTaskExclusions, [
        unitId,
      ]),
    });
  };

  const requestRemoveFloor = (floorId: string) => {
    setPendingDelete({ kind: "floor", floorId });
  };

  const requestRemoveUnit = (floorId: string, unitId: string) => {
    setPendingDelete({ kind: "unit", floorId, unitId });
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;

    if (pendingDelete.kind === "floor") {
      removeFloor(pendingDelete.floorId);
    } else {
      removeUnit(pendingDelete.floorId, pendingDelete.unitId);
    }

    setPendingDelete(null);
  };

  /** Desde la vista previa: abre el nivel del local, lo lleva a la vista y enfoca su ID. */
  const goToUnit = (floorId: string, unitId: string) => {
    setSelectedFloorId(floorId);
    requestAnimationFrame(() => {
      document
        .querySelector(`[data-structure-unit-id="${CSS.escape(unitId)}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      document
        .getElementById(`unit-code-${unitId}`)
        ?.focus({ preventScroll: true });
    });
  };

  const pendingDeleteDescription =
    pendingDelete?.kind === "floor"
      ? STRUCTURE_DELETE_CONFIRM.floorDescription
      : pendingDelete?.kind === "unit"
        ? STRUCTURE_DELETE_CONFIRM.unitDescription
        : "";

  const surfaceLimitBanner =
    surfaceLimitState.isOverLimit &&
    surfaceLimitState.planSurfaceMaxM2 != null ? (
      <div data-structure-surface-limit-banner>
        <Notice
          tone="info"
          title={`Superaste la superficie permitida por tu plan (${formatSquareMeters(surfaceLimitState.planSurfaceMaxM2)}).`}
          action={
            <Button
              variant="outline"
              size="compact"
              onClick={() => setUpgradeModalOpen(true)}
            >
              Mejorar Plan
            </Button>
          }
        >
          Para poder agregar más metros cuadrados, debés solicitar una mejora
          del plan al administrador de la organización.
        </Notice>
      </div>
    ) : null;

  const floorLabel = selectedFloor
    ? selectedFloor.name || "Nivel sin nombre"
    : "";
  const selectedFloorErrors = selectedFloor
    ? fieldErrors[selectedFloor.id]
    : undefined;

  const verUnidadEnPlanilla = (floorId: string, unitId: string) => {
    setVista("niveles");
    goToUnit(floorId, unitId);
  };

  return (
    <div className="flex w-full flex-col gap-group">
      {surfaceLimitBanner}

      {selectedFloor == null ? (
        <EmptyState
          icon={Building2}
          size="compact"
          title="Todavía no hay niveles"
          description="Agregá el primer nivel para cargar sus locales."
          action={
            <Button onClick={addFloor}>
              <Icon icon={Plus} /> Agregar nivel
            </Button>
          }
          className="rounded-control border border-dashed border-line-strong"
        />
      ) : (
        <>
          {/* A lo ancho: a la izquierda cómo verlo y el edificio; a la derecha el nivel (o el mapa).
              Angosto (celular, asistente): todo en una columna, los niveles en una fila. */}
          <div className="@container">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-block @3xl:grid-cols-[15rem_minmax(0,1fr)]">
              <div className="flex min-w-0 flex-col gap-group">
                <Segmented
                  label="Cómo ver la estructura"
                  size="compact"
                  value={vista}
                  onValueChange={(valor) =>
                    setVista(valor as VistaDeEstructura)
                  }
                  options={[
                    { value: "niveles", label: "Detalle" },
                    { value: "edificio", label: "Síntesis" },
                  ]}
                  className="w-full [&>button]:flex-1"
                />
                {vista === "niveles" ? (
                  <ListaDeNiveles
                    floors={draft.floors}
                    selectedId={selectedFloor.id}
                    onSelect={setSelectedFloorId}
                    onReorder={(floors) => onChange({ floors })}
                    onAdd={addFloor}
                    conErrores={(floorId) =>
                      floorHasErrors(fieldErrors[floorId])
                    }
                    isHighlighted={isHighlighted}
                  />
                ) : null}
                <TotalesDeEstructura
                  floorCount={draft.floors.length}
                  unitCount={unitCount}
                  surface={surfaceLimitState}
                />
              </div>

              {vista === "edificio" ? (
                <section
                  aria-label="Todo el edificio"
                  className="flex min-w-0 flex-col gap-group"
                >
                  <header className="flex box-content h-control items-center gap-snug border-b border-line pb-snug">
                    <h3 className="text-heading">Todo el edificio</h3>
                    <p className="ml-auto text-meta text-ink-muted">
                      Tocá un local para editarlo.
                    </p>
                  </header>
                  <MapaDelEdificio
                    floors={draft.floors}
                    onSelectUnit={verUnidadEnPlanilla}
                  />
                </section>
              ) : (
                <section
                  aria-label={floorLabel}
                  data-structure-floor-id={selectedFloor.id}
                  className="flex min-w-0 flex-col gap-group"
                >
                  {/* El título arriba, unido al botón de acciones por la línea de abajo. */}
                  <header className="flex box-content h-control items-center gap-snug border-b border-line pb-snug">
                    <h3 className="min-w-0 flex-1 truncate text-heading">
                      {selectedFloor.identifier.trim() ? (
                        <span className="mr-compact align-middle font-ui text-body tabular-nums text-ink-muted">
                          {selectedFloor.identifier.trim()}
                        </span>
                      ) : null}
                      {floorLabel}
                    </h3>
                    <Menu>
                      <MenuTrigger asChild>
                        <IconButton
                          icon={MoreHorizontal}
                          label={`Más acciones de ${floorLabel}`}
                          variant="ghost"
                        />
                      </MenuTrigger>
                      <MenuContent>
                        <MenuItem
                          icon={Copy}
                          onSelect={() => duplicateFloor(selectedFloor.id)}
                        >
                          Duplicar nivel
                        </MenuItem>
                        <MenuItem
                          icon={Trash2}
                          tone="danger"
                          onSelect={() => requestRemoveFloor(selectedFloor.id)}
                        >
                          Eliminar nivel
                        </MenuItem>
                      </MenuContent>
                    </Menu>
                  </header>

                  <div className="grid grid-cols-2 gap-snug sm:grid-cols-[minmax(0,1fr)_9rem_9rem]">
                    <Field
                      id={`floor-name-${selectedFloor.id}`}
                      label="Nombre"
                      required
                      error={selectedFloorErrors?.name}
                      className="col-span-2 sm:col-span-1"
                    >
                      <Input
                        size="compact"
                        value={selectedFloor.name}
                        placeholder="Ej. Planta baja"
                        onChange={(event) =>
                          updateFloor(selectedFloor.id, {
                            name: event.target.value,
                          })
                        }
                      />
                    </Field>
                    <Field
                      id={`floor-identifier-${selectedFloor.id}`}
                      label="ID"
                      required
                      error={selectedFloorErrors?.identifier}
                    >
                      <Input
                        size="compact"
                        maxLength={32}
                        value={selectedFloor.identifier}
                        placeholder="PB, P1, SS1"
                        onChange={(event) =>
                          updateFloor(selectedFloor.id, {
                            identifier: event.target.value,
                          })
                        }
                      />
                    </Field>
                    <Field
                      id={`floor-level-${selectedFloor.id}`}
                      label="NPT"
                      optional
                    >
                      <InputGroup
                        size="compact"
                        start={<IconoDeNivel label="Nivel de piso terminado" />}
                        value={selectedFloor.level}
                        placeholder="+3.00"
                        onChange={(event) =>
                          updateFloor(selectedFloor.id, {
                            level: event.target.value,
                          })
                        }
                      />
                    </Field>
                  </div>

                  <div className="flex flex-col gap-snug">
                    {/* Celular: la cantidad arriba y los dos botones debajo, parejos. */}
                    <div className="grid grid-cols-2 items-center gap-snug sm:flex">
                      <h4 className="col-span-2 flex-1 text-label">
                        Locales{" "}
                        <span className="text-ink-muted tabular-nums">
                          ({selectedFloor.units.length})
                        </span>
                      </h4>
                      <Button
                        variant="ghost"
                        size="compact"
                        className="max-sm:border max-sm:border-line max-sm:bg-canvas-raised"
                        onClick={() => setAgregarVariosOpen(true)}
                      >
                        <Icon icon={ListPlus} /> Agregar varios
                        <span className="sr-only"> locales a {floorLabel}</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="compact"
                        onClick={() => addUnit(selectedFloor.id)}
                      >
                        <Icon icon={Plus} /> Agregar local
                        <span className="sr-only"> a {floorLabel}</span>
                      </Button>
                    </div>

                    <TablaDeLocales
                      floor={selectedFloor}
                      floorLabel={floorLabel}
                      unitErrors={selectedFloorErrors?.unitErrors}
                      isUnitHighlighted={isHighlighted}
                      onUpdateUnit={(unitId, patch) =>
                        updateUnit(selectedFloor.id, unitId, patch)
                      }
                      onDuplicateUnit={(unitId) =>
                        duplicateUnit(selectedFloor.id, unitId)
                      }
                      onRemoveUnit={(unitId) =>
                        requestRemoveUnit(selectedFloor.id, unitId)
                      }
                      onReorderUnits={(activeId, overId) =>
                        reorderUnits(selectedFloor.id, activeId, overId)
                      }
                      onMoveUnit={(unitId, delta) =>
                        moveUnit(selectedFloor.id, unitId, delta)
                      }
                    />
                  </div>

                  <AgregarVariosLocales
                    open={agregarVariosOpen}
                    onOpenChange={setAgregarVariosOpen}
                    floorLabel={floorLabel}
                    existingIds={collectStructureIds()}
                    defaults={createDefaultUnit()}
                    onConfirm={(codes, datos) =>
                      addUnits(selectedFloor.id, codes, datos)
                    }
                  />
                </section>
              )}
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        open={pendingDelete != null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title={STRUCTURE_DELETE_CONFIRM.title}
        description={pendingDeleteDescription}
        confirmLabel={STRUCTURE_DELETE_CONFIRM.confirmLabel}
        tone="danger"
        onConfirm={handleConfirmDelete}
      />

      <RequestPlanUpgradeModal
        projectId={projectId}
        surfaceLimit={
          surfaceLimitState.isOverLimit &&
          surfaceLimitState.planSurfaceMaxM2 != null
            ? {
                planSurfaceMaxM2: surfaceLimitState.planSurfaceMaxM2,
                unitsSurfaceM2: surfaceLimitState.unitsSurfaceM2,
              }
            : null
        }
        open={upgradeModalOpen}
        onOpenChange={setUpgradeModalOpen}
      />
    </div>
  );
}

/** Si el nivel tiene algún error (en sus datos o en sus locales). */
function floorHasErrors(errors?: StructureFloorFieldErrors) {
  if (!errors) return false;
  return Boolean(
    errors.name ||
    errors.identifier ||
    Object.keys(errors.unitErrors ?? {}).length > 0,
  );
}
