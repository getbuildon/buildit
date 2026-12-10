// Diseño anterior, guardado mientras el cliente valida la propuesta. Se borra cuando se elija uno.
import {
  Building2,
  Check,
  ClipboardList,
  Hammer,
  LayoutGrid,
  ListChecks,
  Users,
  type LucideIcon,
} from "lucide-react"
import { Icon } from "@/library/atoms/icon/Icon"
import { Progress } from "@/library/atoms/progress/Progress"
import { cn } from "@/library/lib/cn"
import type {
  CreateProjectStepConfig,
  CreateProjectStepId,
} from "@/components/disenio-anterior/createProjectSteps"

export type CreateProjectStep = CreateProjectStepConfig

type CreateProjectStepperProps = {
  steps: CreateProjectStep[]
  activeStepperIndex: number
  /**
   * Paso intermedio que no se ve en el stepper (la asignación por unidad): los pasos
   * hasta este índice quedan hechos y la línea que sigue se pinta a medias.
   */
  partialConnectorAfterIndex?: number | null
}

/** Íconos de cada paso, los mismos del catálogo («Crear obra · Como hoy»). */
const STEP_ICONS: Record<CreateProjectStepId, LucideIcon> = {
  basic: ClipboardList,
  structure: Building2,
  tasks: ListChecks,
  "unit-tasks": LayoutGrid,
  "work-status": Hammer,
  team: Users,
}

/** Las etiquetas traen saltos de línea pensados para el diseño viejo: acá se corta solo. */
const labelOf = (step: CreateProjectStep) => step.label.replace(/\s*\n\s*/g, " ")

/** La línea entre dos pasos: llena, vacía o a medias (paso intermedio oculto). */
function StepConnector({ state }: { state: "done" | "partial" | "upcoming" }) {
  if (state === "partial") {
    return (
      <span aria-hidden className="mt-5 flex h-0.5 min-w-0 flex-1 items-center">
        <span className="h-full min-w-0 flex-1 rounded-pill bg-action" />
        <span className="mx-0.5 size-2.5 shrink-0 rounded-pill border-2 border-action bg-canvas" />
        <span className="h-full min-w-0 flex-1 rounded-pill bg-line" />
      </span>
    )
  }
  return (
    <span
      aria-hidden
      className={cn(
        "mt-5 h-0.5 min-w-0 flex-1 rounded-pill",
        state === "done" ? "bg-action" : "bg-line",
      )}
    />
  )
}

/**
 * Los pasos para crear la obra: círculos con ícono unidos por una línea. En el celular,
 * «Paso 2 de 5» con barra. El paso actual lleva aria-current="step" y los hechos dicen
 * «(listo)» al lector de pantalla.
 */
export function CreateProjectStepper({
  steps,
  activeStepperIndex,
  partialConnectorAfterIndex = null,
}: CreateProjectStepperProps) {
  const inHiddenStep = partialConnectorAfterIndex !== null
  const position = Math.min(activeStepperIndex, steps.length - 1) + 1

  return (
    <nav aria-label="Pasos para crear la obra">
      <div className="flex flex-col gap-compact sm:hidden">
        <p className="text-meta text-ink-muted">
          Paso {position} de {steps.length}
          {steps[position - 1] ? ` · ${labelOf(steps[position - 1])}` : null}
        </p>
        <Progress
          value={(position / steps.length) * 100}
          label={`Paso ${position} de ${steps.length}`}
          size="thin"
        />
      </div>

      <ol className="hidden items-start sm:flex">
        {steps.map((step, index) => {
          const done = inHiddenStep
            ? index <= partialConnectorAfterIndex
            : index < activeStepperIndex
          const active = !inHiddenStep && index === activeStepperIndex
          const highlighted = done || active
          const isLast = index === steps.length - 1
          const connector = inHiddenStep
            ? index === partialConnectorAfterIndex
              ? "partial"
              : index < partialConnectorAfterIndex
                ? "done"
                : "upcoming"
            : index < activeStepperIndex
              ? "done"
              : "upcoming"

          return (
            <li
              key={step.id}
              aria-current={active ? "step" : undefined}
              className="flex flex-1 items-start last:flex-none"
            >
              <span className="flex w-22.5 shrink-0 flex-col items-center gap-compact text-center">
                <span
                  className={cn(
                    "grid size-10 place-items-center rounded-pill",
                    highlighted
                      ? "bg-action text-action-ink shadow-action"
                      : "bg-canvas-track text-ink-subtle",
                  )}
                >
                  <Icon icon={done ? Check : STEP_ICONS[step.id]} size="md" />
                </span>
                <span className={cn("text-meta", highlighted ? "text-ink" : "text-ink-muted")}>
                  {labelOf(step)}
                  {done ? <span className="sr-only"> (listo)</span> : null}
                </span>
              </span>
              {isLast ? null : <StepConnector state={connector} />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
