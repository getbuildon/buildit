import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { Icon } from "../../atoms/icon/Icon"
import { cn } from "../../lib/cn"

export type ContextHeaderProps = {
  icon: LucideIcon
  /** Lo principal de lo elegido: «Piso 4». */
  title: ReactNode
  /** El detalle: «Locales 13, 14 y 15». */
  description?: ReactNode
  /** Un botón para cambiarlo. */
  action?: ReactNode
  className?: string
}

/**
 * Sobre qué se está trabajando, bien a la vista: lo que se eligió en un paso anterior y vale
 * para todo lo que sigue. Va arriba del contenido, igual en cada paso.
 */
export function ContextHeader({ icon, title, description, action, className }: ContextHeaderProps) {
  return (
    <div data-slot="context-header" className={cn("flex items-center gap-snug rounded-control bg-canvas-sunken px-group py-snug text-ink", className)}>
      <Icon icon={icon} size="md" className="text-action-text" />
      <div className="min-w-0 flex-1">
        <p className="text-section">{title}</p>
        {description ? <p className="text-body text-ink-soft">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}
