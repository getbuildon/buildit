import type { ComponentProps } from "react"
import { cn } from "../../lib/cn"

/**
 * El botón de menú de la barra del celular. No usa el ícono de Lucide: a 16 px sus tres líneas
 * caen en fracciones de píxel y se ven borrosas y desparejas. Acá miden 18 × 1,5 px, con la
 * misma distancia entre sí, y arrancan justo en el margen del contenido: el botón se corre los
 * 13 px que sobran a cada lado, sin perder los 44 px tocables.
 */
export function MenuButton({
  label = "Abrir menú",
  className,
  type = "button",
  ...props
}: Omit<ComponentProps<"button">, "children" | "aria-label"> & { label?: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(
        "focus-ring state-veil motion-press motion-color relative -mx-[13px] inline-flex size-control shrink-0 cursor-pointer items-center justify-center rounded-control text-ink",
        className,
      )}
      {...props}
    >
      <svg aria-hidden focusable="false" width="18" height="14" viewBox="0 0 18 14" fill="currentColor" className="shrink-0">
        <rect y="0.5" width="18" height="1.5" rx="0.75" />
        <rect y="6" width="18" height="1.5" rx="0.75" />
        <rect y="11.5" width="18" height="1.5" rx="0.75" />
      </svg>
    </button>
  )
}
