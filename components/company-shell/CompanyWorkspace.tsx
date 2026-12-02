"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ArrowRightLeft, LogOut, Menu as IconoMenu, UserCircle, X } from "lucide-react"
import { useCallback, useEffect, useState, type MouseEvent, type ReactNode } from "react"

import { Avatar } from "@/library/atoms/avatar/Avatar"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { Spinner } from "@/library/atoms/spinner/Spinner"
import { Tooltip } from "@/library/atoms/tooltip/Tooltip"
import { installFocusModality } from "@/library/foundations/focus/modality"
import { WorkspaceLayout } from "@/library/layouts/workspace/WorkspaceLayout"
import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/library/organisms/sheet/Sheet"
import { Sidebar, SidebarItem, SidebarSection } from "@/library/organisms/sidebar/Sidebar"

import {
  CompanyNavigationProvider,
  matchesCompanyNavHref,
  useCompanyNavigation,
} from "@/components/company-shell/CompanyNavigationContext"
import { LogoDeLaEmpresa } from "@/components/empresa/LogoDeLaEmpresa"
import { SegmentadoDeTema } from "@/components/tema/ModoDeColor"
import { useAppRouteNavigation } from "@/components/navigation/AppRouteLoadingProvider"
import type { CompanyData } from "@/lib/company/getCompanies"
import { COMPANY_NAV_ITEMS, companyHref, isCompanyNavActive } from "@/lib/company/navigation"
import type { SidebarUserProfile } from "@/lib/profile/sidebarUserProfile"

import { CompanyUserMenuDropdown, PERFIL_DESDE_LA_EMPRESA, useSalirDeLaEmpresa } from "./CompanyUserMenuDropdown"

/**
 * El marco de las pantallas de la empresa, armado con la librería BuildOn igual que el
 * de la obra (MarcoDeObra): menú lateral flotante desde 1024 px y, abajo de eso, la barra
 * con la empresa y el menú que baja desde arriba.
 */

type DatosDelMarco = {
  company: CompanyData
  userProfile: SidebarUserProfile
}

/* ------------------------------------------------------------------ Piezas */

function IdentidadDeLaEmpresa({ company }: { company: CompanyData }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-snug">
      <LogoDeLaEmpresa logoUrl={company.logoUrl} />
      <div className="flex min-w-0 flex-col">
        <p className="truncate text-label font-semibold">{company.name}</p>
        <p className="truncate text-meta">Empresa</p>
      </div>
    </div>
  )
}

/** Volver al inicio (para elegir una obra u otra empresa). */
function VolverAlInicio() {
  const { navigate } = useAppRouteNavigation()
  return (
    <Tooltip content="Volver al inicio">
      <Link
        href="/home"
        aria-label="Volver al inicio"
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return
          event.preventDefault()
          navigate("/home")
        }}
        className="focus-ring motion-color grid size-6 shrink-0 place-items-center rounded-compact bg-canvas-track text-ink-subtle hover:text-ink-muted"
      >
        <Icon icon={ArrowRightLeft} size="xs" />
      </Link>
    </Tooltip>
  )
}

/** Las secciones de la empresa. Marca la actual (o a la que se está yendo). */
function Secciones({ companyId, alNavegar }: { companyId: string; alNavegar?: () => void }) {
  const pathname = usePathname()
  const { navigate, pendingHref } = useCompanyNavigation()

  return (
    <SidebarSection>
      {COMPANY_NAV_ITEMS.map((item) => {
        const href = companyHref(companyId, item.segment)
        const activa = pendingHref ? matchesCompanyNavHref(pendingHref, href) : isCompanyNavActive(pathname, companyId, item.segment)
        const ir = (event: MouseEvent<HTMLAnchorElement>) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return
          event.preventDefault()
          alNavegar?.()
          if (!activa) navigate(href)
        }
        return (
          <SidebarItem key={item.segment} asChild icon={item.icon} active={activa}>
            <Link href={href} onClick={ir}>
              {item.label}
            </Link>
          </SidebarItem>
        )
      })}
    </SidebarSection>
  )
}

function MenuLateral({ company, userProfile }: DatosDelMarco) {
  return (
    <Sidebar
      variant="floating"
      label="Secciones de la empresa"
      header={
        <>
          <IdentidadDeLaEmpresa company={company} />
          <VolverAlInicio />
        </>
      }
      footer={<CompanyUserMenuDropdown userProfile={userProfile} />}
    >
      <Secciones companyId={company.id} />
    </Sidebar>
  )
}

