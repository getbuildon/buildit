"use client"

import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from "react"

import { useBackofficeNavigation } from "@/components/backoffice-shell/BackofficeNavigationContext"
import { fichaHref } from "@/lib/backoffice/navigation"

/**
 * Un enlace dentro del backoffice: cambia de pantalla sin pedirle nada al servidor
 * (BackofficeNavigationContext). Con Ctrl/Cmd/Shift abre como un enlace común.
 */
export function EnlaceDelBackoffice({
  href,
  children,
  onClick,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) {
  const { navigate } = useBackofficeNavigation()
  const ir = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
    event.preventDefault()
    navigate(href)
  }
  return (
    <a {...props} href={href} onClick={ir}>
      {children}
    </a>
  )
}

type Props = {
  tipo: "usuarios" | "empresas" | "proyectos" | "ayuda"
  id: string
  children: ReactNode
  className?: string
  /** Para el lector de pantalla, cuando el texto visible no alcanza (p. ej. un número). */
  etiqueta?: string
}

/** El nombre de una persona, empresa u obra, que lleva a su ficha. */
export function LinkAFicha({ tipo, id, children, className = "text-label", etiqueta }: Props) {
  return (
    <EnlaceDelBackoffice
      href={fichaHref(tipo, id)}
      aria-label={etiqueta}
      className={`focus-ring self-start rounded-box underline-offset-4 hover:underline ${className}`}
    >
      {children}
    </EnlaceDelBackoffice>
  )
}
