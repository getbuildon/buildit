"use client"

import { Facturacion } from "@/app/backoffice/clientes/Facturacion"
import type { BackofficeProjectRow } from "@/app/backoffice/proyectos/actions"
import { LinkAFicha } from "@/components/backoffice-shell/LinkAFicha"
import { Sheet, SheetContent } from "@/library/organisms/sheet/Sheet"
import { formatDashboardUsd } from "@/lib/backoffice/clientesBilling"

type Props = { obra: BackofficeProjectRow; registrarPago?: boolean; onClose: () => void }

/** La cobranza de una obra en un panel al costado. */
export function PanelDeCobranza({ obra, registrarPago, onClose }: Props) {
  return (
    <Sheet open onOpenChange={(abierto) => (abierto ? null : onClose())}>
      <SheetContent
        title={obra.name}
        description={[
          obra.company?.name,
          obra.planLabel ?? obra.planName ?? "Sin plan",
          obra.amountUsd ? `${formatDashboardUsd(obra.amountUsd)} por mes` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        className="sm:w-[min(92vw,36rem)]"
      >
        <div className="flex flex-col gap-block p-group">
          <LinkAFicha tipo="proyectos" id={obra.id} className="text-body underline">
            Ver la ficha de la obra
          </LinkAFicha>
          <Facturacion obra={obra} registrarPago={registrarPago} />
        </div>
      </SheetContent>
    </Sheet>
  )
}
