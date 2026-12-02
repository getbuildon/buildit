"use client"

import NextLink from "next/link"
import type { ReactNode } from "react"

import { fichaHref } from "@/lib/backoffice/navigation"

type Props = { tipo: "usuarios" | "empresas" | "proyectos"; id: string; children: ReactNode; className?: string }

/** El nombre de una persona, empresa u obra, que lleva a su ficha. */
export function LinkAFicha({ tipo, id, children, className = "text-label" }: Props) {
  return (
    <NextLink
      href={fichaHref(tipo, id)}
      prefetch={false}
      className={`focus-ring self-start rounded-box underline-offset-4 hover:underline ${className}`}
    >
      {children}
    </NextLink>
  )
}
