"use client"

import * as DialogPrimitive from "@radix-ui/react-dialog"
import { ChevronLeft, ChevronRight, ImageOff, X, ZoomIn, ZoomOut } from "lucide-react"
import { useRef, useState, type MouseEvent, type PointerEvent, type ReactNode, type TouchEvent } from "react"
import { IconButton } from "../../atoms/button/IconButton"
import { Icon } from "../../atoms/icon/Icon"
import { cn } from "../../lib/cn"

export type ViewerPhoto = { id: string; src: string; alt: string }

export type PhotoViewerProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  photos: ViewerPhoto[]
  /** Obligatorio: es lo que anuncia el lector de pantalla al abrir. */
  title: string
  description?: ReactNode
  /** Una foto no cargó (por ejemplo, venció su enlace). */
  onPhotoError?: (photo: ViewerPhoto) => void
}

/** Cuánto hay que deslizar el dedo para pasar de foto. */
const SWIPE_PX = 48
/** Menos que esto es un clic; más, arrastrar la foto ampliada. */
const DRAG_PX = 4

/**
 * Visor de fotos a pantalla completa, siempre oscuro para que mande la foto.
 * Se pasa con las flechas (en pantalla o del teclado), deslizando o desde las miniaturas.
 * Un clic amplía en ese punto y otro vuelve; ampliada, se mueve arrastrando.
 */
