"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/library/atoms/button/Button";
import { Input } from "@/library/atoms/input/Input";
import { Dialog, DialogContent } from "@/library/molecules/dialog/Dialog";
import { Field } from "@/library/molecules/field/Field";
import { InputGroup } from "@/library/molecules/input-group/InputGroup";
import { Notice } from "@/library/molecules/notice/Notice";
import { Select, SelectItem } from "@/library/molecules/select/Select";
import { SelectorDeTipo } from "@/components/projects/new/steps/estructura/SelectorDeTipo";
import {
  generarIdsCorrelativos,
  normalizarId,
  resumirIds,
} from "@/components/projects/new/steps/estructura/numeracionDeLocales";
import {
  finalizeTotalSurfaceInput,
  normalizeTotalSurfaceInput,
} from "@/lib/projects/totalSurfaceInput";
import type { StructureUnitDraft } from "@/lib/projects/createProjectDraft";
import {
  getUnitVariantField,
  getUnitVariantFieldLabel,
  isUnitTypeGroupId,
  isUnitVariantFieldEnabled,
  OFFICE_SIZE_OPTIONS,
  UNIT_ROOM_COUNT_OPTIONS,
} from "@/lib/projects/unitTypes";

const MAXIMO = 100;
const FORMULARIO = "agregar-varios-locales";

/** Lo que se carga igual en todos los locales nuevos (el ID cambia en cada uno). */
export type DatosDeVariosLocales = Pick<
  StructureUnitDraft,
  "type" | "typeCategory" | "squareMeters" | "roomCount" | "officeSize"
>;

type AgregarVariosLocalesProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  floorLabel: string;
  /** IDs de niveles y locales que ya hay en la obra, para avisar si se repiten. */
  existingIds: string[];
  /** Valores iniciales del tipo: los mismos que trae un local nuevo. */
  defaults: DatosDeVariosLocales;
  onConfirm: (codes: string[], datos: DatosDeVariosLocales) => void;
};

/** Diálogo para cargar de una vez varios locales con IDs correlativos en el nivel elegido. */
export function AgregarVariosLocales({
  open,
  onOpenChange,
  ...props
}: AgregarVariosLocalesProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* El formulario se monta al abrir, así cada vez arranca limpio. */}
      {open ? (
        <Formulario {...props} onClose={() => onOpenChange(false)} />
      ) : null}
    </Dialog>
  );
}

