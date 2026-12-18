"use client"

import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Minus, Plus } from "lucide-react"

import { FormularioDeMovimiento, type TipoDeMovimiento } from "@/app/backoffice/clientes/FormularioDeMovimiento"
import { Movimientos } from "@/app/backoffice/clientes/Movimientos"
import type { BackofficeProjectRow } from "@/app/backoffice/proyectos/actions"
import { leerFacturacionDeObra } from "@/lib/api/backoffice"
import { useToast } from "@/components/ui/toast"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { Notice } from "@/library/molecules/notice/Notice"
import { backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { formatBillingBalanceLabel, formatBillingUsd } from "@/lib/backoffice/subscriptionBilling"
import { formatArgentinaTableDate } from "@/lib/datetime/argentinaDateTime"

/** La facturación de una obra: saldo, movimientos y anotar pagos o cargos. */
export function Facturacion({ obra, registrarPago = false }: { obra: BackofficeProjectRow; registrarPago?: boolean }) {
  const toast = useToast()
  const [formulario, setFormulario] = useState<TipoDeMovimiento | null>(registrarPago ? "pago" : null)

  const query = useQuery({
    queryKey: [...backofficeQueryKeys.all, "facturacion", obra.id],
    queryFn: () => leerFacturacionDeObra(obra.id),
  })

  return (
    <div className="flex flex-col gap-block">
      {formulario ? (
        <FormularioDeMovimiento
          key={formulario}
          tipo={formulario}
          obra={obra}
          onCancelar={() => setFormulario(null)}
          onListo={() => {
            toast.success(formulario === "pago" ? "Pago registrado." : "Cargo registrado.")
            setFormulario(null)
          }}
        />
      ) : (
        <div className="flex flex-wrap gap-compact">
          <Button onClick={() => setFormulario("pago")}>
            <Icon icon={Plus} /> Registrar pago
          </Button>
          <Button variant="outline" onClick={() => setFormulario("cargo")}>
            <Icon icon={Minus} /> Registrar cargo
          </Button>
        </div>
      )}
      {query.data ? (
        <>
          <dl className="grid grid-cols-2 gap-compact">
            <Dato nombre="Saldo" valor={formatBillingBalanceLabel(query.data.balanceUsd)} />
            <Dato nombre="Deuda vencida" valor={query.data.debtUsd > 0 ? formatBillingUsd(query.data.debtUsd) : "—"} peligro={query.data.debtUsd > 0} />
            <Dato nombre="Cargos" valor={formatBillingUsd(query.data.totalChargesUsd)} />
            <Dato
              nombre="Pagos"
              valor={formatBillingUsd(query.data.totalPaymentsUsd)}
              nota={obra.lastPayment ? `Último: ${formatArgentinaTableDate(obra.lastPayment.at)}` : undefined}
            />
          </dl>
          <section aria-labelledby="movimientos-de-la-obra" className="flex flex-col gap-compact">
            <h3 id="movimientos-de-la-obra" className="text-label">
              Movimientos
            </h3>
            <Movimientos movimientos={query.data.entries} />
          </section>
        </>
      ) : query.isError ? (
        <Notice
          tone="danger"
          action={
            <Button variant="outline" size="compact" onClick={() => void query.refetch()}>
              Reintentar
            </Button>
          }
        >
          No pudimos cargar los movimientos.
        </Notice>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-compact">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex flex-col gap-related rounded-control border border-line p-snug">
                <Skeleton shape="text" className="w-16 text-meta" />
                <Skeleton className="h-4 w-24 max-w-full" />
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-compact">
            <Skeleton shape="text" className="w-24 text-label" />
            <div className="flex flex-col divide-y divide-line rounded-control border border-line">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-start justify-between gap-snug px-snug py-compact">
                  <div className="flex min-w-0 flex-col gap-related">
                    <Skeleton className="h-4 w-36" />
                    <Skeleton shape="text" className="w-48 max-w-full text-meta" />
                  </div>
                  <Skeleton className="h-4 w-16" />
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function Dato({ nombre, valor, nota, peligro }: { nombre: string; valor: string; nota?: string; peligro?: boolean }) {
  return (
    <div className="rounded-control border border-line p-snug">
      <dt className="text-meta text-ink-muted">{nombre}</dt>
      <dd className={peligro ? "text-label text-fn-danger" : "text-label"}>{valor}</dd>
      {nota ? <dd className="text-meta text-ink-muted">{nota}</dd> : null}
    </div>
  )
}
