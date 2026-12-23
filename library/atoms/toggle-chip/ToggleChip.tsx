import { Check, Plus } from "lucide-react"
import type { ComponentProps, ReactNode } from "react"
import { cn } from "../../lib/cn"
import { Icon } from "../icon/Icon"

export type ToggleChipProps = Omit<ComponentProps<"button">, "onChange" | "aria-pressed"> & {
  pressed: boolean
  onPressedChange: (pressed: boolean) => void
  /** Dato corto al lado del nombre: «2 de 3». */
  meta?: ReactNode
}

/**
 * Botón que queda elegido: para prender y apagar pocas opciones de nombre corto (unidades, días).
 * Se puede elegir más de una. Para elegir una sola, Segmented; para una lista larga, Checkbox.
 * El tilde y el más dicen el estado sin depender del color.
 */
export function ToggleChip({ pressed, onPressedChange, meta, disabled, className, children, ...props }: ToggleChipProps) {
  return (
    <button
      type="button"
      data-slot="toggle-chip"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={() => onPressedChange(!pressed)}
      className={cn(
        "focus-ring motion-color inline-flex h-control min-w-control cursor-pointer items-center justify-center gap-related rounded-control border px-snug text-label sm:h-control-compact",
        pressed ? "border-action bg-action-soft text-ink" : "border-line bg-canvas-raised text-ink-muted hover:border-line-strong",
        "disabled:cursor-not-allowed disabled:opacity-(--state-disabled-opacity)",
        className,
      )}
      {...props}
    >
      {/* Apagada y sin poder tocarse, el «más» invitaría a algo que no se puede. */}
      {pressed || !disabled ? <Icon icon={pressed ? Check : Plus} size="xs" className={pressed ? "text-action-text" : undefined} /> : null}
      {children}
      {meta ? <span className="text-meta font-regular text-ink-muted tabular-nums">{meta}</span> : null}
    </button>
  )
}
