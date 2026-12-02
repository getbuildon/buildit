"use client"

import { Button } from "@/library/atoms/button/Button"
import { Notice } from "@/library/molecules/notice/Notice"
import { formatSquareMeters } from "@/lib/projects/structureSurfaceLimits"

type StructureSurfaceLimitBannerProps = {
  planSurfaceMaxM2: number
  onUpgradeClick: () => void
  upgradeDisabled?: boolean
}

/**
 * Aviso de que la superficie supera la del plan, con el pedido de mejora.
 * El atributo data-structure-surface-limit-banner es el que busca el scroll al aviso.
 */
export function StructureSurfaceLimitBanner({
  planSurfaceMaxM2,
  onUpgradeClick,
  upgradeDisabled = false,
}: StructureSurfaceLimitBannerProps) {
  return (
    <div data-structure-surface-limit-banner>
      <Notice
        tone="info"
        title={`Superaste la superficie permitida por tu plan (${formatSquareMeters(planSurfaceMaxM2)}).`}
        action={
          <Button
            variant="outline"
            size="compact"
            onClick={onUpgradeClick}
            disabled={upgradeDisabled}
          >
            Mejorar plan
          </Button>
        }
      >
        Para agregar más metros cuadrados, pedile una mejora del plan al administrador de la
        organización.
      </Notice>
    </div>
  )
}
