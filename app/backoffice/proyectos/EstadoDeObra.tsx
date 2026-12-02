import { Badge } from "@/library/atoms/badge/Badge"
import { getBackofficeStatusFilterLabel } from "@/lib/backoffice/proyectosFilters"
import type { BackofficeProjectStatusKind } from "@/lib/backoffice/proyectosQuery"

const TONO = { active: "ok", inactive: "neutral", expired: "caution", disabled: "danger" } as const

/** Cómo está la suscripción de la obra. */
export function EstadoDeObra({ estado }: { estado: BackofficeProjectStatusKind }) {
  return (
    <Badge tone={TONO[estado]} size="compact">
      {getBackofficeStatusFilterLabel(estado)}
    </Badge>
  )
}
