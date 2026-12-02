import {
  formatBillingUsd,
  getBillingEntryTypeLabel,
  getManualPaymentMethodLabel,
  type SubscriptionBillingEntry,
} from "@/lib/backoffice/subscriptionBilling"
import { formatArgentinaTableDate } from "@/lib/datetime/argentinaDateTime"

/** Los cargos y pagos, del más nuevo al más viejo. */
export function Movimientos({ movimientos }: { movimientos: SubscriptionBillingEntry[] }) {
  if (movimientos.length === 0) {
    return (
      <p className="rounded-control border border-dashed border-line p-group text-center text-body text-ink-muted">
        Todavía no hay movimientos. Los cargos por prorrateo y los pagos manuales aparecen acá.
      </p>
    )
  }
  return (
    <ol className="flex flex-col divide-y divide-line rounded-control border border-line">
      {movimientos.map((m) => {
        const tipo = getBillingEntryTypeLabel(m.entryType)
        const detalles = [
          formatArgentinaTableDate(m.effectiveAt),
          m.description,
          m.discountUsd > 0 ? `descuento ${formatBillingUsd(m.discountUsd)}` : null,
          m.interestUsd > 0 ? `interés ${formatBillingUsd(m.interestUsd)}` : null,
        ].filter(Boolean)
        return (
          <li key={m.id} className="flex items-start justify-between gap-snug px-snug py-compact">
            <span className="flex min-w-0 flex-col">
              <span className="text-body">{m.paymentMethod ? `${tipo} · ${getManualPaymentMethodLabel(m.paymentMethod)}` : tipo}</span>
              <span className="text-meta break-words text-ink-muted">{detalles.join(" · ")}</span>
            </span>
            <span className={m.amountUsd < 0 ? "shrink-0 text-label text-fn-ok tabular-nums" : "shrink-0 text-label tabular-nums"}>
              {formatBillingUsd(m.amountUsd, { signed: true })}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
