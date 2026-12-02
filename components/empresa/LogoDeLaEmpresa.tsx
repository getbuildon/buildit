import { Building2 } from "lucide-react"

import { Icon } from "@/library/atoms/icon/Icon"
import { cn } from "@/library/lib/cn"

/**
 * El logo de la empresa, o el edificio sobre naranja si todavía no tiene. Se usa en el
 * menú de la empresa (chico) y en Información (grande, para cambiarlo).
 */
export function LogoDeLaEmpresa({
  logoUrl,
  nombre,
  tamano = "sm",
  className,
}: {
  logoUrl: string | null | undefined
  /** Para el texto alternativo. Vacío si el nombre ya está escrito al lado. */
  nombre?: string
  tamano?: "sm" | "lg"
  className?: string
}) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-control",
        tamano === "sm" ? "size-9" : "size-16",
        logoUrl ? "border border-line bg-canvas-raised" : "bg-action text-action-ink",
        className,
      )}
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- logos subidos por la empresa, sin optimizar
        <img src={logoUrl} alt={nombre ? `Logo de ${nombre}` : ""} className="size-full object-cover" />
      ) : (
        <Icon icon={Building2} size={tamano === "sm" ? "sm" : "lg"} />
      )}
    </span>
  )
}
