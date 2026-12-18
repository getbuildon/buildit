import { ChevronRight } from "lucide-react"
import { Fragment, type ComponentType, type ReactNode } from "react"
import { Icon } from "../../atoms/icon/Icon"
import { cn } from "../../lib/cn"

export type BreadcrumbItem = { label: string; href?: string }

type LinkProps = { href: string; className?: string; children: ReactNode }

export type BreadcrumbsProps = {
  /** De lo general a lo particular. El último es la página actual (sin href). */
  items: BreadcrumbItem[]
  /** El componente de link del framework (next/link). Por defecto, <a>. */
  link?: ComponentType<LinkProps>
  className?: string
}

const Enlace = ({ href, className, children }: LinkProps) => (
  <a href={href} className={className}>
    {children}
  </a>
)

/**
 * Migas: dónde estás y cómo volver un nivel. «Centro de ayuda › En obra › Trabajar sin señal».
 * Se anuncia como navegación; la página actual lleva aria-current.
 */
export function Breadcrumbs({ items, link: Link = Enlace, className }: BreadcrumbsProps) {
  return (
    <nav aria-label="Estás en" className={cn("text-meta text-ink-muted", className)}>
      <ol className="flex flex-wrap items-center gap-related">
        {items.map((item, i) => (
          <Fragment key={`${item.label}-${i}`}>
            {i > 0 ? (
              <li aria-hidden className="flex text-ink-subtle">
                <Icon icon={ChevronRight} size="xs" />
              </li>
            ) : null}
            <li className="min-w-0">
              {item.href ? (
                <Link href={item.href} className="focus-ring motion-color rounded-compact underline-offset-4 hover:text-ink hover:underline">
                  {item.label}
                </Link>
              ) : (
                <span aria-current="page" className="text-ink">
                  {item.label}
                </span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  )
}
