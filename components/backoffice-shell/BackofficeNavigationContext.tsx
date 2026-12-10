"use client"

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react"
import { usePathname, useSearchParams } from "next/navigation"

type BackofficeNavigationContextValue = {
  isNavigating: boolean
  pendingHref: string | null
  navigate: (href: string) => void
}

const BackofficeNavigationContext =
  createContext<BackofficeNavigationContextValue | null>(null)

function normalizeBackofficePath(path: string) {
  if (path.length > 1 && path.endsWith("/")) {
    return path.slice(0, -1)
  }

  return path
}

export function matchesBackofficeNavHref(a: string, b: string) {
  return normalizeBackofficePath(a) === normalizeBackofficePath(b)
}

function isSameBackofficeRoute(pathname: string, href: string) {
  const current = normalizeBackofficePath(pathname.split("?")[0] ?? pathname)
  const target = normalizeBackofficePath(href.split("?")[0] ?? href)
  // Exacta: desde una ficha (/empresas/{id}) se puede volver a su lista.
  return current === target
}

/**
 * Moverse dentro del backoffice sin pedirle nada al servidor: las secciones se arman en el
 * navegador (BackofficeApp), así que alcanza con cambiar la dirección. Next sincroniza
 * `usePathname` y `useSearchParams` con `history.pushState`/`replaceState`, y atrás/adelante
 * siguen andando. Fuera del backoffice (la app de la obra), carga completa.
 */
export function irEnElBackoffice(href: string, opciones: { reemplazar?: boolean } = {}) {
  if (!href.startsWith("/backoffice")) {
    window.location.assign(href)
    return
  }
  if (opciones.reemplazar) window.history.replaceState(null, "", href)
  else window.history.pushState(null, "", href)
  window.scrollTo({ top: 0 })
}

export function BackofficeNavigationProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()

  // Cambiar la dirección es instantáneo (no hay pedido al servidor que esperar): no hace falta
  // un estado «yendo a…». Se mantienen los campos para quien los lee.
  const navigate = useCallback(
    (href: string) => {
      const targetPath = href.split("?")[0] ?? href
      if (isSameBackofficeRoute(pathname, targetPath)) return
      irEnElBackoffice(href)
    },
    [pathname],
  )

  const value = useMemo(() => ({ isNavigating: false, pendingHref: null, navigate }), [navigate])

  return <BackofficeNavigationContext.Provider value={value}>{children}</BackofficeNavigationContext.Provider>
}

export function useBackofficeSearchParams() {
  const { pendingHref } = useBackofficeNavigation()
  const searchParams = useSearchParams()

  return useMemo(() => {
    if (!pendingHref) return searchParams
    const queryIndex = pendingHref.indexOf("?")
    const query = queryIndex >= 0 ? pendingHref.slice(queryIndex + 1) : ""
    return new URLSearchParams(query)
  }, [pendingHref, searchParams])
}

export function useBackofficeNavigation() {
  const context = useContext(BackofficeNavigationContext)

  if (!context) {
    throw new Error(
      "useBackofficeNavigation must be used within BackofficeNavigationProvider",
    )
  }

  return context
}
