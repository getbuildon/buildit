"use client"

import { useRouter } from "next/navigation"
import { ChevronDown, LogOut, UserCircle } from "lucide-react"

import { Avatar } from "@/library/atoms/avatar/Avatar"
import { Badge } from "@/library/atoms/badge/Badge"
import { Icon } from "@/library/atoms/icon/Icon"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/library/molecules/menu/Menu"

import { useAppRouteNavigation } from "@/components/navigation/AppRouteLoadingProvider"
import { OpcionesDeTema } from "@/components/tema/ModoDeColor"
import { useAuth } from "@/context/AuthContextSupabase"
import { postLogoutPath } from "@/lib/auth/postLogout"
import type { SidebarUserProfile } from "@/lib/profile/sidebarUserProfile"

/** Adónde lleva «Mi Perfil» desde la empresa (el perfil suelto, con «Volver»). */
export const PERFIL_DESDE_LA_EMPRESA = "/perfil"

/** Cierra la sesión y lleva al ingreso que corresponde. */
export function useSalirDeLaEmpresa() {
  const { logOut } = useAuth()
  const router = useRouter()
  return async () => {
    const destino = postLogoutPath()
    await logOut()
    router.replace(destino)
    router.refresh()
  }
}

/**
 * La tarjeta de la persona al pie del menú de la empresa, con el menú que sube:
 * Mi Perfil y Cerrar sesión. Armado con el Menu de la librería (teclado y foco incluidos).
 */
export function CompanyUserMenuDropdown({ userProfile }: { userProfile: SidebarUserProfile }) {
  const { navigate } = useAppRouteNavigation()
  const { user } = useAuth()
  const salir = useSalirDeLaEmpresa()
  const correo = userProfile.email || user?.email

  return (
    <div className="flex items-center gap-snug rounded-control bg-canvas-sunken p-snug">
      <Avatar name={userProfile.fullName} src={userProfile.avatarUrl} size="sm" tone="naranja" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-label font-semibold">{userProfile.fullName}</p>
        <p className="truncate text-meta">{userProfile.roleLabel}</p>
      </div>
      <Menu>
        <MenuTrigger asChild>
          <button
            type="button"
            aria-label="Menú de usuario"
            className="focus-ring motion-color motion-press group/trigger grid size-6 shrink-0 cursor-pointer place-items-center rounded-compact bg-canvas-track text-ink hover:bg-surface-pressed data-[state=open]:bg-canvas-inverse data-[state=open]:text-ink-inverse"
          >
            <Icon
              icon={ChevronDown}
              size="xs"
              className="transition-transform duration-(--duration-base) group-data-[state=open]/trigger:rotate-180"
            />
          </button>
        </MenuTrigger>
        <MenuContent side="top" className="w-56">
          <div className="flex flex-col border-b border-line px-compact pt-compact pb-snug">
            <p className="truncate text-label">{userProfile.fullName}</p>
            {correo ? (
              <p className="truncate text-meta text-ink-muted" title={correo}>
                {correo}
              </p>
            ) : null}
            {userProfile.roleLabel ? <Badge className="mt-compact self-start">{userProfile.roleLabel}</Badge> : null}
          </div>
          <MenuItem icon={UserCircle} className="mt-related" onSelect={() => navigate(PERFIL_DESDE_LA_EMPRESA)}>
            Mi Perfil
          </MenuItem>
          <MenuSeparator />
          <OpcionesDeTema mantenerAbierto />
          <MenuSeparator />
          <MenuItem icon={LogOut} tone="danger" onSelect={() => void salir()}>
            Cerrar sesión
          </MenuItem>
        </MenuContent>
      </Menu>
    </div>
  )
}
