import { Slot, Slottable } from "@radix-ui/react-slot"
import { ArrowRight, type LucideIcon } from "lucide-react"
import type { ComponentProps, ReactNode } from "react"
import { Icon } from "../../atoms/icon/Icon"
import { cn } from "../../lib/cn"

export type LinkCardProps = Omit<ComponentProps<"a">, "title"> & {
  /** Ícono del destino: va en un cuadrado naranja suave que se enciende al pasar. */
  icon: LucideIcon
  title: ReactNode
  description?: ReactNode
  /** Dato corto abajo: «5 guías», «12 unidades». */
  meta?: ReactNode
  /** Para usar el Link del framework (next/link) en vez de un <a>. */
  asChild?: boolean
  /**
   * compact: baldosa chica para espacios angostos (el panel de ayuda): ícono arriba, título y
   * dato, sin descripción ni flecha. default: la de siempre.
   */
  size?: "default" | "compact"
}

/**
 * Card para ir a otra sección: toda la card es el link. Ícono, título, una línea de
 * descripción y un dato, con la flecha que avanza al pasar (temas del centro de ayuda,
 * accesos de una portada). Es una pieza aparte de Card: no cambia las cards de hoy.
 */
export function LinkCard({ icon, title, description, meta, asChild = false, size = "default", className, children, ...props }: LinkCardProps) {
  const Comp = asChild ? Slot : "a"
  if (size === "compact") {
    return (
      <Comp
        data-slot="link-card"
        className={cn(
          "group/link-card focus-ring motion-color flex h-full w-full flex-col items-start gap-snug rounded-surface border border-line bg-canvas-raised p-snug text-left text-ink",
          "hover:border-line-strong hover:shadow-near",
          className,
        )}
        {...props}
      >
        <Slottable>{children}</Slottable>
        <span
          aria-hidden
          className="motion-color flex size-9 shrink-0 items-center justify-center rounded-control bg-action-soft text-action-text group-hover/link-card:bg-action group-hover/link-card:text-action-ink"
        >
          <Icon icon={icon} size="xs" />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-label">{title}</span>
          {meta ? <span className="text-micro text-ink-subtle">{meta}</span> : null}
        </span>
      </Comp>
    )
  }
  return (
    <Comp
      data-slot="link-card"
      className={cn(
        "group/link-card focus-ring motion-color relative flex h-full items-start gap-group rounded-surface border border-line bg-canvas-raised p-group text-ink",
        "hover:border-line-strong hover:shadow-near",
        className,
      )}
      {...props}
    >
      <Slottable>{children}</Slottable>
      <span
        aria-hidden
        className="motion-color flex size-11 shrink-0 items-center justify-center rounded-control bg-action-soft text-action-text group-hover/link-card:bg-action group-hover/link-card:text-action-ink"
      >
        <Icon icon={icon} size="sm" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-related">
        <span className="text-label">{title}</span>
        {description ? <span className="line-clamp-2 text-meta text-ink-muted">{description}</span> : null}
        {meta ? <span className="pt-related text-micro text-ink-subtle">{meta}</span> : null}
      </span>
      <Icon
        icon={ArrowRight}
        size="xs"
        className="mt-1 shrink-0 text-ink-subtle transition-transform duration-(--duration-base) ease-(--ease-standard) group-hover/link-card:translate-x-0.5 group-hover/link-card:text-ink"
      />
    </Comp>
  )
}
