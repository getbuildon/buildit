"use client"

import { AlertCircle, CheckCircle2, CircleDashed, CircleEllipsis, MessageSquarePlus, type LucideIcon } from "lucide-react"
import { useState } from "react"

import { Button } from "@/library/atoms/button/Button"
import { Checkbox } from "@/library/atoms/checkbox/Checkbox"
import { Icon } from "@/library/atoms/icon/Icon"
import { Textarea } from "@/library/atoms/input/Input"
import { ToggleChip } from "@/library/atoms/toggle-chip/ToggleChip"
import { Field } from "@/library/molecules/field/Field"
import { FileField } from "@/library/molecules/file-field/FileField"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { Select, SelectItem } from "@/library/molecules/select/Select"

import type { CargarAvancePhotoDraft, CargarAvanceTaskDraft, CargarAvanceTaskStatus } from "@/lib/projects/cargarAvance"
import { hechasEnLaCarga, unidadesConFaltantes, type SubtareasDeLaObra } from "@/lib/projects/subtareasDeLaCarga"
import { MAX_PHOTOS_PER_TASK } from "@/lib/progress/progressPhotoConfig"
import { compressProgressPhoto } from "@/lib/progress/progressPhotos.client"

/**
 * Una tarea en «Qué se hizo» de «Cargar avance». Sin cambios es una sola línea; al elegir un
 * estado aparecen las unidades donde aplica, sus subtareas para tildar, y nota y fotos.
 */

export const ESTADOS: { value: CargarAvanceTaskStatus; label: string }[] = [
  { value: "pending", label: "Sin cambios" },
  { value: "in_progress", label: "En proceso" },
  { value: "completed", label: "Completado" },
  { value: "blocked", label: "Bloqueado" },
]
const ICONO: Record<CargarAvanceTaskStatus, LucideIcon> = {
  pending: CircleEllipsis,
  in_progress: CircleDashed,
  completed: CheckCircle2,
  blocked: AlertCircle,
}
const COLOR_DEL_ICONO: Record<CargarAvanceTaskStatus, string> = {
  pending: "text-ink-muted",
  in_progress: "text-fn-caution",
  completed: "text-fn-ok",
  blocked: "text-fn-danger",
}

/* ------------------------------------------------------------------ Nota y fotos */

