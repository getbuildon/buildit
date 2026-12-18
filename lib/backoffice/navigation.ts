import {
  Building2,
  CircleHelp,
  FolderKanban,
  HandCoins,
  LayoutDashboard,
  UserRound,
  type LucideIcon,
} from "lucide-react"

export type BackofficeNavSegment =
  | "dashboard"
  | "clientes"
  | "usuarios"
  | "empresas"
  | "proyectos"
  | "ayuda"

export type BackofficeNavItem = {
  segment: BackofficeNavSegment
  label: string
  icon: LucideIcon
}

export const BACKOFFICE_NAV_SECTIONS: { title?: string; items: BackofficeNavItem[] }[] = [
  { items: [{ segment: "dashboard", label: "Resumen", icon: LayoutDashboard }] },
  {
    title: "Negocio",
    items: [
      { segment: "clientes", label: "Cobranzas", icon: HandCoins },
      { segment: "proyectos", label: "Obras y suscripciones", icon: FolderKanban },
    ],
  },
  {
    title: "Cuentas",
    items: [
      { segment: "empresas", label: "Empresas", icon: Building2 },
      { segment: "usuarios", label: "Usuarios", icon: UserRound },
    ],
  },
  {
    title: "Contenido",
    items: [{ segment: "ayuda", label: "Centro de ayuda", icon: CircleHelp }],
  },
]

export const BACKOFFICE_NAV_ITEMS: BackofficeNavItem[] = BACKOFFICE_NAV_SECTIONS.flatMap((grupo) => grupo.items)

export function backofficeHref(segment: BackofficeNavSegment) {
  return `/backoffice/${segment}`
}

const CON_FICHA: readonly string[] = ["usuarios", "empresas", "proyectos", "ayuda"]

function esIdDeFicha(segment: string, id: string) {
  return CON_FICHA.includes(segment) && /^[0-9a-f-]{36}$/i.test(id)
}

/** /backoffice/empresas/{id}: la ficha de esa empresa. */
export function fichaHref(segment: "usuarios" | "empresas" | "proyectos" | "ayuda", id: string) {
  return `/backoffice/${segment}/${id}`
}

export function parseBackofficeSection(
  section: string[] | undefined,
): BackofficeNavSegment | "index" | "unknown" {
  if (!section || section.length === 0) return "index"
  if (section.length === 1 || (section.length === 2 && esIdDeFicha(section[0], section[1]))) {
    const [segment] = section
    if (BACKOFFICE_NAV_ITEMS.some((item) => item.segment === segment)) {
      return segment as BackofficeNavSegment
    }
  }
  return "unknown"
}

export function parseBackofficePath(
  href: string,
): BackofficeNavSegment | "index" | "unknown" {
  const path = href.split("?")[0] ?? href
  const normalized =
    path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path

  if (normalized === "/backoffice") return "index"
  if (!normalized.startsWith("/backoffice/")) return "unknown"

  const rest = normalized.slice("/backoffice/".length)
  return parseBackofficeSection(rest.split("/").filter(Boolean))
}

export function isBackofficeNavActive(
  pathname: string,
  segment: BackofficeNavSegment,
) {
  const href = backofficeHref(segment)
  return pathname === href || pathname.startsWith(`${href}/`)
}
