"use client"

import { useEffect, useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"

import { previewBackofficeSubscriptionPlanChange } from "@/app/backoffice/proyectos/actions"
import type { ValorDeSuscripcion } from "@/app/backoffice/proyectos/CamposDeSuscripcion"
import { Notice } from "@/library/molecules/notice/Notice"
import { backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { formatProrationUsd } from "@/lib/backoffice/subscriptionProration"

/** Lo que se va a cobrar o acreditar por el cambio, antes de confirmar. */
export function Prorrateo({ obraId, valor }: { obraId: string; valor: ValorDeSuscripcion }) {
  const [estable, setEstable] = useState(valor)
  useEffect(() => {
    const reloj = window.setTimeout(() => setEstable(valor), 350)
    return () => window.clearTimeout(reloj)
  }, [valor])

  const query = useQuery({
    queryKey: [...backofficeQueryKeys.all, "prorrateo", obraId, estable],
    queryFn: () => previewBackofficeSubscriptionPlanChange(obraId, estable),
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 0,
  })
  const vista = query.data
  if (query.isError) return <Notice tone="caution">No pudimos calcular el prorrateo. Se calcula igual al guardar.</Notice>
  if (!vista?.applies) return null

  const p = vista.proration
  return (
    <Notice tone={vista.cycleReset ? "caution" : "info"} title={vista.cycleReset ? "Se reinicia el ciclo" : "Ajuste prorrateado"}>
      <span className="block">{vista.message}</span>
      {p?.canCalculate ? (
        <span className="mt-compact flex flex-wrap gap-x-group gap-y-related">
          <span>
            Crédito <strong className="tabular-nums">{formatProrationUsd(-p.creditUsd)}</strong>
          </span>
          <span>
            Plan nuevo <strong className="tabular-nums">{formatProrationUsd(p.chargeUsd)}</strong>
          </span>
          <span>
            Neto <strong className="tabular-nums">{formatProrationUsd(p.netAmountUsd)}</strong>
          </span>
        </span>
      ) : null}
    </Notice>
  )
}
