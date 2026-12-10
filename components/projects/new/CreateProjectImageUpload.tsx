"use client"

import { useMemo, useRef, useState } from "react"
import { ImageUp, Trash2 } from "lucide-react"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Spinner } from "@/library/atoms/spinner/Spinner"
import { Field } from "@/library/molecules/field/Field"
import { FileField, type FileItem } from "@/library/molecules/file-field/FileField"
import {
  compressProjectCoverPhoto,
  revokeProjectCoverPreview,
  type ProjectCoverImageDraft,
} from "@/lib/projects/projectCoverPhoto.client"

type CreateProjectImageUploadProps = {
  value: ProjectCoverImageDraft | null
  onChange: (value: ProjectCoverImageDraft | null) => void
  existingCoverUrl?: string | null
  onExistingCoverRemove?: () => void
  disabled?: boolean
}

const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/*"
const COVER_ID = "imagen-de-la-obra"

/**
 * Imagen de portada de la obra (opcional). Se elige o se arrastra; antes de guardarla se
 * comprime en el navegador. Muestra la imagen nueva o, si no hay, la que ya tenía el
 * borrador, grande, con «Reemplazar» y «Quitar» debajo.
 */
export function CreateProjectImageUpload({
  value,
  onChange,
  existingCoverUrl = null,
  onExistingCoverRemove,
  disabled = false,
}: CreateProjectImageUploadProps) {
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const elegirOtra = useRef<HTMLInputElement>(null)

  const previewUrl = value?.previewUrl ?? existingCoverUrl
  const files = useMemo<FileItem[]>(
    () =>
      previewUrl
        ? [{ id: COVER_ID, name: value?.fileName ?? "Imagen de la obra", previewUrl }]
        : [],
    [previewUrl, value?.fileName],
  )

  const handleFile = async (file: File | undefined) => {
    if (!file || disabled || processing) return

    setError(null)

    if (!file.type.startsWith("image/")) {
      setError(`«${file.name}» no es una imagen válida.`)
      return
    }

    setProcessing(true)

    try {
      const compressed = await compressProjectCoverPhoto(file)
      revokeProjectCoverPreview(value)
      onChange({
        file: compressed,
        previewUrl: URL.createObjectURL(compressed),
        fileName: file.name,
        fileSize: compressed.size,
        fileType: compressed.type || "image/webp",
      })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo procesar la imagen.")
    } finally {
      setProcessing(false)
    }
  }

  const handleRemove = () => {
    revokeProjectCoverPreview(value)
    onChange(null)
    onExistingCoverRemove?.()
    setError(null)
  }

  return (
    <Field
      label="Imagen de la obra"
      optional
      error={error ?? undefined}
      description={
        processing ? (
          <span className="inline-flex items-center gap-related">
            <Spinner size="xs" label="Comprimiendo imagen" />
            <span aria-hidden>Comprimiendo imagen…</span>
          </span>
        ) : undefined
      }
    >
      {previewUrl ? (
        <div className="flex flex-col gap-snug">
          <div className="overflow-hidden rounded-control border border-line bg-canvas-sunken">
            {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local o del almacenamiento */}
            <img src={previewUrl} alt="Imagen de la obra" className="aspect-video w-full object-cover" />
          </div>
          <div className="flex flex-wrap gap-compact">
            <Button
              variant="outline"
              size="compact"
              disabled={disabled || processing}
              onClick={() => elegirOtra.current?.click()}
            >
              <Icon icon={ImageUp} /> Reemplazar
            </Button>
            <Button variant="ghost" size="compact" disabled={disabled || processing} onClick={handleRemove}>
              <Icon icon={Trash2} /> Quitar
            </Button>
          </div>
          <input
            ref={elegirOtra}
            type="file"
            accept={ACCEPT}
            tabIndex={-1}
            aria-hidden
            className="sr-only"
            onChange={(event) => {
              void handleFile(event.target.files?.[0])
              event.target.value = ""
            }}
          />
        </div>
      ) : (
        <FileField
          files={files}
          onAdd={(added) => void handleFile(added[0])}
          onRemove={handleRemove}
          accept={ACCEPT}
          acceptLabel="JPG, PNG, WebP o HEIC"
          maxSizeMB={20}
          maxFiles={1}
          disabled={disabled || processing}
        />
      )}
    </Field>
  )
}
