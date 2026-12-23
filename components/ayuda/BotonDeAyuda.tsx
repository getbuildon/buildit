"use client"

import { CircleHelp } from "lucide-react"

import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { abrirAyuda } from "./abrirAyuda"

/**
 * «Ayuda» en el menú lateral, al pie de las secciones. Va como botón con borde (outline) para que
 * no se confunda con una sección más del menú. `antes`: por ejemplo, cerrar el menú del celular.
 */
export function BotonDeAyuda({ antes }: { antes?: () => void }) {
  return (
    <Button
      variant="outline"
      fullWidth
      // Mismas medidas que los ítems del menú, para que ícono y texto queden en la misma línea (el px descuenta el borde).
      className="h-10 justify-start gap-snug px-[calc(var(--space-snug)-1px)] text-body"
      onClick={() => {
        antes?.()
        abrirAyuda()
      }}
    >
      <Icon icon={CircleHelp} className="text-ink-muted" /> Ayuda
    </Button>
  )
}
