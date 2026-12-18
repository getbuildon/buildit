"use client"

import { usePathname } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { ChevronsUpDown, House, LogOut, Menu as IconoMenu, UserCircle } from "lucide-react"
import { Suspense, use, useEffect, useState, type MouseEvent, type ReactNode } from "react"

import { leerTotalesDeCobranza } from "@/lib/api/backoffice"
import {
  BackofficeNavigationProvider,
  matchesBackofficeNavHref,
  useBackofficeNavigation,
} from "@/components/backoffice-shell/BackofficeNavigationContext"
import { OpcionesDeTema } from "@/components/tema/ModoDeColor"
import { useAuth } from "@/context/AuthContextSupabase"
import { Avatar } from "@/library/atoms/avatar/Avatar"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { Logo } from "@/library/atoms/logo/Logo"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { installFocusModality } from "@/library/foundations/focus/modality"
import { WorkspaceLayout } from "@/library/layouts/workspace/WorkspaceLayout"
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/library/molecules/menu/Menu"
import { Sheet, SheetContent, SheetTrigger } from "@/library/organisms/sheet/Sheet"
import { Sidebar, SidebarItem, SidebarSection } from "@/library/organisms/sidebar/Sidebar"
import { Topbar } from "@/library/organisms/topbar/Topbar"
import { postLogoutPath } from "@/lib/auth/postLogout"
import { BACKOFFICE_QUERY_GC_MS, BACKOFFICE_QUERY_STALE_MS, backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { BACKOFFICE_NAV_SECTIONS, backofficeHref, isBackofficeNavActive } from "@/lib/backoffice/navigation"
import type { SidebarUserProfile } from "@/lib/profile/sidebarUserProfile"

/**
 * El marco del backoffice: menú oscuro a la izquierda y, en el celular, barra con el menú
 * adentro. Es «Pantallas/Backoffice/Propuesta» del catálogo.
 */

/** La app de la obra es otra aplicación: se sale con una carga completa de la página. */
const salirA = (destino: string) => window.location.assign(destino)

function Secciones({ alNavegar }: { alNavegar?: () => void }) {
  const pathname = usePathname()
  const { navigate, pendingHref } = useBackofficeNavigation()
  const cobranzas = useQuery({
    queryKey: [...backofficeQueryKeys.all, "cobranzas"],
    queryFn: () => leerTotalesDeCobranza(),
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
  })
  const conDeuda = cobranzas.data?.obrasConDeuda

  return BACKOFFICE_NAV_SECTIONS.map((grupo, indice) => (
    <SidebarSection key={grupo.title ?? indice} title={grupo.title}>
      {grupo.items.map((item) => {
        const href = backofficeHref(item.segment)
        const activa = pendingHref ? matchesBackofficeNavHref(pendingHref, href) : isBackofficeNavActive(pathname, item.segment)
        const ir = (event: MouseEvent<HTMLAnchorElement>) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return
          event.preventDefault()
          alNavegar?.()
          if (pathname !== href) navigate(href)
        }
        return (
          <SidebarItem key={item.segment} asChild icon={item.icon} active={activa} count={item.segment === "clientes" ? conDeuda : undefined}>
            <a href={href} onClick={ir}>
              {item.label}
            </a>
          </SidebarItem>
        )
      })}
    </SidebarSection>
  ))
}

function MenuDeLaPersona({ perfil: promesa }: { perfil: Promise<SidebarUserProfile> }) {
  const perfil = use(promesa)
  const { logOut } = useAuth()
  const salir = async () => {
    const destino = postLogoutPath()
    await logOut()
    salirA(destino)
  }
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          aria-label={`Menú de ${perfil.fullName}`}
          className="focus-ring state-veil flex w-full cursor-pointer items-center gap-compact rounded-control p-related text-left"
        >
          <Avatar name={perfil.fullName} src={perfil.avatarUrl} size="sm" tone="naranja" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-label">{perfil.fullName}</span>
            <span className="truncate text-meta text-ink-muted">{perfil.email}</span>
          </span>
          <Icon icon={ChevronsUpDown} size="xs" className="text-ink-muted" />
        </button>
      </MenuTrigger>
      <MenuContent side="top" align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-56">
        <MenuLabel className="normal-case">{perfil.roleLabel}</MenuLabel>
        <MenuItem icon={House} onSelect={() => salirA("/home")}>
          Ir a la app
        </MenuItem>
        <MenuItem icon={UserCircle} onSelect={() => salirA("/perfil")}>
          Ir al perfil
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

function MenuLateral({ perfil, alNavegar }: { perfil: Promise<SidebarUserProfile>; alNavegar?: () => void }) {
  return (
    <Sidebar
      tone="inverse"
      label="Secciones del backoffice"
      className="h-full"
      header={
        // Link común: la app de la obra se carga aparte.
        <a href="/home" aria-label="Ir al inicio de BuildOn" className="focus-ring flex min-w-0 flex-col gap-related rounded-box text-ink">
          <Logo size="sm" />
          <span className="text-meta text-ink-muted">Administración</span>
        </a>
      }
      footer={
        <Suspense
          fallback={
            <div className="flex items-center gap-compact p-related">
              <Skeleton shape="circle" className="size-avatar-sm shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col gap-related">
                <Skeleton shape="text" className="w-28 text-label" />
                <Skeleton shape="text" className="w-36 max-w-full text-meta" />
              </div>
            </div>
          }
        >
          <MenuDeLaPersona perfil={perfil} />
        </Suspense>
      }
    >
      <Secciones alNavegar={alNavegar} />
    </Sidebar>
  )
}

function BarraDelCelular({ perfil }: { perfil: Promise<SidebarUserProfile> }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Topbar
      start={
        <Sheet open={abierto} onOpenChange={setAbierto}>
          <SheetTrigger asChild>
            <IconButton icon={IconoMenu} label="Abrir menú" tooltip={false} />
          </SheetTrigger>
          <SheetContent title="Menú del backoffice" side="left" hideHeader className="w-(--layout-sidebar)">
            <MenuLateral perfil={perfil} alNavegar={() => setAbierto(false)} />
          </SheetContent>
        </Sheet>
      }
      title="Administración"
    />
  )
}

export function MarcoDelBackoffice({ perfil, children }: { perfil: Promise<SidebarUserProfile>; children: ReactNode }) {
  useEffect(() => installFocusModality(), [])
  return (
    <BackofficeNavigationProvider>
      <div className="fixed inset-0 overflow-hidden">
        <WorkspaceLayout sidebar={<MenuLateral perfil={perfil} />} topbar={<BarraDelCelular perfil={perfil} />}>
          {children}
        </WorkspaceLayout>
      </div>
    </BackofficeNavigationProvider>
  )
}