/** Celular y tablet: barra de 80 con la empresa; el menú baja desde arriba. */
function BarraDelCelular({ company, userProfile }: DatosDelMarco) {
  const { navigate } = useAppRouteNavigation()
  const salir = useSalirDeLaEmpresa()
  const pathname = usePathname()
  // El menú queda abierto solo en la sección donde se abrió: al cambiar de sección se cierra.
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null)
  const abierto = abiertoEn === pathname
  const setAbierto = useCallback((valor: boolean) => setAbiertoEn(valor ? pathname : null), [pathname])

  // Al pasar a pantalla grande, el menú se cierra.
  useEffect(() => {
    const grande = window.matchMedia("(min-width: 1024px)")
    const cerrar = () => grande.matches && setAbierto(false)
    grande.addEventListener("change", cerrar)
    return () => grande.removeEventListener("change", cerrar)
  }, [setAbierto])

  const fila = (boton: ReactNode) => (
    <div className="flex h-20 items-center justify-between gap-snug px-block">
      <IdentidadDeLaEmpresa company={company} />
      <div className="flex shrink-0 items-center gap-compact">
        <VolverAlInicio />
        {boton}
      </div>
    </div>
  )

  return (
    <div className="relative bg-canvas-raised">
      <Sheet open={abierto} onOpenChange={setAbierto}>
        {fila(
          <SheetTrigger asChild>
            <IconButton icon={IconoMenu} label="Abrir menú" tooltip={false} size="large" />
          </SheetTrigger>,
        )}
        <SheetContent side="top" title="Menú de la empresa" hideHeader className="bg-canvas-raised shadow-near">
          {fila(
            <SheetClose asChild>
              <IconButton icon={X} label="Cerrar menú" tooltip={false} size="large" />
            </SheetClose>,
          )}
          <nav aria-label="Secciones de la empresa" className="flex flex-col px-block pt-group pb-block">
            <Secciones companyId={company.id} alNavegar={() => setAbierto(false)} />
            <div className="mt-group flex flex-col gap-related border-t border-line pt-group">
              <div className="mb-compact flex items-center gap-snug rounded-control bg-canvas-sunken p-snug">
                <Avatar name={userProfile.fullName} src={userProfile.avatarUrl} size="sm" tone="naranja" />
                <div className="flex min-w-0 flex-col">
                  <p className="truncate text-label font-semibold">{userProfile.fullName}</p>
                  <p className="truncate text-meta">{userProfile.roleLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAbierto(false)
                  navigate(PERFIL_DESDE_LA_EMPRESA)
                }}
                className="focus-ring state-veil flex min-h-10 cursor-pointer items-center gap-snug rounded-control px-snug text-label text-ink"
              >
                <Icon icon={UserCircle} className="text-ink-muted" /> Mi Perfil
              </button>
              <div className="flex flex-col gap-compact px-snug py-compact">
                <p className="text-meta text-ink-muted">Modo de color</p>
                <SegmentadoDeTema />
              </div>
              <button
                type="button"
                onClick={() => {
                  setAbierto(false)
                  void salir()
                }}
                className="focus-ring flex min-h-10 cursor-pointer items-center gap-snug rounded-control px-snug text-label text-fn-danger hover:bg-fn-danger-canvas"
              >
                <Icon icon={LogOut} /> Cerrar sesión
              </button>
            </div>
          </nav>
        </SheetContent>
      </Sheet>
    </div>
  )
}

/* ------------------------------------------------------------------ Marco */

type CompanyWorkspaceProps = DatosDelMarco & { children: ReactNode }

export function CompanyWorkspace({ company, userProfile, children }: CompanyWorkspaceProps) {
  return (
    <CompanyNavigationProvider>
      <MarcoDeLaEmpresa company={company} userProfile={userProfile}>
        {children}
      </MarcoDeLaEmpresa>
    </CompanyNavigationProvider>
  )
}

function MarcoDeLaEmpresa({ company, userProfile, children }: CompanyWorkspaceProps) {
  useEffect(() => installFocusModality(), [])
  // Precarga el inicio: «Volver al inicio» no espera al servidor.
  const router = useRouter()
  useEffect(() => router.prefetch("/home"), [router])
  const { isNavigating } = useCompanyNavigation()
  const datos = { company, userProfile }

  return (
    <WorkspaceLayout className="w-full" sidebar={<MenuLateral {...datos} />} topbar={<BarraDelCelular {...datos} />}>
      <div className="relative" aria-busy={isNavigating || undefined}>
        {/* Mientras se cambia de sección: la pantalla actual queda velada y gira el indicador. */}
        {isNavigating ? (
          <div className="absolute inset-0 z-(--z-sticky) flex items-start justify-center bg-canvas/70 pt-chapter">
            <Spinner size="lg" label="Cargando la sección" className="text-action" />
          </div>
        ) : null}
        {children}
      </div>
    </WorkspaceLayout>
  )
}
