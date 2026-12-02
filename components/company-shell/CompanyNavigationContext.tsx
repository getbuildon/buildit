"use client"

import {
  createContext,
  useCallback,
  useContext,
  useState,
  useTransition,
  type ReactNode,
} from "react"
import { usePathname, useRouter } from "next/navigation"

type CompanyNavigationContextValue = {
  isNavigating: boolean
  pendingHref: string | null
  navigate: (href: string) => void
}

const CompanyNavigationContext =
  createContext<CompanyNavigationContextValue | null>(null)

export function normalizeCompanyPath(path: string) {
  if (path.length > 1 && path.endsWith("/")) {
    return path.slice(0, -1)
  }

  return path
}

export function hasReachedCompanyNavHref(pathname: string, href: string) {
  return normalizeCompanyPath(pathname) === normalizeCompanyPath(href)
}

export function matchesCompanyNavHref(a: string, b: string) {
  return normalizeCompanyPath(a) === normalizeCompanyPath(b)
}

export function CompanyNavigationProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [pendingHref, setPendingHref] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const navigate = useCallback(
    (href: string) => {
      if (hasReachedCompanyNavHref(pathname, href)) return

      setPendingHref(href)
      startTransition(() => {
        router.push(href)
      })
    },
    [pathname, router],
  )

  // Al llegar a la sección pedida se limpia la espera. Se ajusta durante el render (en vez
  // de en un efecto) para no pintar un cuadro de más con la sección vieja marcada.
  if (pendingHref && hasReachedCompanyNavHref(pathname, pendingHref) && !isPending) {
    setPendingHref(null)
  }

  const isNavigating = pendingHref !== null

  return (
    <CompanyNavigationContext.Provider
      value={{ isNavigating, pendingHref, navigate }}
    >
      {children}
    </CompanyNavigationContext.Provider>
  )
}

export function useCompanyNavigation() {
  const context = useContext(CompanyNavigationContext)

  if (!context) {
    throw new Error(
      "useCompanyNavigation must be used within CompanyNavigationProvider",
    )
  }

  return context
}
