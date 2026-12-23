"use client"

import Link from "next/link"
import { abrirAyuda } from "@/components/ayuda/abrirAyuda"
import { BotonDeAyuda } from "@/components/ayuda/BotonDeAyuda"
import { usePathname, useRouter } from "next/navigation"
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  ChevronsUpDown,
  CircleHelp,
  ClipboardList,
  Contact,
  Globe,
  House,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Settings,
  UserCircle,
  Users,
  type LucideIcon,
} from "lucide-react"
import { useEffect, type MouseEvent, type ReactNode } from "react"

import { Avatar } from "@/library/atoms/avatar/Avatar"
import { IconButton } from "@/library/atoms/button/IconButton"
import { MenuButton } from "@/library/atoms/button/MenuButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { cn } from "@/library/lib/cn"
import { LogoMark } from "@/library/atoms/logo-mark/LogoMark"
import { installFocusModality } from "@/library/foundations/focus/modality"
import { WorkspaceLayout } from "@/library/layouts/workspace/WorkspaceLayout"
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/library/molecules/menu/Menu"
import { Sheet, SheetContent, SheetTrigger } from "@/library/organisms/sheet/Sheet"
import { Sidebar, SidebarItem, SidebarSection } from "@/library/organisms/sidebar/Sidebar"
import { Topbar } from "@/library/organisms/topbar/Topbar"

import { InvitacionesPendientes } from "@/components/invite/InvitacionesPendientes"
import { useAppRouteNavigation } from "@/components/navigation/AppRouteLoadingProvider"
import { useProjectAccess } from "@/components/project-shell/ProjectAccessProvider"
import { ProjectMetaProvider } from "@/components/project-shell/ProjectMetaProvider"
import {
  ProjectMobileMenuProvider,
  useProjectMobileMenu,
} from "@/components/project-shell/ProjectMobileMenuContext"
import {
  matchesProjectNavHref,
  useProjectNavigation,
} from "@/components/project-shell/ProjectNavigationContext"
import type { ProjectNavIconId } from "@/components/project-shell/ProjectNavIcons"
import { OpcionesDeTema } from "@/components/tema/ModoDeColor"
import { useAuth } from "@/context/AuthContextSupabase"
import { useHayBorrador } from "@/lib/borradores"
import { postLogoutPath } from "@/lib/auth/postLogout"
import { getAllowedProjectNavItems, isProjectNavActive } from "@/lib/project/navigation"
import { projectHref } from "@/lib/project/routes"
import type { SidebarUserProfile } from "@/lib/profile/sidebarUserProfile"
import type { UserProjectListItem } from "@/lib/projects/types"

/**
 * El marco de todas las pantallas de una obra, armado con la librería BuildOn: es
 * «Pantallas/Obra · Propuesta» del catálogo con los datos de verdad. Menú lateral desde
 * 1024 px con la obra arriba (y el cambio de obra en su menú), las secciones agrupadas y la
 * persona abajo; en celular y tablet, una barra con el botón que abre el mismo menú de costado.
 * No pide nada: la obra, las otras obras y la persona vienen del arranque que ya está guardado.
 */

const ICONOS: Record<ProjectNavIconId, LucideIcon> = {
  dashboard: LayoutDashboard,
  "mi-unidad": House,
  "trabajo-diario": ClipboardList,
  certificaciones: BadgeCheck,
  equipo: Users,
  clientes: Contact,
  configuracion: Settings,
  "portal-clientes": Globe,
}

/** Cómo se llama cada sección en el menú (la propuesta renombra dos). */
const ETIQUETAS: Partial<Record<string, string>> = { "": "Dashboard", "trabajo-diario": "Trabajo diario", "portal-clientes": "Portal de clientes", "mi-unidad": "Mi unidad" }

