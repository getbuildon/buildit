import { LogoMark } from "@/library/atoms/logo-mark/LogoMark"

/**
 * El logo de la empresa, o el edificio sobre naranja si todavía no tiene. Se usa en el
 * menú de la empresa (chico) y en Información (grande, para cambiarlo). Cualquier imagen
 * se ve entera y prolija: ver LogoMark.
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
  return <LogoMark src={logoUrl} alt={nombre ? `Logo de ${nombre}` : ""} size={tamano} className={className} />
}
