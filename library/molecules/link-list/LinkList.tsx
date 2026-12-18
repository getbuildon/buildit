import { ChevronRight, type LucideIcon } from "lucide-react"
import type { ComponentType, ReactNode } from "react"
import { Icon } from "../../atoms/icon/Icon"
import { cn } from "../../lib/cn"

export type LinkListItem = {
  id: string
  title: ReactNode
  description?: ReactNode
  href: string
  icon?: LucideIcon
  /** La página actual: se marca y no lleva flecha. */
  current?: boolean
}

type LinkProps = { href: string; className?: string; children: ReactNode; "aria-current"?: "page" }

export type LinkListProps = {
  items: LinkListItem[]
  /** El componente de link del framework (next/link). Por defecto, <a>. */
  link?: ComponentType<LinkProps>
  /** compact: solo el título, para columnas al costado («En este tema»). */
  density?: "default" | "compact"
  className?: string
}

const Enlace = ({ children, ...props }: LinkProps) => <a {...props}>{children}</a>

/**
 * Lista de destinos con flecha: «Destacadas», las guías de un tema, «En este tema».
 * Cada fila es un link entero; filas separadas por una línea, sin cards adentro de cards.
 */
export function LinkList({ items, link: Link = Enlace, density = "default", className }: LinkListProps) {
  return (
    <ul className={cn("flex flex-col", density === "default" && "divide-y divide-line", className)}>
      {items.map((item) => (
        // Con líneas: un poco de aire arriba y abajo para que el resaltado al pasar no toque la línea.
        <li key={item.id} className={density === "default" ? "py-related" : undefined}>
          <Link
            href={item.href}
            aria-current={item.current ? "page" : undefined}
            className={cn(
              "group/link-list focus-ring state-veil motion-color flex items-center gap-snug rounded-control px-snug",
              density === "default" ? "py-snug" : "py-related",
              "aria-[current=page]:bg-surface-selected",
            )}
          >
            {item.icon ? <Icon icon={item.icon} size="xs" className="shrink-0 text-ink-muted" /> : null}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className={density === "default" ? "text-label" : "text-body"}>{item.title}</span>
              {item.description && density === "default" ? <span className="text-meta text-ink-muted">{item.description}</span> : null}
            </span>
            {item.current ? null : (
              <Icon
                icon={ChevronRight}
                size="xs"
                className="shrink-0 text-ink-subtle transition-transform duration-(--duration-base) ease-(--ease-standard) group-hover/link-list:translate-x-0.5 group-hover/link-list:text-ink"
              />
            )}
          </Link>
        </li>
      ))}
    </ul>
  )
}