/** Los grupos del menú y sus secciones, en el orden en que se ven. Lo que no figura va al primero. */
const GRUPOS: { titulo?: string; secciones: string[] }[] = [
  { secciones: ["", "mi-unidad"] },
  { titulo: "Obra", secciones: ["trabajo-diario", "certificaciones", "portal-clientes", "configuracion"] },
  { titulo: "Personas", secciones: ["equipo", "clientes"] },
]

/** Dónde va una sección dentro de su grupo; las que no figuran, al final. */
const posicion = (secciones: string[], segmento: string) => {
  const i = secciones.indexOf(segmento)
  return i < 0 ? secciones.length : i
}

export type OtraObra = { id: string; nombre: string }

type DatosDelMarco = {
  project: UserProjectListItem
  userProfile: SidebarUserProfile
  /** Las otras obras de la misma empresa, para cambiar desde el menú. Sin la lista, solo «Ver todas». */
  otrasObras?: OtraObra[]
}

/* ------------------------------------------------------------------ Piezas */

function MarcaDeLaEmpresa({ logoUrl }: { logoUrl: string | null | undefined }) {
  return (
    <LogoMark src={logoUrl} size="sm" />
  )
}

function IdentidadDeLaObra({ project }: { project: UserProjectListItem }) {
  return (
    <>
      <MarcaDeLaEmpresa logoUrl={project.coverUrl || project.companyLogoUrl} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-label">{project.name}</span>
        <span className="truncate text-meta text-ink-muted">{project.organizationName || "Organización"}</span>
      </span>
    </>
  )
}

/**
 * La obra arriba del menú. Para el equipo abre el cambio de obra; los clientes no lo tienen.
 * `enBarra`: en la barra del celular, donde ocupa solo lo que necesita.
 */
