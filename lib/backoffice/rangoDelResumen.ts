import { differenceInCalendarDays, startOfMonth, startOfYear, subDays, subMonths, subYears } from "date-fns"

import { formatDashboardInputDate, parseDashboardInputDate } from "@/lib/backoffice/dashboardPeriodClient"

/** El período del Resumen y contra qué se compara (siempre solo, sin elegirlo aparte). */
export const RANGOS = ["mes", "90", "anio", "siempre", "custom"] as const
export type Rango = (typeof RANGOS)[number]

export type PeriodoDelResumen = {
  rango: Rango
  actual: { period: string; from?: string; to?: string }
  anterior: { from: string; to: string } | null
  /** «vs. mes anterior». */
  contra: string
}

export function periodoDelResumen(params: { rango: string | null; from: string | null; to: string | null }, hoy = new Date()): PeriodoDelResumen {
  const rango: Rango = RANGOS.includes(params.rango as Rango) ? (params.rango as Rango) : "mes"
  const entre = (desde: Date, hasta: Date) => ({ from: formatDashboardInputDate(desde), to: formatDashboardInputDate(hasta) })
  const custom = (desde: Date, hasta: Date, anterior: { from: string; to: string }, contra: string): PeriodoDelResumen => ({
    rango,
    actual: { period: "custom", ...entre(desde, hasta) },
    anterior,
    contra,
  })
  const mediodia = new Date(hoy)
  mediodia.setHours(12, 0, 0, 0)

  if (rango === "90") {
    const desde = subDays(mediodia, 89)
    return custom(desde, mediodia, entre(subDays(desde, 90), subDays(desde, 1)), "vs. 90 días antes")
  }
  if (rango === "anio") {
    return custom(alMediodia(startOfYear(mediodia)), mediodia, entre(alMediodia(startOfYear(subYears(mediodia, 1))), subYears(mediodia, 1)), "vs. año pasado")
  }
  if (rango === "custom") {
    const desde = params.from ? parseDashboardInputDate(params.from) : undefined
    const hasta = params.to ? parseDashboardInputDate(params.to) : undefined
    if (desde && hasta && desde <= hasta) {
      const largo = differenceInCalendarDays(hasta, desde) + 1
      const d = alMediodia(desde)
      return custom(d, alMediodia(hasta), entre(subDays(d, largo), subDays(d, 1)), "vs. período anterior")
    }
  }
  if (rango === "siempre") return { rango, actual: { period: "always" }, anterior: null, contra: "" }

  const inicio = alMediodia(startOfMonth(mediodia))
  return {
    ...custom(inicio, mediodia, entre(alMediodia(startOfMonth(subMonths(mediodia, 1))), subMonths(mediodia, 1)), "vs. mes anterior"),
    rango: "mes",
  }
}

/** Mediodía: pasar a la fecha de Argentina no la corre de día. */
function alMediodia(fecha: Date): Date {
  const copia = new Date(fecha)
  copia.setHours(12, 0, 0, 0)
  return copia
}
