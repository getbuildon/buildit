"use client"

// Diseño anterior, guardado mientras el cliente valida la propuesta. No se mantiene: se borra
// cuando se elija un diseño (ver components/disenio-anterior/InterruptorDeDiseno.tsx).

import { ArrowRight, Check } from "lucide-react"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { cn } from "@/library/lib/cn"
import type { ProjectWorkStage } from "@/lib/projects/createProjectDraft"

const STAGE_OPTIONS: Array<{
  value: ProjectWorkStage
  title: string
  description: string
}> = [
  {
    value: "not_started",
    title: "La obra aún no comenzó",
    description:
      "Vas a configurar la obra desde cero y el seguimiento va a arrancar con todos los rubros y tareas como «pendientes».",
  },
  {
    value: "in_execution",
    title: "La obra ya está en ejecución",
    description:
      "Vas a poder indicar qué rubros ya están «Completados» o «En proceso» para empezar el seguimiento desde el estado actual.",
  },
]

type CreateProjectStageStepProps = {
  value: ProjectWorkStage
  onChange: (value: ProjectWorkStage) => void
  onContinue: () => void
}

/**
 * Antes del asistente: en qué etapa está la obra. Son radios de verdad (las flechas
 * cambian la opción y el grupo es un solo paso de Tab) con forma de tarjeta.
 */
export function CreateProjectStageStep({
  value,
  onChange,
  onContinue,
}: CreateProjectStageStepProps) {
  return (
    <main
      id="contenido"
      className="flex min-h-dvh flex-col items-center justify-center gap-14 bg-canvas px-block py-chapter text-ink"
    >
      <div className="flex max-w-224 flex-col gap-group text-center">
        <h1 className="text-headline sm:text-display">
          Antes de empezar, contanos en qué etapa está tu obra.
        </h1>
        <p className="text-reading text-ink-muted">
          Esto nos ayuda a configurar la obra de la forma más adecuada.
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label="Etapa de la obra"
        className="flex w-full flex-col items-center gap-group lg:flex-row lg:justify-center"
      >
        {STAGE_OPTIONS.map((option) => {
          const checked = value === option.value

          return (
            <label
              key={option.value}
              className={cn(
                "relative flex min-h-50 w-full max-w-95 cursor-pointer flex-col justify-end gap-compact rounded-control border bg-canvas-raised p-block text-left",
                checked ? "border-action shadow-action" : "border-line hover:border-line-strong",
                "has-[input:focus-visible]:[box-shadow:var(--focus-ring)]",
              )}
            >
              <input
                type="radio"
                name="etapa-de-obra"
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              <span
                aria-hidden
                className={cn(
                  "absolute top-block right-block grid size-5 place-items-center rounded-pill border",
                  checked ? "border-action bg-action text-action-ink" : "border-line-strong",
                )}
              >
                {checked ? <Icon icon={Check} size="xs" /> : null}
              </span>
              <span className="text-section">{option.title}</span>
              <span className="text-body text-ink-muted">{option.description}</span>
            </label>
          )
        })}
      </div>

      <Button size="large" onClick={onContinue}>
        Comenzar configuración <Icon icon={ArrowRight} />
      </Button>
    </main>
  )
}
