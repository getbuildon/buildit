"use client"

import { ImageUp, Trash2 } from "lucide-react"
import { useRef, useState } from "react"

import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Spinner } from "@/library/atoms/spinner/Spinner"
import { Field } from "@/library/molecules/field/Field"
import { FileField } from "@/library/molecules/file-field/FileField"

import {
  compressPortalNewsImage,
  revokePortalNewsPreview,
  type PortalNewsImageDraft,
} from "@/lib/projects/portalNewsPhoto.client"

/** Además de image/*, por extensión: hay navegadores que mandan las HEIC sin tipo. */
const TIPOS_ACEPTADOS = "image/*,.jpg,.jpeg,.png,.webp,.gif,.heic,.heif"

/**
 * La foto de una novedad: una sola, obligatoria. Se ve grande, con la proporción con la que
 * la ven los clientes, y se reemplaza o se quita desde ahí. Se comprime al elegirla y recién
 * se sube al guardar. Quitarla borra tanto la nueva como la que ya estaba guardada.
 */
export function ImagenDeNovedad({
  borrador,
  imagenGuardada,
  error,
  alElegir,
  alQuitar,
}: {
  borrador: PortalNewsImageDraft | null
  /** La URL que ya está en el portal (null si no tiene o si se quitó). */
  imagenGuardada: string | null
  /** Error que viene de afuera: falta la imagen o no se pudo subir. */
  error?: string
  alElegir: (borrador: PortalNewsImageDraft) => void
  alQuitar: () => void
}) {
  const [procesando, setProcesando] = useState(false)
  const [errorPropio, setErrorPropio] = useState<string | null>(null)
  const elegirOtra = useRef<HTMLInputElement>(null)

  const elegir = async (archivo: File | undefined) => {
    if (!archivo || procesando) return
    setErrorPropio(null)
    setProcesando(true)
    try {
      const comprimida = await compressPortalNewsImage(archivo)
      revokePortalNewsPreview(borrador)
      alElegir({
        file: comprimida,
        previewUrl: URL.createObjectURL(comprimida),
        fileName: archivo.name,
        fileSize: comprimida.size,
        fileType: comprimida.type || "image/webp",
      })
    } catch (caught) {
      setErrorPropio(caught instanceof Error ? caught.message : "No se pudo procesar la imagen.")
    } finally {
      setProcesando(false)
    }
  }

  const quitar = () => {
    if (procesando) return
    revokePortalNewsPreview(borrador)
    setErrorPropio(null)
    alQuitar()
  }

  const vistaPrevia = borrador?.previewUrl ?? imagenGuardada

  return (
    <Field
      label="Foto"
      required
      error={errorPropio ?? error}
      description={
        procesando ? (
          <span className="inline-flex items-center gap-related">
            <Spinner size="xs" label="Comprimiendo la foto" />
            <span aria-hidden>Comprimiendo la foto…</span>
          </span>
        ) : (
          "Va de fondo, con el título y el texto encima."
        )
      }
    >
      {vistaPrevia ? (
        <div className="flex flex-col gap-snug">
          <div className="overflow-hidden rounded-control border border-line bg-canvas-sunken">
            {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local o del almacenamiento */}
            <img src={vistaPrevia} alt="Foto de la novedad" className="aspect-video w-full object-cover" />
          </div>
          <div className="flex flex-wrap gap-compact">
            <Button
              variant="outline"
              size="compact"
              disabled={procesando}
              onClick={() => elegirOtra.current?.click()}
            >
              <Icon icon={ImageUp} /> Reemplazar
            </Button>
            <Button variant="ghost" size="compact" disabled={procesando} onClick={quitar}>
              <Icon icon={Trash2} /> Quitar
            </Button>
          </div>
          <input
            ref={elegirOtra}
            type="file"
            accept={TIPOS_ACEPTADOS}
            tabIndex={-1}
            aria-hidden
            className="sr-only"
            onChange={(event) => {
              void elegir(event.target.files?.[0])
              event.target.value = ""
            }}
          />
        </div>
      ) : (
        <FileField
          files={procesando ? [{ id: "procesando", name: "Procesando la foto…", status: "uploading" }] : []}
          onAdd={(elegidos) => void elegir(elegidos[0])}
          onRemove={quitar}
          accept={TIPOS_ACEPTADOS}
          acceptLabel="JPG, PNG, WebP o HEIC"
          maxSizeMB={10}
          maxFiles={1}
          disabled={procesando}
        />
      )}
    </Field>
  )
}
