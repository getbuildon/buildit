import { computeProjectOverdueDebtUsd } from "@/lib/backoffice/dashboardBilling"
import {
  resolvePlanGroupId,
  type BackofficeProjectSubscriptionDetails,
  type BackofficeSubscriptionPlanOption,
} from "@/lib/backoffice/projectSubscriptionForm"
import { summarizeBillingEntries, type SubscriptionBillingEntry, type SubscriptionBillingSummary } from "@/lib/backoffice/subscriptionBilling"

/**
 * Armado de los datos de una obra del backoffice (plan, suscripción, facturación) a partir de las
 * filas de la base. Lo usan las acciones del servidor de la app y las lecturas por el servidor de
 * datos (lib/api/backoffice.ts), que trae las mismas filas: un solo lugar para las cuentas.
 */

const aNumero = (value: number | string | null | undefined): number | null => {
  if (value == null) return null
  const parsed = typeof value === "number" ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

const primera = <T>(value: T | T[] | null | undefined): T | null => (value == null ? null : Array.isArray(value) ? (value[0] ?? null) : value)

export type SubscriptionPlanRow = {
  id: string
  slug: string
  name: string
  surface_label: string
  surface_max_m2: number | null
  monthly_price_usd: number | null
  annual_monthly_price_usd: number | null
  price_label: string
}

export const COLUMNAS_DE_PLAN = "id, slug, name, surface_label, surface_max_m2, monthly_price_usd, annual_monthly_price_usd, price_label"

export function mapSubscriptionPlanRow(plan: SubscriptionPlanRow): BackofficeSubscriptionPlanOption & { isCustom: boolean } {
  return {
    id: plan.id,
    slug: plan.slug,
    name: plan.name,
    surfaceLabel: plan.surface_label,
    surfaceMaxM2: aNumero(plan.surface_max_m2),
    monthlyPriceUsd: aNumero(plan.monthly_price_usd),
    annualMonthlyPriceUsd: aNumero(plan.annual_monthly_price_usd),
    priceLabel: plan.price_label,
    groupId: resolvePlanGroupId(plan.slug),
    isCustom: plan.slug.startsWith("custom-"),
  }
}

/** Los planes que se ofrecen (sin los «a medida»), ya ordenados. */
export function armarPlanes(filas: SubscriptionPlanRow[]): BackofficeSubscriptionPlanOption[] {
  return filas.map((plan) => {
    const { isCustom, ...opcion } = mapSubscriptionPlanRow(plan)
    void isCustom
    return opcion
  })
}

export type FilaDeSuscripcion = {
  id: string
  status: string
  billing_interval: string
  started_at: string
  renews_at: string | null
  plan: SubscriptionPlanRow | SubscriptionPlanRow[] | null
}

export const COLUMNAS_DE_SUSCRIPCION = `id, status, billing_interval, started_at, renews_at, plan:subscription_plans ( ${COLUMNAS_DE_PLAN} )`

export function armarSuscripcion(fila: FilaDeSuscripcion | null): BackofficeProjectSubscriptionDetails | null {
  if (!fila) return null
  const plan = primera(fila.plan)
  if (!plan) return null
  return {
    subscriptionId: fila.id,
    status: fila.status as BackofficeProjectSubscriptionDetails["status"],
    billingInterval: fila.billing_interval === "annual" ? "annual" : "monthly",
    startedAt: fila.started_at,
    renewsAt: fila.renews_at ?? null,
    plan: mapSubscriptionPlanRow(plan),
  }
}

export type FilaDeCargo = {
  id: string
  project_id: string
  entry_type: string
  amount_usd: number | string
  discount_usd?: number | string | null
  interest_usd?: number | string | null
  description: string | null
  effective_at: string
  payment_method: string | null
  created_at: string
}

export const COLUMNAS_DE_CARGO = "id, project_id, entry_type, amount_usd, discount_usd, interest_usd, description, effective_at, payment_method, created_at"

export function mapBillingEntryRow(row: FilaDeCargo): SubscriptionBillingEntry {
  return {
    id: row.id,
    projectId: row.project_id,
    entryType: row.entry_type as SubscriptionBillingEntry["entryType"],
    amountUsd: Number(row.amount_usd),
    discountUsd: Number(row.discount_usd ?? 0),
    interestUsd: Number(row.interest_usd ?? 0),
    description: row.description,
    effectiveAt: row.effective_at,
    paymentMethod: row.payment_method,
    createdAt: row.created_at,
  }
}

/** Movimientos de la obra (más nuevos primero), saldo, deuda vencida y lo que falta cobrar. */
export function armarFacturacion(
  filas: FilaDeCargo[],
  intervalo: string | null,
  ahora = new Date(),
): SubscriptionBillingSummary {
  const entries = filas.map(mapBillingEntryRow)
  const summary = summarizeBillingEntries(entries)
  const debtUsd =
    intervalo != null
      ? computeProjectOverdueDebtUsd(
          entries.map((e) => ({ amountUsd: e.amountUsd, effectiveAt: e.effectiveAt })),
          { billingInterval: intervalo === "annual" ? "annual" : "monthly" },
          ahora,
        )
      : 0
  const receivableUsd = Math.max(0, summary.balanceUsd - debtUsd)
  return {
    ...summary,
    debtUsd: Math.round(debtUsd * 100) / 100,
    receivableUsd: Math.round(receivableUsd * 100) / 100,
    entries,
  }
}