function NotaYFotos({ borrador, alCambiar }: { borrador: CargarAvanceTaskDraft; alCambiar: (cambio: Partial<CargarAvanceTaskDraft>) => void }) {
  const fotos = borrador.photos
  const bloqueada = borrador.taskStatus === "blocked"
  const [abierta, setAbierta] = useState(false)
  const [procesando, setProcesando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Con texto o bloqueada (hay que contar por qué) la nota está siempre a la vista.
  const conNota = abierta || bloqueada || borrador.comment !== ""

  const agregar = async (archivos: File[]) => {
    setError(null)
    setProcesando(true)
    try {
      const nuevas: CargarAvancePhotoDraft[] = []
      for (const archivo of archivos) {
        const comprimida = await compressProgressPhoto(archivo)
        nuevas.push({
          id: crypto.randomUUID(),
          file: comprimida,
          previewUrl: URL.createObjectURL(comprimida),
          fileName: archivo.name,
          fileSize: comprimida.size,
          fileType: comprimida.type || "image/webp",
        })
      }
      alCambiar({ photos: [...fotos, ...nuevas] })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudieron procesar las fotos.")
    } finally {
      setProcesando(false)
    }
  }

  return (
    <div className="flex flex-col gap-snug">
      {conNota ? (
        <Field label={bloqueada ? "¿Por qué está bloqueada?" : "Nota"} optional={!bloqueada}>
          <Textarea
            value={borrador.comment}
            onChange={(e) => alCambiar({ comment: e.target.value })}
            rows={2}
            autoFocus={abierta}
            placeholder="Qué se hizo, qué falta, qué lo frena…"
          />
        </Field>
      ) : null}
      <FileField
        variant="compact"
        label="Fotos"
        leading={
          conNota ? null : (
            <Button variant="outline" size="compact" onClick={() => setAbierta(true)}>
              <Icon icon={MessageSquarePlus} /> Nota
            </Button>
          )
        }
        files={[
          ...fotos.map((f) => ({ id: f.id, name: f.fileName, previewUrl: f.previewUrl })),
          ...(procesando ? [{ id: "procesando", name: "Preparando foto…", status: "uploading" as const }] : []),
        ]}
        onAdd={(archivos) => void agregar(archivos)}
        onRemove={(id) => {
          const foto = fotos.find((f) => f.id === id)
          if (foto) URL.revokeObjectURL(foto.previewUrl)
          alCambiar({ photos: fotos.filter((f) => f.id !== id) })
        }}
        accept="image/*"
        acceptLabel="JPG, PNG o HEIC"
        multiple
        maxFiles={MAX_PHOTOS_PER_TASK}
        capture="environment"
        disabled={procesando}
      />
      {error ? (
        <p role="alert" className="text-meta text-fn-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ Subtareas */

function Subtareas({
  tareaId,
  borrador,
  datos,
  unidades,
  etiquetaDeUnidad,
  alCambiar,
}: {
  tareaId: string
  borrador: CargarAvanceTaskDraft
  datos: SubtareasDeLaObra
  /** Las unidades marcadas, en orden. */
  unidades: string[]
  etiquetaDeUnidad: (id: string) => string
  alCambiar: (cambio: Partial<CargarAvanceTaskDraft>) => void
}) {
  const [porUnidad, setPorUnidad] = useState(false)
  const lista = datos.lista?.[tareaId] ?? []
  const hechas = new Map(unidades.map((u) => [u, hechasEnLaCarga(datos, borrador, u, tareaId)]))
  const faltan = lista.some((s) => unidades.some((u) => !hechas.get(u)!.has(s.id)))
  const separadas = porUnidad && unidades.length > 1
  const idDelTitulo = `subtareas-${tareaId}`

  const marcar = (subtareaId: string, donde: string[], hecha: boolean) => {
    const subtareas = { ...borrador.subtareas }
    for (const u of donde) subtareas[u] = { ...subtareas[u], [subtareaId]: hecha }
    alCambiar({ subtareas })
  }

  return (
    <div role="group" aria-labelledby={idDelTitulo} className="flex flex-col gap-compact">
      <div className="flex min-h-control-compact items-center justify-between gap-snug">
        <p id={idDelTitulo} className="text-label">
          Subtareas
        </p>
        {unidades.length > 1 ? (
          <Button variant="ghost" size="compact" onClick={() => setPorUnidad(!porUnidad)}>
            {porUnidad ? "Marcar juntas" : "Marcar por local"}
          </Button>
        ) : null}
      </div>

      {separadas ? (
        <div className="relative overflow-x-auto rounded-control border border-line">
          <table className="w-full text-body">
            <thead>
              <tr className="border-b border-line text-meta text-ink-muted">
                <th scope="col" className="px-group py-compact text-left font-regular">
                  Subtarea
                </th>
                {unidades.map((u) => (
                  <th key={u} scope="col" className="px-snug py-compact text-center font-regular whitespace-nowrap">
                    {etiquetaDeUnidad(u)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lista.map((s) => (
                <tr key={s.id} className="border-b border-line last:border-b-0">
                  <th scope="row" className="min-w-40 px-group py-snug text-left font-regular">
                    {s.name}
                  </th>
                  {unidades.map((u) => (
                    <td key={u} className="px-snug py-snug text-center">
                      <Checkbox
                        className="align-middle"
                        aria-label={`${s.name} en ${etiquetaDeUnidad(u)}`}
                        checked={hechas.get(u)!.has(s.id)}
                        onCheckedChange={(v) => marcar(s.id, [u], v === true)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-control border border-line">
          {lista.map((s) => {
            const donde = unidades.filter((u) => hechas.get(u)!.has(s.id))
            const enAlgunas = donde.length > 0 && donde.length < unidades.length
            return (
              <li key={s.id}>
                <label className="motion-color flex min-h-control cursor-pointer items-center gap-snug px-group py-compact text-body hover:bg-surface-hover">
                  <Checkbox
                    checked={enAlgunas ? "indeterminate" : donde.length > 0}
                    // «Algunas» pasa a todas; con todas, se desmarca en todas.
                    onCheckedChange={(v) => marcar(s.id, unidades, v === true)}
                  />
                  <span className="min-w-0 flex-1">{s.name}</span>
                  {enAlgunas ? <span className="text-meta text-ink-muted">solo en {donde.map(etiquetaDeUnidad).join(", ")}</span> : null}
                </label>
              </li>
            )
          })}
        </ul>
      )}

      {borrador.taskStatus === "completed" && faltan ? (
        <p role="alert" className="text-meta text-fn-danger">
          Para completar la tarea tienen que estar todas las subtareas hechas
          {unidades.length > 1 ? " en cada local" : ""}.
        </p>
      ) : null}
      {borrador.taskStatus === "in_progress" && !faltan ? (
        <div className="flex flex-wrap items-center gap-compact">
          <span className="text-meta text-ink-muted">Están todas hechas.</span>
          <Button variant="ghost" size="compact" onClick={() => alCambiar({ taskStatus: "completed" })}>
            <Icon icon={CheckCircle2} /> Marcar completado
          </Button>
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ La tarea */

export function TareaDeLaCarga({
  tareaId,
  nombre,
  borrador,
  unidades,
  etiquetaDeUnidad,
  yaCompletada,
  subtareas,
  alCambiar,
}: {
  tareaId: string
  nombre: string
  borrador: CargarAvanceTaskDraft
  /** Las unidades elegidas donde está la tarea, en orden. */
  unidades: string[]
  etiquetaDeUnidad: (id: string) => string
  yaCompletada: (unidadId: string) => boolean
  subtareas?: SubtareasDeLaObra
  alCambiar: (cambio: Partial<CargarAvanceTaskDraft>) => void
}) {
  const estado = borrador.taskStatus
  const cargables = unidades.filter((u) => !yaCompletada(u))
  const marcadas = unidades.filter((u) => borrador.targetUnitIds.includes(u))
  const total = subtareas?.totales[tareaId] ?? 0
  const sePuedenTildar = total > 0 && Boolean(subtareas?.lista)
  // Con un servidor viejo no llega la lista para tildar: ahí «Completado» queda cerrado si faltan.
  const faltanSinLista = total > 0 && !sePuedenTildar && unidadesConFaltantes(subtareas, borrador, marcadas, tareaId).length > 0
  const opciones = ESTADOS.map((e) => ({ ...e, disabled: e.value === "completed" && faltanSinLista && estado !== "completed" }))

  const elegirEstado = (valor: string) => {
    const taskStatus = valor as CargarAvanceTaskStatus
    alCambiar({ taskStatus, ...(marcadas.length === 0 ? { targetUnitIds: cargables } : {}) })
  }
  const alternarUnidad = (id: string, marcada: boolean) => {
    const siguientes = marcada ? [...marcadas, id] : marcadas.filter((u) => u !== id)
    // Sin ninguna unidad no hay nada que cargar: vuelve a «Sin cambios».
    alCambiar(siguientes.length === 0 ? { taskStatus: "pending", targetUnitIds: cargables } : { targetUnitIds: siguientes })
  }

  return (
    <li className="flex flex-col gap-group py-group first:pt-0 last:pb-0">
      <div className="flex flex-col gap-compact lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-compact">
          <Icon icon={ICONO[estado]} className={COLOR_DEL_ICONO[estado]} />
          <p className="truncate text-label">{nombre}</p>
        </div>
        <Segmented
          size="compact"
          label={`Estado de ${nombre}`}
          value={estado}
          onValueChange={elegirEstado}
          options={opciones}
          className="hidden self-start sm:inline-flex lg:self-auto"
        />
        {/* En el celular los 4 estados no entran en una fila: lista desplegable. */}
        <Select size="compact" aria-label={`Estado de ${nombre}`} value={estado} onValueChange={elegirEstado} className="sm:hidden">
          {opciones.map((o) => (
            <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </SelectItem>
          ))}
        </Select>
      </div>

      {estado !== "pending" ? (
        <div className="flex flex-col gap-group sm:pl-6">
          {unidades.length > 1 ? (
            <div role="group" aria-label={`Locales de ${nombre}`} className="flex flex-wrap items-center gap-compact">
              {unidades.map((u) => {
                const completada = yaCompletada(u)
                return (
                  <ToggleChip
                    key={u}
                    pressed={borrador.targetUnitIds.includes(u)}
                    onPressedChange={(v) => alternarUnidad(u, v)}
                    disabled={completada}
                    meta={
                      completada
                        ? "ya completada"
                        : sePuedenTildar && subtareas
                          ? `${hechasEnLaCarga(subtareas, borrador, u, tareaId).size} de ${total}`
                          : undefined
                    }
                  >
                    {etiquetaDeUnidad(u)}
                  </ToggleChip>
                )
              })}
            </div>
          ) : null}

          {faltanSinLista ? <p className="text-meta text-ink-muted">Faltan subtareas: para completar la tarea tienen que estar todas hechas.</p> : null}
          {sePuedenTildar && subtareas && estado !== "blocked" ? (
            <Subtareas tareaId={tareaId} borrador={borrador} datos={subtareas} unidades={marcadas} etiquetaDeUnidad={etiquetaDeUnidad} alCambiar={alCambiar} />
          ) : null}
          <NotaYFotos borrador={borrador} alCambiar={alCambiar} />
        </div>
      ) : null}
    </li>
  )
}