function Formulario({
  floorLabel,
  existingIds,
  defaults,
  onConfirm,
  onClose,
}: Omit<AgregarVariosLocalesProps, "open" | "onOpenChange"> & {
  onClose: () => void;
}) {
  const [cantidad, setCantidad] = useState("");
  const [primero, setPrimero] = useState("");
  // Solo los datos comunes: el resto (id, código, imágenes) lo pone cada local.
  const [datos, setDatos] = useState<DatosDeVariosLocales>(() => ({
    type: defaults.type,
    typeCategory: defaults.typeCategory,
    squareMeters: defaults.squareMeters,
    roomCount: defaults.roomCount,
    officeSize: defaults.officeSize,
  }));
  const [mostrarErrores, setMostrarErrores] = useState(false);

  const numero = Number(cantidad);
  const cantidadValida =
    /^\d+$/.test(cantidad) && numero >= 1 && numero <= MAXIMO;
  const ids = cantidadValida ? generarIdsCorrelativos(primero, numero) : [];

  const tomados = new Set(existingIds.map(normalizarId).filter(Boolean));
  const repetidos = ids.filter((id) => tomados.has(normalizarId(id)));

  const errorCantidad =
    mostrarErrores && !cantidadValida
      ? `Ingresá un número entre 1 y ${MAXIMO}.`
      : undefined;
  const errorPrimero =
    mostrarErrores && !primero.trim() ? "El primer ID es obligatorio." : undefined;

  const variantField = getUnitVariantField(datos.type);
  const variantValue =
    variantField === "officeSize" ? datos.officeSize : datos.roomCount;

  const confirmar = (event: FormEvent) => {
    event.preventDefault();
    if (ids.length === 0) {
      setMostrarErrores(true);
      return;
    }
    onConfirm(ids, {
      ...datos,
      squareMeters: finalizeTotalSurfaceInput(datos.squareMeters),
    });
    onClose();
  };

  const etiquetaConfirmar = !cantidadValida
    ? "Agregar locales"
    : numero === 1
      ? "Agregar 1 local"
      : `Agregar ${numero} locales`;

  return (
    <DialogContent
      title="Agregar varios locales"
      description={`Se agregan al final de ${floorLabel}. Después podés cambiar cada uno en la tabla.`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form={FORMULARIO}>
            {etiquetaConfirmar}
          </Button>
        </>
      }
    >
      <form
        id={FORMULARIO}
        onSubmit={confirmar}
        noValidate
        className="flex flex-col gap-group"
      >
        <div className="grid grid-cols-1 gap-snug sm:grid-cols-2">
          <Field
            id="varios-cantidad"
            label="Cantidad"
            required
            error={errorCantidad}
          >
            <Input
              size="compact"
              inputMode="numeric"
              maxLength={3}
              value={cantidad}
              placeholder="Ej. 8"
              onChange={(event) =>
                setCantidad(event.target.value.replace(/\D/g, ""))
              }
            />
          </Field>
          <Field
            id="varios-primer-id"
            label="Primer ID"
            required
            error={errorPrimero}
          >
            <Input
              size="compact"
              maxLength={32}
              value={primero}
              placeholder="Ej. 801"
              onChange={(event) => setPrimero(event.target.value)}
            />
          </Field>
        </div>

        {/* Vista previa de los IDs que se van a crear. */}
        <p
          aria-live="polite"
          className="text-body text-ink-muted"
        >
          {ids.length === 0
            ? "Si el primer ID termina en un número, los siguientes siguen desde ahí (801, 802…)."
            : ids.length === 1
              ? `Se va a crear ${ids[0]}.`
              : `Se van a crear ${resumirIds(ids)}.`}
        </p>

        {repetidos.length > 0 ? (
          <Notice tone="caution">
            {repetidos.length === 1
              ? `El ID ${repetidos[0]} ya está en uso en el proyecto.`
              : `Estos IDs ya están en uso en el proyecto: ${resumirIds(repetidos)}.`}{" "}
            Podés agregarlos igual y cambiarlos después.
          </Notice>
        ) : null}

        <div className="grid grid-cols-1 gap-snug sm:grid-cols-3">
          <Field id="varios-tipo" label="Tipo">
            <SelectorDeTipo
              className="block"
              value={datos.type}
              groupId={datos.typeCategory}
              onValueChange={(type, groupId) =>
                setDatos((actual) => ({
                  ...actual,
                  type,
                  typeCategory: isUnitTypeGroupId(groupId)
                    ? groupId
                    : actual.typeCategory,
                  // Misma regla que al cambiar el tipo en la tabla.
                  roomCount: type === "Departamento" ? actual.roomCount : "",
                  officeSize: type === "Departamento" ? "" : actual.officeSize,
                }))
              }
            />
          </Field>
          <Field id="varios-m2" label="m²" optional>
            <InputGroup
              size="compact"
              end="m²"
              inputMode="decimal"
              value={datos.squareMeters}
              placeholder="45,50"
              onChange={(event) =>
                setDatos((actual) => ({
                  ...actual,
                  squareMeters: normalizeTotalSurfaceInput(event.target.value),
                }))
              }
              onBlur={() =>
                setDatos((actual) => ({
                  ...actual,
                  squareMeters: finalizeTotalSurfaceInput(actual.squareMeters),
                }))
              }
            />
          </Field>
          {isUnitVariantFieldEnabled(datos.type) ? (
            <Field
              id="varios-variante"
              label={getUnitVariantFieldLabel(datos.type)}
              optional
            >
              <Select
                size="compact"
                value={variantValue || undefined}
                placeholder={variantField === "officeSize" ? "Tamaño" : "Amb."}
                onValueChange={(value) =>
                  setDatos((actual) =>
                    variantField === "officeSize"
                      ? { ...actual, officeSize: value }
                      : { ...actual, roomCount: value },
                  )
                }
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
            </Field>
          ) : null}
        </div>
      </form>
    </DialogContent>
  );
}
