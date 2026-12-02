"use client"

import { Spinner } from "@/library/atoms/spinner/Spinner"
import { cn } from "@/library/lib/cn"

type CreateProjectLoadingScreenProps = {
  className?: string
}

/** Pantalla de carga del asistente (y de la navegación hacia él): fondo de página y spinner. */
export function CreateProjectLoadingScreen({
  className,
}: CreateProjectLoadingScreenProps) {
  return (
    <div
      className={cn(
        "flex min-h-dvh items-center justify-center bg-canvas px-block text-action-text",
        className,
      )}
      aria-busy="true"
    >
      <Spinner size="lg" label="Cargando obra" />
    </div>
  )
}
