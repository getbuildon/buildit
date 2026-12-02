"use client"

import { CheckCircle2, CircleDashed, CircleEllipsis, type LucideIcon } from "lucide-react"
import { Icon } from "@/library/atoms/icon/Icon"
import { cn } from "@/library/lib/cn"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import type { InitialWorkTaskStatus } from "@/lib/projects/initialWorkStatus"

type InitialWorkStatusPickerProps = {
  value: InitialWorkTaskStatus
  onChange: (value: InitialWorkTaskStatus) => void
  /** md para el rubro, sm para cada tarea. */
  size?: "sm" | "md"
  ariaLabel: string
  disabled?: boolean
}

const STATUS_ORDER: InitialWorkTaskStatus[] = ["pending", "in_progress", "completed"]

const STATUS_LABEL: Record<InitialWorkTaskStatus, string> = {
  pending: "Sin iniciar",
  in_progress: "En proceso",
  completed: "Completado",
}

const STATUS_ICON: Record<InitialWorkTaskStatus, LucideIcon> = {
  pending: CircleEllipsis,
  in_progress: CircleDashed,
  completed: CheckCircle2,
}

const STATUS_TONE: Record<InitialWorkTaskStatus, string> = {
  pending: "text-ink-muted",
  in_progress: "text-fn-caution",
  completed: "text-fn-ok",
}

function StatusIcon({ status }: { status: InitialWorkTaskStatus }) {
  return <Icon icon={STATUS_ICON[status]} size="xs" className={STATUS_TONE[status]} />
}

/**
 * Estado inicial de un rubro o una tarea: Sin iniciar · En proceso · Completado, con una
 * sola opción elegida. En el celular se ven solo los íconos (el nombre lo lee el lector).
 */
export function InitialWorkStatusPicker({
  value,
  onChange,
  size = "md",
  ariaLabel,
  disabled = false,
}: InitialWorkStatusPickerProps) {
  return (
    <Segmented
      size={size === "sm" ? "compact" : "default"}
      label={ariaLabel}
      value={value}
      onValueChange={(next) => onChange(next as InitialWorkTaskStatus)}
      options={STATUS_ORDER.map((status) => ({
        value: status,
        disabled,
        label: (
          <span className="flex items-center gap-related">
            <StatusIcon status={status} />
            <span className="max-sm:sr-only">{STATUS_LABEL[status]}</span>
          </span>
        ),
      }))}
      className="shrink-0"
    />
  )
}

/** Qué significa cada ícono. */
export function InitialWorkStatusLegend({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-group gap-y-compact rounded-control border border-line px-group py-snug",
        className,
      )}
    >
      <span className="text-meta font-medium text-ink">Estados:</span>
      <ul className="flex flex-wrap items-center gap-x-group gap-y-compact">
        {STATUS_ORDER.map((status) => (
          <li key={status} className="flex items-center gap-related text-meta text-ink">
            <StatusIcon status={status} />
            {STATUS_LABEL[status]}
          </li>
        ))}
      </ul>
    </div>
  )
}
