import type { SVGProps } from "react"
import { cn } from "../../lib/cn"

/**
 * El símbolo de cota de nivel de los planos: un círculo con dos cuartos llenos (arriba a la
 * derecha y abajo a la izquierda) y la cruz que lo atraviesa. Lucide no lo tiene; se dibuja
 * con el mismo tamaño y trazo que los demás íconos y toma el color del texto.
 * Decorativo por defecto; con `label` se anuncia.
 */
export function IconoDeNivel({ label, className, ...props }: Omit<SVGProps<SVGSVGElement>, "children"> & { label?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
      focusable="false"
      className={cn("size-icon-sm shrink-0", className)}
      style={{ strokeWidth: "var(--icon-stroke)" }}
      {...props}
    >
      <path d="M12 12V5.5A6.5 6.5 0 0 1 18.5 12Z" fill="currentColor" stroke="none" />
      <path d="M12 12v6.5A6.5 6.5 0 0 1 5.5 12Z" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="6.5" />
      <path d="M12 2v20M2 12h20" />
    </svg>
  )
}
