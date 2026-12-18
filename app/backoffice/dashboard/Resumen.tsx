"use client"

import { EnlaceDelBackoffice } from "@/components/backoffice-shell/LinkAFicha"
import dynamic from "next/dynamic"
import { usePathname } from "next/navigation"
import { useState } from "react"
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, CircleCheck, CircleDollarSign, Clock, HandCoins, Mail, Receipt, Wallet, type LucideIcon } from "lucide-react"

import { leerExtrasDelResumen, leerMetricasDelResumen } from "@/lib/api/backoffice"
import type { ParaAtender } from "@/lib/backoffice/resumenCrudo"
import { useBackofficeSearchParams } from "@/components/backoffice-shell/BackofficeNavigationContext"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { Card, CardBody, CardHeader } from "@/library/molecules/card/Card"
import { DateRangePicker } from "@/library/molecules/date-picker/DateRangePicker"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Notice } from "@/library/molecules/notice/Notice"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { MetricCard, MetricStrip } from "@/library/organisms/metric/Metric"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"
import { EsqueletoDeMetrica, EsqueletoDelResumenDeAbajo } from "@/app/backoffice/skeletons/EsqueletoDeSeccion"
import { BACKOFFICE_QUERY_GC_MS, BACKOFFICE_QUERY_STALE_MS, backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { formatDashboardUsd } from "@/lib/backoffice/clientesBilling"
import { buildDashboardComparison, formatMetricDelta, formatMetricValue, getDeltaTone, type MetricDelta } from "@/lib/backoffice/dashboardComparison"
import { formatDashboardInputDate, parseDashboardInputDate } from "@/lib/backoffice/dashboardPeriodClient"
import { getBackofficeStatusFilterLabel } from "@/lib/backoffice/proyectosFilters"
import type { BackofficeProjectStatusKind } from "@/lib/backoffice/proyectosQuery"
import { periodoDelResumen } from "@/lib/backoffice/rangoDelResumen"

/** Resumen del backoffice: cómo viene el negocio y qué necesita atención (Propuesta del catálogo). */

// La librería de gráficos baja aparte: los números del Resumen no la esperan. Mientras llega,
// un esqueleto del mismo alto para que no salte nada.
const BarChart = dynamic(() => import("@/library/organisms/chart/Charts").then((m) => m.BarChart), {
  ssr: false,
  loading: () => <Skeleton className="h-60 w-full rounded-control" />,
})
const DonutChart = dynamic(() => import("@/library/organisms/chart/Charts").then((m) => m.DonutChart), {
  ssr: false,
  loading: () => <Skeleton className="h-52 w-full rounded-control" />,
})

const ESTADOS: { id: BackofficeProjectStatusKind; tono: "verde" | "neutral" | "amarillo" | "rojo" }[] = [
  { id: "active", tono: "verde" },
  { id: "inactive", tono: "neutral" },
  { id: "expired", tono: "amarillo" },
  { id: "disabled", tono: "rojo" },
]

const ATENDER: Record<ParaAtender["tipo"], { icono: LucideIcon; color: string; accion: string }> = {
  deuda: { icono: Wallet, color: "text-fn-danger", accion: "Ver cobranza" },
  "sin-plan": { icono: AlertTriangle, color: "text-fn-caution", accion: "Ver obra" },
  borrador: { icono: Clock, color: "text-fn-caution", accion: "Ver obra" },
  "sin-confirmar": { icono: Mail, color: "text-fn-caution", accion: "Ver usuario" },
}

export function Resumen() {
  const pathname = usePathname()
  const params = useBackofficeSearchParams()
  const periodo = periodoDelResumen({ rango: params.get("rango"), from: params.get("from"), to: params.get("to") })
  const [planesPor, setPlanesPor] = useState("tipo")
  const queryClient = useQueryClient()

  const metricas = useQuery({
    queryKey: backofficeQueryKeys.dashboard({ ...periodo.actual, compareFrom: periodo.anterior?.from, compareTo: periodo.anterior?.to }),
    queryFn: async () => {
      // Con el servidor de datos, cambiar de período no pide nada: se calcula sobre lo ya leído.
      const [actual, anterior] = await leerMetricasDelResumen(queryClient, periodo.actual, periodo.anterior)
      return { actual, comparacion: anterior ? buildDashboardComparison(actual, anterior) : null }
    },
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
    placeholderData: keepPreviousData,
  })
  const extras = useQuery({
    queryKey: [...backofficeQueryKeys.all, "resumen"],
    queryFn: () => leerExtrasDelResumen(queryClient),
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
  })

  const ir = (rango: string, from?: string, to?: string) => {
    const q = new URLSearchParams({ rango, ...(from && to ? { from, to } : {}) })
    // Solo cambia la dirección (sin pedir la página al servidor); useSearchParams se entera.
    window.history.replaceState(null, "", `${pathname}?${q.toString()}`)
  }

  const d = metricas.data
  const contra = d && periodo.anterior ? periodo.contra : undefined
  const delta = (clave: string) => {
    const m = d?.comparacion?.snapshot.find((x) => x.key === clave)
    if (!m || m.delta === 0) return undefined
    return {
      value: formatMetricDelta(m),
      direction: m.delta > 0 ? ("up" as const) : ("down" as const),
      good: getDeltaTone(m) === "positive",
      label: contra,
    }
  }
  const s = d?.actual.snapshot

  return (
    <div className="flex flex-col gap-block" aria-busy={metricas.isFetching || undefined}>
      <PageHeader
        title="Resumen"
        description="Cómo viene el negocio y qué necesita atención."
        actions={
          <>
            <Segmented
              size="compact"
              label="Período"
              value={periodo.rango}
              onValueChange={(valor) => ir(valor)}
              className="max-w-full overflow-x-auto"
              options={[
                { value: "mes", label: "Este mes" },
                { value: "90", label: "90 días" },
                { value: "anio", label: "Este año" },
                { value: "siempre", label: "Siempre" },
              ]}
            />
            <DateRangePicker
              size="compact"
              aria-label="Elegir otro período"
              placeholder="Otro período"
              value={
                periodo.rango === "custom" && periodo.actual.from && periodo.actual.to
                  ? { from: parseDashboardInputDate(periodo.actual.from), to: parseDashboardInputDate(periodo.actual.to) }
                  : undefined
              }
              onChange={(r) => {
                if (!r?.from || !r.to) return ir("mes")
                const mediodia = (f: Date) => formatDashboardInputDate(new Date(f.getFullYear(), f.getMonth(), f.getDate(), 12))
                ir("custom", mediodia(r.from), mediodia(r.to))
              }}
            />
          </>
        }
      />

      {metricas.isError ? (
        <Notice
          tone="danger"
          action={
            <Button variant="outline" size="compact" onClick={() => void metricas.refetch()}>
              Reintentar
            </Button>
          }
        >
          No pudimos cargar las métricas.
        </Notice>
      ) : null}

      <MetricStrip>
        {s ? (
          <>
            <MetricCard label="Facturado" icon={CircleDollarSign} value={formatDashboardUsd(s.chargesUsd)} delta={delta("chargesUsd")} />
            <MetricCard label="Cobrado" icon={HandCoins} value={formatDashboardUsd(s.collectedUsd)} delta={delta("collectedUsd")} />
            <MetricCard
              label="Por cobrar"
              icon={Receipt}
              value={formatDashboardUsd(s.receivableUsd)}
              delta={delta("receivableUsd")}
              hint="Facturado menos cobrado en el período"
            />
            <MetricCard
              label="Deuda vencida"
              icon={Wallet}
              value={formatDashboardUsd(s.debtUsd)}
              delta={delta("debtUsd")}
              hint={`${s.projectsWithDebt} ${s.projectsWithDebt === 1 ? "obra" : "obras"} de ${s.companiesWithDebt} ${s.companiesWithDebt === 1 ? "empresa" : "empresas"}`}
            />
          </>
        ) : (
          [false, false, true, true].map((ayuda, i) => <EsqueletoDeMetrica key={i} ayuda={ayuda} />)
        )}
      </MetricStrip>

      <div className="grid gap-block lg:grid-cols-[minmax(0,1fr)_24rem]">
        <Card>
          <CardHeader as="h2" title="Facturación por mes" description="Lo que se facturó cada mes en los últimos 6 meses." />
          <CardBody>
            {extras.data ? (
              <BarChart label="Facturación por mes" categoryLabel="Mes" data={extras.data.meses} format={formatDashboardUsd} animated={false} />
            ) : extras.isError ? (
              <ErrorDeBloque reintentar={() => void extras.refetch()} />
            ) : (
              <Skeleton className="h-60" />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader
            as="h2"
            title="Necesita atención"
            description={
              extras.data
                ? extras.data.totalParaAtender === 1
                  ? "1 cosa para resolver"
                  : `${extras.data.totalParaAtender} cosas para resolver`
                : undefined
            }
          />
          <CardBody className="pt-0">
            {extras.data ? (
              extras.data.atender.length > 0 ? (
                <ul className="flex max-h-72 flex-col divide-y divide-line overflow-y-auto">
                  {extras.data.atender.map((item) => {
                    const tipo = ATENDER[item.tipo]
                    return (
                      <li key={item.id} className="flex items-start gap-snug py-snug first:pt-0">
                        <Icon icon={tipo.icono} className={tipo.color} />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="text-label break-words">{item.titulo}</span>
                          <span className="text-meta text-ink-muted">{item.detalle}</span>
                        </span>
                        <Button asChild variant="ghost" size="compact">
                          <EnlaceDelBackoffice href={item.href}>{tipo.accion}</EnlaceDelBackoffice>
                        </Button>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <EmptyState icon={CircleCheck} size="compact" title="Está todo al día" />
              )
            ) : extras.isError ? (
              <ErrorDeBloque reintentar={() => void extras.refetch()} />
            ) : (
              <Skeleton className="h-60" />
            )}
          </CardBody>
        </Card>
      </div>

      {d ? (
        <>
          <div className="grid gap-block lg:grid-cols-2">
            <Card>
              <CardHeader as="h2" title="Suscripciones" description="Al cierre del período" />
              <CardBody>
                {ESTADOS.some((e) => d.actual.subscriptionStatus[e.id] > 0) ? (
                  <DonutChart
                    animated={false}
                    label="Suscripciones por estado"
                    data={ESTADOS.map((e) => ({ label: getBackofficeStatusFilterLabel(e.id), value: d.actual.subscriptionStatus[e.id], tone: e.tono }))}
                  />
                ) : (
                  <p className="text-body text-ink-muted">No hay suscripciones en este período.</p>
                )}
              </CardBody>
            </Card>
            <Card>
              <CardHeader
                as="h2"
                title="Planes"
                description="Suscripciones por plan"
                action={
                  <Segmented
                    size="compact"
                    label="Agrupar planes"
                    value={planesPor}
                    onValueChange={setPlanesPor}
                    options={[
                      { value: "tipo", label: "Por tipo" },
                      { value: "superficie", label: "Por superficie" },
                    ]}
                  />
                }
              />
              <CardBody>
                <BarChart
                  animated={false}
                  label="Suscripciones por plan"
                  categoryLabel="Plan"
                  data={
                    planesPor === "tipo"
                      ? d.actual.planGroupBreakdown.map((g) => ({ label: g.label, value: g.count }))
                      : d.actual.planTierBreakdown.map((t) => ({ label: t.tierLabel, value: t.count }))
                  }
                />
              </CardBody>
            </Card>
          </div>
          <div className="grid gap-block lg:grid-cols-2">
            <Numeros
              titulo="Actividad"
              descripcion={contra ? `Altas y bajas del período, ${contra}` : "Altas y bajas del período"}
              filas={ACTIVIDAD.map(([clave, nombre]) => ({ clave, nombre, valor: d.actual.activity[clave] }))}
              comparacion={d.comparacion?.activity ?? null}
            />
            <Numeros
              titulo="Totales"
              descripcion="Al cierre del período"
              filas={TOTALES.map(([clave, nombre]) => ({ clave, nombre, valor: d.actual.snapshot[clave] }))}
              comparacion={d.comparacion?.snapshot ?? null}
            />
          </div>
        </>
      ) : metricas.isError ? null : (
        <EsqueletoDelResumenDeAbajo />
      )}
    </div>
  )
}

const ACTIVIDAD = [
  ["newUsers", "Usuarios nuevos"],
  ["newConfirmedUsers", "Usuarios que confirmaron"],
  ["newCompanies", "Empresas nuevas"],
  ["newProjects", "Obras nuevas"],
  ["newSubscriptions", "Suscripciones nuevas"],
  ["cancelledSubscriptions", "Suscripciones canceladas"],
] as const

const TOTALES = [
  ["activeSubscriptions", "Suscripciones activas"],
  ["payingCompanies", "Empresas que pagan"],
  ["totalCompanies", "Empresas"],
  ["totalProjects", "Obras"],
  ["totalUsers", "Usuarios"],
  ["confirmedUsers", "Usuarios confirmados"],
] as const

function Numeros({
  titulo,
  descripcion,
  filas,
  comparacion,
}: {
  titulo: string
  descripcion: string
  filas: { clave: string; nombre: string; valor: number }[]
  comparacion: MetricDelta[] | null
}) {
  return (
    <Card>
      <CardHeader as="h2" title={titulo} description={descripcion} />
      <CardBody>
        <dl className="flex flex-col divide-y divide-line">
          {filas.map(({ clave, nombre, valor }) => {
            const m = comparacion?.find((x) => x.key === clave)
            return (
              <div key={clave} className="flex items-baseline justify-between gap-snug py-compact">
                <dt className="text-body text-ink-muted">{nombre}</dt>
                <dd className="text-label tabular-nums">
                  {valor}
                  {m ? <span className="pl-compact text-meta font-regular text-ink-muted">antes {formatMetricValue(m.compare, "count")}</span> : null}
                </dd>
              </div>
            )
          })}
        </dl>
      </CardBody>
    </Card>
  )
}

function ErrorDeBloque({ reintentar }: { reintentar: () => void }) {
  return (
    <div className="flex flex-col items-start gap-compact">
      <p className="text-body text-ink-muted">No pudimos cargar esta parte.</p>
      <Button variant="outline" size="compact" onClick={reintentar}>
        Reintentar
      </Button>
    </div>
  )
}