function SelectorDeObra({
  project,
  otrasObras,
  alNavegar,
  enBarra = false,
}: Pick<DatosDelMarco, "project" | "otrasObras"> & { alNavegar?: () => void; enBarra?: boolean }) {
  const { navigate } = useAppRouteNavigation()
  const { loginAudience } = useProjectAccess()
  if (loginAudience === "cliente") {
    return (
      <div className="flex w-full min-w-0 items-center gap-snug p-related">
        <IdentidadDeLaObra project={project} />
      </div>
    )
  }
  const ir = (href: string) => {
    alNavegar?.()
    navigate(href)
  }
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          aria-label={`Obra: ${project.name}${project.organizationName ? `, de ${project.organizationName}` : ""}. Cambiar de obra`}
          className={cn(
            "focus-ring state-veil motion-color flex min-w-0 cursor-pointer items-center gap-snug rounded-control p-related text-left",
            enBarra ? "max-w-full pr-compact" : "w-full",
          )}
        >
          <IdentidadDeLaObra project={project} />
          <Icon icon={ChevronsUpDown} size="xs" className="shrink-0 text-ink-muted" />
        </button>
      </MenuTrigger>
      <MenuContent align="start" className={enBarra ? "max-w-[calc(100vw-2rem)] min-w-56" : "w-(--radix-dropdown-menu-trigger-width) min-w-56"}>
        <MenuLabel>{project.organizationName ? `Obras de ${project.organizationName}` : "Obras"}</MenuLabel>
        <MenuItem icon={CheckCircle2} className="font-medium">
          {project.name}
        </MenuItem>
        {(otrasObras ?? []).map((otra) => (
          <MenuItem key={otra.id} icon={Building2} onSelect={() => ir(projectHref(otra.id))}>
            {otra.nombre}
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem icon={LayoutGrid} onSelect={() => ir("/home")}>
          Ver todas las obras
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}

function useSalir() {
  const { logOut } = useAuth()
  const router = useRouter()
  return async () => {
    const destino = postLogoutPath()
    await logOut()
    router.replace(destino)
    router.refresh()
  }
}

/** La persona, abajo del menú o a la derecha de la barra del celular (`enBarra`): su perfil, el modo de color y cerrar sesión. */
function MenuDelUsuario({ project, userProfile, enBarra = false }: DatosDelMarco & { enBarra?: boolean }) {
  const { navigate } = useAppRouteNavigation()
  const salir = useSalir()
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          aria-label={`Menú de ${userProfile.fullName}`}
          className={cn(
            "focus-ring state-veil motion-color flex cursor-pointer items-center",
            // En la barra, solo la foto: el círculo termina justo en el margen del contenido.
            enBarra ? "-mr-[6px] size-control shrink-0 justify-center rounded-pill" : "w-full min-w-0 gap-snug rounded-control p-related text-left",
          )}
        >
          <Avatar name={userProfile.fullName} src={userProfile.avatarUrl} size="sm" tone="naranja" />
          {enBarra ? null : (
            <>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-label">{userProfile.fullName}</span>
                <span className="truncate text-meta text-ink-muted">{userProfile.roleLabel}</span>
              </span>
              <Icon icon={ChevronsUpDown} size="xs" className="shrink-0 text-ink-muted" />
            </>
          )}
        </button>
      </MenuTrigger>
      <MenuContent
        side={enBarra ? "bottom" : "top"}
        align={enBarra ? "end" : "start"}
        className={enBarra ? "max-w-[calc(100vw-2rem)] min-w-60" : "w-(--radix-dropdown-menu-trigger-width) min-w-56"}
      >
        {enBarra ? (
          <div className="flex min-w-0 flex-col px-snug pt-compact">
            <span className="truncate text-label">{userProfile.fullName}</span>
            <span className="truncate text-meta text-ink-muted">{userProfile.roleLabel}</span>
          </div>
        ) : null}
        {userProfile.email ? <MenuLabel className="normal-case">{userProfile.email}</MenuLabel> : null}
        <MenuItem
          icon={UserCircle}
          onSelect={() => navigate(projectHref(project.projectId, "perfil"))}
        >
          Mi perfil
        </MenuItem>
        <MenuSeparator />
        <OpcionesDeTema mantenerAbierto />
        <MenuSeparator />
        <MenuItem icon={LogOut} tone="danger" onSelect={() => void salir()}>
          Cerrar sesión
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}

/** Las secciones a las que la persona tiene acceso, agrupadas. Marca la actual (o a la que se está yendo). */
function Secciones({ projectId, alNavegar }: { projectId: string; alNavegar?: () => void }) {
  const pathname = usePathname()
  const { permissions, loginAudience } = useProjectAccess()
  const { navigate, pendingHref } = useProjectNavigation()
  const items = getAllowedProjectNavItems(permissions, loginAudience)
  const { user } = useAuth()
  // Un punto al lado de la sección donde quedaron cambios sin guardar (lib/borradores.ts).
  const sinGuardar = {
    "trabajo-diario": useHayBorrador(user?.id ?? "", "avance", projectId),
    configuracion: useHayBorrador(user?.id ?? "", "configuracion", projectId),
    "portal-clientes": useHayBorrador(user?.id ?? "", "portal", projectId),
  } as Partial<Record<string, boolean>>
  const grupos = GRUPOS.map((grupo, indice) => ({
    titulo: grupo.titulo,
    items: items
      .filter((item) => (indice === 0 ? !GRUPOS.slice(1).some((g) => g.secciones.includes(item.segment)) : grupo.secciones.includes(item.segment)))
      .sort((a, b) => posicion(grupo.secciones, a.segment) - posicion(grupo.secciones, b.segment)),
  })).filter((grupo) => grupo.items.length > 0)

  return grupos.map((grupo, indice) => (
    <SidebarSection key={grupo.titulo ?? indice} title={grupo.titulo}>
      {grupo.items.map((item) => {
        const href = projectHref(projectId, item.segment || undefined)
        const activa = pendingHref ? matchesProjectNavHref(pendingHref, href) : isProjectNavActive(pathname, projectId, item.segment)
        const ir = (event: MouseEvent<HTMLAnchorElement>) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return
          event.preventDefault()
          alNavegar?.()
          if (!activa) navigate(href)
        }
        return (
          <SidebarItem key={item.segment || "dashboard"} asChild icon={ICONOS[item.icon]} active={activa} mark={sinGuardar[item.segment] ? "cambios sin guardar" : undefined}>
            <Link href={href} onClick={ir}>
              {ETIQUETAS[item.segment] ?? item.label}
            </Link>
          </SidebarItem>
        )
      })}
    </SidebarSection>
  ))
}

/**
 * `enCelular`: dentro del panel que se abre desde la barra. Ahí no van la ayuda ni la persona,
 * que ya están en la barra.
 */
function MenuLateral({ alNavegar, enCelular = false, ...datos }: DatosDelMarco & { alNavegar?: () => void; enCelular?: boolean }) {
  return (
    <Sidebar
      label="Secciones de la obra"
      header={<SelectorDeObra project={datos.project} otrasObras={datos.otrasObras} alNavegar={alNavegar} />}
      footer={enCelular ? undefined : <MenuDelUsuario {...datos} />}
      className="h-full"
    >
      <Secciones projectId={datos.project.projectId} alNavegar={alNavegar} />
      {/* Al pie de las secciones, justo arriba de la línea que separa a la persona. */}
      {enCelular ? null : (
        <div className="mt-auto">
          <BotonDeAyuda />
        </div>
      )}
    </Sidebar>
  )
}

/** Celular y tablet: barra con la obra y su empresa, la ayuda y la persona; el mismo menú se abre de costado. */
function BarraDelCelular(datos: DatosDelMarco) {
  const { isOpen, setOpen } = useProjectMobileMenu()
  const pathname = usePathname()

  // Al cambiar de sección o pasar a pantalla grande, el menú se cierra.
  useEffect(() => setOpen(false), [pathname, setOpen])
  useEffect(() => {
    const grande = window.matchMedia("(min-width: 1024px)")
    const cerrar = () => grande.matches && setOpen(false)
    grande.addEventListener("change", cerrar)
    return () => grande.removeEventListener("change", cerrar)
  }, [setOpen])

  return (
    <Topbar
      start={
        <Sheet open={isOpen} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <MenuButton />
          </SheetTrigger>
          <SheetContent title="Menú de la obra" side="left" hideHeader className="w-(--layout-sidebar)">
            <MenuLateral {...datos} enCelular alNavegar={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
      }
      place={<SelectorDeObra project={datos.project} otrasObras={datos.otrasObras} enBarra />}
      end={
        <>
          <IconButton icon={CircleHelp} label="Ayuda" tooltip={false} className="[&_svg]:size-icon-md" onClick={() => abrirAyuda()} />
          <MenuDelUsuario {...datos} enBarra />
        </>
      }
    />
  )
}

/* ------------------------------------------------------------------ Marco */

export function MarcoDeObra({ project, userProfile, otrasObras, children }: DatosDelMarco & { children: ReactNode }) {
  useEffect(() => installFocusModality(), [])
  // Precarga el inicio (Next lo guarda 5 minutos): volver a «Cambiar de obra» no espera al servidor.
  const router = useRouter()
  const { loginAudience } = useProjectAccess()
  useEffect(() => {
    // Los clientes no tienen inicio.
    if (loginAudience !== "cliente") router.prefetch("/home")
  }, [router, loginAudience])
  const datos = { project, userProfile, otrasObras }
  return (
    <ProjectMobileMenuProvider>
      <WorkspaceLayout className="w-full" sidebar={<MenuLateral {...datos} />} topbar={<BarraDelCelular {...datos} />}>
        <InvitacionesPendientes />
        <ProjectMetaProvider value={{ id: project.projectId, name: project.name }}>{children}</ProjectMetaProvider>
      </WorkspaceLayout>
    </ProjectMobileMenuProvider>
  )
}
