"use client"

import { useState, type FormEvent } from "react"

import { recordBackofficeManualCharge, recordBackofficeManualPayment } from "@/app/backoffice/proyectos/actions"
import { Button } from "@/library/atoms/button/Button"
import { Input } from "@/library/atoms/input/Input"
import { DatePicker } from "@/library/molecules/date-picker/DatePicker"
import { Field } from "@/library/molecules/field/Field"
import { FormattedInput } from "@/library/molecules/formatted-input/FormattedInput"
import { Notice } from "@/library/molecules/notice/Notice"
import { Select, SelectItem } from "@/library/molecules/select/Select"
import { useInvalidateBackoffice } from "@/lib/backoffice/invalidateBackofficeQueries"
import { errorDeFecha, errorDeNumero, escribirNumero, leerNumero } from "@/lib/backoffice/validaciones"
import {
  computeBillingEntryNetUsd,
  formatBillingUsd,
  MANUAL_PAYMENT_METHODS,
  parseOptionalUsdAmount,
  type ManualPaymentMethod,
} from "@/lib/backoffice/subscriptionBilling"

export type TipoDeMovimiento = "pago" | "cargo"

type Props = {
  tipo: TipoDeMovimiento
  obra: { id: string; amountUsd: number | null }
  onListo: () => void
  onCancelar: () => void
}

/** Anotar un pago o un cargo a mano en una obra (mismas reglas que antes). */
export function FormularioDeMovimiento({ tipo, obra, onListo, onCancelar }: Props) {
  const invalidar = useInvalidateBackoffice()
  const esPago = tipo === "pago"
  // Un cargo arranca con lo que paga la obra por mes.
  const [monto, setMonto] = useState(!esPago && obra.amountUsd ? escribirNumero(obra.amountUsd) : "")
  const [descuento, setDescuento] = useState("")
  const [interes, setInteres] = useState("")
  const [fecha, setFecha] = useState<Date | undefined>(() => new Date())
  const [metodo, setMetodo] = useState<ManualPaymentMethod>("transferencia")
  const [nota, setNota] = useState("")
  const [error, setError] = useState("")
  const [errorDeMonto, setErrorDeMonto] = useState<string>()
  const [fechaConError, setErrorDeFecha] = useState<string>()
  const [guardando, setGuardando] = useState(false)

  const numero = leerNumero(monto) ?? Number.NaN
  const d = parseOptionalUsdAmount(descuento, "descuento")
  const i = parseOptionalUsdAmount(interes, "interés")
  const neto =
    Number.isFinite(numero) && numero > 0 && d.ok && i.ok
      ? computeBillingEntryNetUsd({ amountUsd: numero, discountUsd: d.value, interestUsd: i.value, kind: esPago ? "payment" : "charge" })
      : null

  const guardar = async (event: FormEvent) => {
    event.preventDefault()
    if (guardando) return
    setError("")
    const montoMal = !Number.isFinite(numero) || numero <= 0
    setErrorDeMonto(montoMal ? (errorDeNumero(monto, { mayorACero: true, obligatorio: true }) ?? "Ingresá un monto válido mayor a cero.") : undefined)
    const fechaMal = errorDeFecha(fecha, { sinFuturo: esPago })
    setErrorDeFecha(fechaMal)
    if (montoMal || fechaMal) return
    if (!d.ok) return setError(d.error)
    if (!i.ok) return setError(i.error)
    if (neto === 0) return setError("El neto (monto − descuento + interés) no puede ser cero.")
    if (!fecha) return

    setGuardando(true)
    const extras = { discountUsd: d.value, interestUsd: i.value, note: nota.trim() || undefined }
    const resultado = await (
      esPago
        ? recordBackofficeManualPayment(obra.id, { amountUsd: numero, paidAt: fecha.toISOString(), paymentMethod: metodo, ...extras })
        : recordBackofficeManualCharge(obra.id, { amountUsd: numero, effectiveAt: fecha.toISOString(), ...extras })
    ).catch(() => ({ ok: false as const, error: "No pudimos guardar el movimiento. Fijate en la lista si quedó anotado antes de repetirlo." }))
    setGuardando(false)
    if (!resultado.ok) return setError(resultado.error)
    void invalidar()
    onListo()
  }

  return (
    <form onSubmit={guardar} noValidate className="flex flex-col gap-group rounded-control border border-line bg-canvas-sunken p-group">
      <h3 className="text-section">{esPago ? "Nuevo pago" : "Nuevo cargo"}</h3>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className="grid gap-group sm:grid-cols-2">
        <Field label="Monto (USD)" required error={errorDeMonto}>
          <FormattedInput format="number" value={monto} placeholder="200" onValueChange={setMonto} />
        </Field>
        <Field label={esPago ? "Fecha de pago" : "Fecha del cargo"} required error={fechaConError}>
          <DatePicker
            value={fecha}
            max={esPago ? new Date() : undefined}
            onChange={(f) => {
              setFecha(f)
              setErrorDeFecha(undefined)
            }}
          />
        </Field>
        <Field label="Descuento (USD)" optional>
          <FormattedInput format="number" value={descuento} placeholder="0" onValueChange={setDescuento} />
        </Field>
        <Field label="Interés (USD)" optional>
          <FormattedInput format="number" value={interes} placeholder="0" onValueChange={setInteres} />
        </Field>
        {esPago ? (
          <Field label="Método" required>
            <Select value={metodo} onValueChange={(valor) => setMetodo(valor as ManualPaymentMethod)}>
              {MANUAL_PAYMENT_METHODS.map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  {m.label}
                </SelectItem>
              ))}
            </Select>
          </Field>
        ) : null}
        <Field label="Nota" optional className={esPago ? undefined : "sm:col-span-2"}>
          <Input
            value={nota}
            placeholder={esPago ? "Ref. transferencia, factura, etc." : "Renovación, fee extra, ajuste, etc."}
            onChange={(e) => setNota(e.target.value)}
          />
        </Field>
      </div>
      {neto != null ? (
        <p className="text-meta text-ink-muted">
          Neto (monto − descuento + interés): <strong className="text-ink tabular-nums">{formatBillingUsd(neto, { signed: true })}</strong>
        </p>
      ) : null}
      <div className="flex justify-end gap-compact">
        <Button variant="outline" disabled={guardando} onClick={onCancelar}>
          Cancelar
        </Button>
        <Button type="submit" loading={guardando} loadingLabel="Guardando">
          {esPago ? "Guardar pago" : "Guardar cargo"}
        </Button>
      </div>
    </form>
  )
}