export function PhotoViewer({ open, onOpenChange, photos, title, description, onPhotoError }: PhotoViewerProps) {
  return (
    <DialogPrimitive.Root open={open && photos.length > 0} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        {/* Se monta de nuevo en cada apertura: arranca siempre en la primera foto. */}
        <Viewer photos={photos} title={title} description={description} onPhotoError={onPhotoError} />
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function Viewer({ photos, title, description, onPhotoError }: Pick<PhotoViewerProps, "photos" | "title" | "description" | "onPhotoError">) {
  const content = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const dragged = useRef(false)
  const [index, setIndex] = useState(0)
  const [zoomed, setZoomed] = useState(false)
  // Por dirección y no por foto: si llega un enlace nuevo, se vuelve a intentar.
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set())

  const current = Math.min(index, photos.length - 1)
  const photo = photos[current]
  const many = photos.length > 1
  if (!photo) return null
  const broken = failed.has(photo.src)

  const go = (next: number) => {
    setZoomed(false)
    setIndex((next + photos.length) % photos.length)
  }

  /** Amplía dejando a la vista el punto tocado (sin punto, el centro). */
  const toggleZoom = (x = 0.5, y = 0.5) => {
    setZoomed(!zoomed)
    if (zoomed) return
    requestAnimationFrame(() => {
      const el = stage.current
      if (el) el.scrollTo(x * el.scrollWidth - el.clientWidth / 2, y * el.scrollHeight - el.clientHeight / 2)
    })
  }

  const onPhotoClick = (e: MouseEvent<HTMLImageElement>) => {
    if (dragged.current) return
    const box = e.currentTarget.getBoundingClientRect()
    toggleZoom((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height)
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    dragged.current = false
    if (!zoomed || e.pointerType !== "mouse" || e.button !== 0) return
    drag.current = { x: e.clientX, y: e.clientY, left: e.currentTarget.scrollLeft, top: e.currentTarget.scrollTop }
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const from = drag.current
    if (!from) return
    const dx = e.clientX - from.x
    const dy = e.clientY - from.y
    if (Math.hypot(dx, dy) > DRAG_PX) dragged.current = true
    e.currentTarget.scrollTo(from.left - dx, from.top - dy)
  }
  const endDrag = () => {
    drag.current = null
  }

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0]
    // Con dos dedos se está ampliando con el gesto del teléfono.
    touch.current = many && !zoomed && t && e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null
  }
  const onTouchEnd = (e: TouchEvent) => {
    const from = touch.current
    const t = e.changedTouches[0]
    touch.current = null
    if (!from || !t) return
    const dx = t.clientX - from.x
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(t.clientY - from.y)) go(current + (dx < 0 ? 1 : -1))
  }

  return (
    <DialogPrimitive.Content
      ref={content}
      data-theme="oscuro"
      data-slot="photo-viewer"
      tabIndex={-1}
      {...(description ? {} : { "aria-describedby": undefined })}
      onOpenAutoFocus={(e) => {
        // El foco va al visor: las flechas del teclado andan enseguida y ningún botón queda marcado.
        e.preventDefault()
        content.current?.focus()
      }}
      onKeyDown={(e) => {
        if (!many || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return
        e.preventDefault()
        go(current + (e.key === "ArrowRight" ? 1 : -1))
      }}
      className="fixed inset-0 z-(--z-modal) flex flex-col bg-canvas-sunken pb-[env(safe-area-inset-bottom)] text-ink outline-none [--motion-rise-from:0px] data-[state=open]:animate-enter"
    >
      <header className="flex items-center gap-snug px-group py-snug">
        <div className="min-w-0 flex-1">
          <DialogPrimitive.Title className="truncate text-label">{title}</DialogPrimitive.Title>
          {description ? <DialogPrimitive.Description className="truncate text-meta text-ink-soft">{description}</DialogPrimitive.Description> : null}
        </div>
        {many ? (
          <p aria-live="polite" className="shrink-0 text-meta text-ink-soft tabular-nums">
            <span className="sr-only">Foto </span>
            {current + 1} de {photos.length}
          </p>
        ) : null}
        <IconButton
          icon={zoomed ? ZoomOut : ZoomIn}
          label={zoomed ? "Ver la foto entera" : "Ampliar"}
          tooltip={false}
          disabled={broken}
          onClick={() => toggleZoom()}
        />
        <DialogPrimitive.Close asChild>
          <IconButton icon={X} label="Cerrar" tooltip={false} />
        </DialogPrimitive.Close>
      </header>

      <div className="relative min-h-0 flex-1">
        <div
          ref={stage}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerLeave={endDrag}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          className={cn("absolute inset-0", zoomed ? "[scrollbar-width:none] overflow-auto" : "overflow-hidden")}
        >
          {broken ? (
            <div role="alert" className="flex size-full flex-col items-center justify-center gap-compact text-body text-ink-muted">
              <Icon icon={ImageOff} size="md" />
              No se pudo cargar esta foto.
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- la librería no depende de Next
            <img
              key={photo.src}
              src={photo.src}
              alt={photo.alt}
              draggable={false}
              onClick={onPhotoClick}
              onError={() => {
                setFailed((before) => new Set(before).add(photo.src))
                onPhotoError?.(photo)
              }}
              className={cn("max-w-none object-contain select-none", zoomed ? "size-[250%] cursor-zoom-out" : "size-full cursor-zoom-in")}
            />
          )}
        </div>
        {many ? (
          <>
            <IconButton
              icon={ChevronLeft}
              label="Foto anterior"
              variant="outline"
              tooltip={false}
              onClick={() => go(current - 1)}
              className="absolute top-1/2 left-snug -translate-y-1/2"
            />
            <IconButton
              icon={ChevronRight}
              label="Foto siguiente"
              variant="outline"
              tooltip={false}
              onClick={() => go(current + 1)}
              className="absolute top-1/2 right-snug -translate-y-1/2"
            />
          </>
        ) : null}
      </div>

      {many ? (
        <ul aria-label="Todas las fotos" className="relative flex shrink-0 gap-compact overflow-x-auto px-group py-snug">
          {photos.map((p, i) => (
            <li key={p.id} className="shrink-0 first:ml-auto last:mr-auto">
              <button
                type="button"
                aria-label={`Ver foto ${i + 1}`}
                aria-current={i === current ? "true" : undefined}
                onClick={() => go(i)}
                className={cn(
                  "focus-ring motion-color block size-14 cursor-pointer overflow-hidden rounded-control border-2",
                  i === current ? "border-action" : "border-transparent opacity-60 hover:opacity-100",
                )}
              >
                {failed.has(p.src) ? (
                  <span className="grid size-full place-items-center bg-canvas-track text-ink-muted">
                    <Icon icon={ImageOff} />
                  </span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- la librería no depende de Next
                  <img src={p.src} alt="" className="size-full bg-canvas-track object-cover" />
                )}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </DialogPrimitive.Content>
  )
}
