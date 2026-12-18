"use client"

import { Input } from "@/library/atoms/input/Input"
import { DatePicker } from "@/library/molecules/date-picker/DatePicker"
import { Field } from "@/library/molecules/field/Field"
import { conFormato } from "@/components/backoffice-shell/conFormato"
import { FormattedInput } from "@/library/molecules/formatted-input/FormattedInput"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { Select, SelectItem } from "@/library/molecules/select/Select"
import { formatDashboardInputDate, parseDashboardInputDate } from "@/lib/backoffice/dashboardPeriodClient"
import {
  formatPlanPricePreview,
  type BackofficeBillingInterval,
  type BackofficePlanGroupId,
  type BackofficeProjectSubscriptionInput,
  type BackofficeSubscriptionPlanOption,
} from "@/lib/backoffice/projectSubscriptionForm"
import { BACKOFFICE_PLAN_FILTER_GROUPS } from "@/lib/backoffice/proyectosFilters"

export type ValorDeSuscripcion = BackofficeProjectSubscriptionInput

const PLAN_VACIO = { name: "", surfaceLabel: "", surfaceMaxM2: "", monthlyPriceUsd: "", annualMonthlyPriceUsd: "" }

export function suscripcionVacia(): ValorDeSuscripcion {
  return {
    planGroupId: "compacto",
    planSlug: "compacto-60",
    billingInterval: "monthly",
    billingStartDate: formatDashboardInputDate(new Date()),
    customPlan: { ...PLAN_VACIO },
  }
}

const GRUPOS: { id: BackofficePlanGroupId; label: string }[] = [
  ...BACKOFFICE_PLAN_FILTER_GROUPS.map((g) => ({ id: g.id as BackofficePlanGroupId, label: g.label })),
  { id: "custom", label: "Personalizado" },
]

type Props = {
  valor: ValorDeSuscripcion
  planes: BackofficeSubscriptionPlanOption[]
  onCambiar: (valor: ValorDeSuscripcion) => void
  /** Editando: la fecha es el inicio del período actual. */
  editando?: boolean
  disabled?: boolean
}

/** Plan, facturación e inicio de la suscripción de una obra. */
export function CamposDeSuscripcion({ valor, planes, onCambiar, editando = false, disabled = false }: Props) {
  const grupo = BACKOFFICE_PLAN_FILTER_GROUPS.find((g) => g.id === valor.planGroupId)
  const opciones = (grupo?.tiers ?? [])
    .map((t) => planes.find((p) => p.slug === t.slug))
    .filter((p): p is BackofficeSubscriptionPlanOption => p != null)
  const elegido = valor.planGroupId === "custom" ? null : (planes.find((p) => p.slug === valor.planSlug) ?? null)
  const personalizado = valor.customPlan ?? PLAN_VACIO

  const cambiar = (parte: Partial<ValorDeSuscripcion>) => onCambiar({ ...valor, ...parte })
  const cambiarGrupo = (planGroupId: BackofficePlanGroupId) =>
    cambiar({
      planGroupId,
      planSlug: planGroupId === "custom" ? undefined : BACKOFFICE_PLAN_FILTER_GROUPS.find((g) => g.id === planGroupId)?.tiers[0]?.slug,
      existingPlanId: undefined,
    })
  const campo = (clave: keyof typeof PLAN_VACIO) => ({
    value: personalizado[clave] ?? "",
    disabled,
    onChange: (e: { target: { value: string } }) => cambiar({ customPlan: { ...PLAN_VACIO, ...personalizado, [clave]: e.target.value } }),
  })

  return (
    <div className="flex flex-col gap-group">
      <div className="grid gap-group sm:grid-cols-2">
        <Field label="Tipo de plan" required>
          <Select value={valor.planGroupId} disabled={disabled} onValueChange={(v) => cambiarGrupo(v as BackofficePlanGroupId)}>
            {GRUPOS.map((g) => (
              <SelectItem key={g.id} value={g.id}>
                {g.label}
              </SelectItem>
            ))}
          </Select>
        </Field>
        {valor.planGroupId === "custom" ? null : (
          <Field
            label="Superficie"
            required
            description={elegido ? formatPlanPricePreview(elegido, valor.billingInterval) : undefined}
          >
            <Select value={valor.planSlug ?? ""} disabled={disabled} onValueChange={(planSlug) => cambiar({ planSlug })}>
              {opciones.map((p) => (
                <SelectItem key={p.slug} value={p.slug}>
                  {p.surfaceLabel}
                </SelectItem>
              ))}
            </Select>
          </Field>
        )}
      </div>

      {valor.planGroupId === "custom" ? (
        <>
          <Field label="Nombre del plan" required>
            <Input placeholder="Plan especial cliente X" {...campo("name")} />
          </Field>
          <Field label="Descripción de superficie" required>
            <Input placeholder="Superficie hasta 800 m²" {...campo("surfaceLabel")} />
          </Field>
          <div className="grid gap-group sm:grid-cols-3">
            <Field label="Superficie máx. (m²)" optional>
              <FormattedInput format="number" decimals={0} placeholder="800" {...conFormato(campo("surfaceMaxM2"))} />
            </Field>
            <Field label="Precio mensual (USD)" required={!personalizado.annualMonthlyPriceUsd}>
              <FormattedInput format="number" placeholder="900" {...conFormato(campo("monthlyPriceUsd"))} />
            </Field>
            <Field label="Por mes, pagando el año (USD)" required={!personalizado.monthlyPriceUsd}>
              <FormattedInput format="number" placeholder="720" {...conFormato(campo("annualMonthlyPriceUsd"))} />
            </Field>
          </div>
          <p className="text-meta text-ink-muted">Alcanza con uno de los dos precios.</p>
        </>
      ) : null}

      <div className="grid gap-group sm:grid-cols-2">
        <div className="flex flex-col gap-compact">
          <p className="text-label" aria-hidden>
            Facturación
          </p>
          <Segmented
            label="Facturación"
            value={valor.billingInterval}
            onValueChange={(v) => (disabled ? undefined : cambiar({ billingInterval: v as BackofficeBillingInterval }))}
            className="self-start"
            options={[
              { value: "monthly", label: "Mensual", disabled },
              { value: "annual", label: "Anual", disabled },
            ]}
          />
        </div>
        <Field label={editando ? "Inicio del período actual" : "Inicio de facturación"} required>
          <DatePicker
            value={parseDashboardInputDate(valor.billingStartDate)}
            disabled={disabled}
            onChange={(fecha) => {
              if (!fecha) return
              // Al mediodía: pasarla a la hora de Argentina no la corre de día.
              const mediodia = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate(), 12)
              cambiar({ billingStartDate: formatDashboardInputDate(mediodia) })
            }}
          />
        </Field>
      </div>
    </div>
  )
}
