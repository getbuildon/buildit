"use client"

import { useRef, useState, type ChangeEvent, type DragEvent } from "react"
import { Eye, ImagePlus, ImageUp, Trash2 } from "lucide-react"
import { Icon } from "@/library/atoms/icon/Icon"
import { Spinner } from "@/library/atoms/spinner/Spinner"
import { Tooltip } from "@/library/atoms/tooltip/Tooltip"
import { cn } from "@/library/lib/cn"
import { Dialog, DialogContent } from "@/library/molecules/dialog/Dialog"
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/library/molecules/menu/Menu"
import {
  compressUnitPlanPhoto,
  revokeUnitRenderPreview,
  type UnitRenderImageDraft,
} from "@/lib/projects/unitPlanPhoto.client"

type AdjuntarImagenProps = {
  value: UnitRenderImageDraft | null
  existingUrl?: string | null
  onChange: (value: UnitRenderImageDraft | null) => void
  onRemoveExisting?: () => void
  /** «Planta» o «Render»: lo que dice el tooltip. */
  titulo: string
  /** Para el lector de pantalla: «planta del local 101». */
  descripcion: string
  disabled?: boolean
}

/**
 * Casillero chico para la imagen de un local (planta o render). Vacío: un cuadrado punteado
 * que abre el selector (o recibe la imagen arrastrada). Con imagen: la miniatura, que abre
 * «Ver», «Reemplazar» y «Quitar». Comprime la foto antes de guardarla.
 */
export function AdjuntarImagen({
  value,
  existingUrl = null,
  onChange,
  onRemoveExisting,
  titulo,
  descripcion,
  disabled = false,
}: AdjuntarImagenProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [viendo, setViendo] = useState(false)
  const [encima, setEncima] = useState(false)

  const previewUrl = value?.previewUrl ?? existingUrl

  const handleFile = async (file: File | null) => {
    if (!file || disabled || processing) return

    setError(null)

    if (!file.type.startsWith("image/")) {
      setError(`"${file.name}" no es una imagen válida.`)
      return
    }

    setProcessing(true)

    try {
      const compressed = await compressUnitPlanPhoto(file)
      revokeUnitRenderPreview(value)
      onChange({
        file: compressed,
        previewUrl: URL.createObjectURL(compressed),
        fileName: file.name,
        fileSize: compressed.size,
        fileType: compressed.type || "image/webp",
      })
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : "No se pudo procesar la imagen."
      setError(message)
    } finally {
      setProcessing(false)
    }
  }

  const handleSelectFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    event.target.value = ""
    await handleFile(file)
  }

  const handleRemove = () => {
    if (value) {
      revokeUnitRenderPreview(value)
      onChange(null)
    } else if (existingUrl) {
      onRemoveExisting?.()
    }
    setError(null)
  }

  const soltar = (event: DragEvent) => {
    event.preventDefault()
    setEncima(false)
    void handleFile(event.dataTransfer.files?.[0] ?? null)
  }
  const arrastre = {
    onDragOver: (event: DragEvent) => {
      if (disabled) return
      event.preventDefault()
      setEncima(true)
    },
    onDragLeave: () => setEncima(false),
    onDrop: soltar,
  }
  const casillero = cn(
    "focus-ring motion-color relative grid size-8 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-control",
    error && "ring-2 ring-fn-danger-solid",
    encima && "ring-2 ring-action",
  )

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        tabIndex={-1}
        aria-hidden
        accept="image/jpeg,image/png,image/webp,image/heic,image/*"
        className="sr-only"
        disabled={disabled || processing}
        onChange={handleSelectFiles}
      />

      {processing ? (
        <span className={cn(casillero, "cursor-default border border-line")}>
          <Spinner size="xs" label="Procesando imagen" />
        </span>
      ) : previewUrl ? (
        <Menu>
          <Tooltip content={error ?? titulo}>
            <MenuTrigger asChild>
              <button
                type="button"
                aria-label={`${descripcion}: ver, reemplazar o quitar`}
                disabled={disabled}
                className={cn(casillero, "border border-line hover:border-line-strong")}
                {...arrastre}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previewUrl} alt="" className="size-full object-cover" />
              </button>
            </MenuTrigger>
          </Tooltip>
          <MenuContent align="start">
            <MenuItem icon={Eye} onSelect={() => setViendo(true)}>
              Ver
            </MenuItem>
            <MenuItem icon={ImageUp} onSelect={() => inputRef.current?.click()}>
              Reemplazar
            </MenuItem>
            <MenuItem icon={Trash2} tone="danger" onSelect={handleRemove}>
              Quitar
            </MenuItem>
          </MenuContent>
        </Menu>
      ) : (
        <Tooltip content={error ?? `Adjuntar ${titulo.toLowerCase()}`}>
          <button
            type="button"
            aria-label={`Adjuntar ${descripcion}`}
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className={cn(
              casillero,
              "border border-dashed border-line-strong text-ink-subtle hover:border-action hover:text-action-text",
            )}
            {...arrastre}
          >
            <Icon icon={ImagePlus} size="sm" />
          </button>
        </Tooltip>
      )}

      {error ? (
        <span role="alert" className="sr-only">
          {error}
        </span>
      ) : null}

      {previewUrl ? (
        <Dialog open={viendo} onOpenChange={setViendo}>
          <DialogContent title={titulo} description={descripcion} size="wide">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewUrl} alt={descripcion} className="max-h-[70vh] w-full rounded-control object-contain" />
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  )
}
