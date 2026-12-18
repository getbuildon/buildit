"use client"

import { ProgressCurve } from "@/library/organisms/chart/Charts"
import type { DashboardCurve } from "@/app/project/[projectId]/configuracion/actions"

/**
 * El gráfico de la curva de avance. Va en su propio archivo para que la librería de
 * gráficos se descargue aparte: el resto del Resumen se ve sin esperarla.
 */

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

export function GraficoDeCurva({ curva }: { curva: DashboardCurve }) {
  const anios = new Set(curva.puntos.map((p) => p.mes.slice(0, 4)))
  const datos = curva.puntos.map((p) => {
    const [anio, mes] = p.mes.split("-")
    const nombre = MESES[Number(mes) - 1] ?? p.mes
    return {
      label: anios.size > 1 ? `${nombre} ${anio?.slice(2)}` : nombre,
      planned: p.planificado,
      actual: p.real ?? undefined,
    }
  })
  // Sin animación: al abrir la obra en celular, animar la curva era el trabajo más pesado de la carga.
  return <ProgressCurve data={datos} label="Avance planificado y real por mes" height={220} animated={false} />
}
