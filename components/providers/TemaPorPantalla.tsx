"use client"

import { usePathname } from "next/navigation"
import { useEffect } from "react"

import { esPantallaMigrada, forzarClaro } from "@/lib/tema"

export function TemaPorPantalla() {
  const pathname = usePathname()
  const migrada = esPantallaMigrada(pathname)
  useEffect(() => {
    forzarClaro(!migrada)
  }, [migrada])
  return null
}
