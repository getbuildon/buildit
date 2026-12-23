"use client"

import dynamic from "next/dynamic"
import NextLink from "next/link"
import { useMemo, useState, type MouseEvent } from "react"
import { AlertTriangle, CheckCircle2, ClipboardCheck, TrendingUp } from "lucide-react"

import { cn } from "@/library/lib/cn"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Link } from "@/library/atoms/link/Link"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { formatNumber, formatPercent } from "@/library/foundations/format/format"
import { Card, CardBody, CardFooter, CardHeader } from "@/library/molecules/card/Card"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { FloorPlan, FloorPlanCell, type FloorUnitStatus } from "@/library/organisms/floor-plan/FloorPlan"
import { FloorItem, FloorList, UnitTile } from "@/library/organisms/floor-progress/FloorProgress"
import { MetricCard, MetricStrip } from "@/library/organisms/metric/Metric"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"

import type { DashboardCurve, DashboardFloor, DashboardStats, DashboardUnit } from "@/app/project/[projectId]/configuracion/actions"
import { getUnitDisplayCode } from "@/lib/projects/floorLabels"
import { getUnitTypeIcon } from "@/lib/projects/unitTypeIcons"
import { getUnitDashboardLabel } from "@/lib/projects/unitTypes"
import { isUnitProgressComplete } from "@/lib/projects/dashboardProgress"
import { projectHref } from "@/lib/project/routes"
import { irASeccion } from "@/lib/dom/irASeccion"
import { useProjectNavigation } from "@/components/project-shell/ProjectNavigationContext"
import { useProjectPermission } from "@/components/project-shell/ProjectAccessProvider"

/**
 * El Resumen de la obra armado con la librería BuildOn: es «Pantallas/Obra/Resumen ·
 * Propuesta» del catálogo con los datos de verdad. Título, cuatro
 * indicadores, las unidades que necesitan atención y el avance por piso en lista o como
 * edificio. La curva de avance sale de las fechas de inicio y fin de la obra (no hay
 * cronograma por rubro); sin fechas no se muestra. Usa solo los datos que ya trae el resumen.
 */

type ResumenDeObraProps = {
  project: { id: string; name: string }
  dashboard: { floors: DashboardFloor[]; stats: DashboardStats; curve?: DashboardCurve | null }
  /** Aviso arriba del contenido: sin conexión, no se pudo actualizar. */
  aviso?: string | null
}

const CONTENIDO = "flex flex-col gap-group py-compact sm:gap-block sm:py-block"

const cantidad = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

function estadoDeUnidad(unit: DashboardUnit): FloorUnitStatus {
  if (isUnitProgressComplete(unit.progress)) return "terminada"
  if (unit.hasBlockedTasks) return "bloqueada"
  if (unit.progress <= 0) return "sin-empezar"
  return "en-curso"
}

type UnidadConPiso = DashboardUnit & { piso: string; codigo: string; tipo: string }

/** Navegar dentro de la obra sin recargar, respetando abrir en otra pestaña. */
function useIr() {
  const { navigate } = useProjectNavigation()
  return (href: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    navigate(href)
  }
}

/**
 * Partes del Resumen apagadas por ahora. Para volver a mostrarlas, poner en true.
 * (La curva necesita además que la obra tenga fechas de inicio y fin.)
 */
const MOSTRAR_CURVA_DE_AVANCE = false
const MOSTRAR_NECESITA_ATENCION = false

/* ------------------------------------------------------------------ Curva de avance */

// La librería de gráficos baja aparte: el resto del Resumen no la espera.
const GraficoDeCurva = dynamic(() => import("@/components/obra/resumen/GraficoDeCurva").then((m) => m.GraficoDeCurva), {
  ssr: false,
  loading: () => <Skeleton className="h-55 w-full rounded-control" />,
})

function CurvaDeAvance({ curva, real }: { curva: DashboardCurve; real: number }) {
  const diferencia = Math.round((real - curva.planificadoHoy) * 10) / 10
  const comoVa =
    Math.abs(diferencia) < 1
      ? "Hoy va al día con el plan."
      : `Hoy va ${formatNumber(Math.abs(diferencia), 1)} ${Math.abs(diferencia) === 1 ? "punto" : "puntos"} ${diferencia < 0 ? "abajo" : "arriba"} del plan.`
  return (
    <Card className="h-full">
      <CardHeader as="h2" title="Curva de avance" description={`Lo planificado contra lo real, mes a mes. ${comoVa}`} />
      <CardBody>
        <GraficoDeCurva curva={curva} />
      </CardBody>
      <CardFooter className="mt-auto text-meta text-ink-muted">El plan reparte la obra entre su fecha de inicio y la de fin.</CardFooter>
    </Card>
  )
}

/* ------------------------------------------------------------------ Necesita atención */

function NecesitaAtencion({
  projectId,
  unidades,
  verTrabajo,
  angosta = false,
}: {
  projectId: string
  unidades: UnidadConPiso[]
  verTrabajo: boolean
  /** Al lado de la curva: una sola columna. */
  angosta?: boolean
}) {
  const ir = useIr()
  const trabajo = projectHref(projectId, "trabajo-diario")
  return (
    <Card id="atencion" className="h-full scroll-mt-block">
      <CardHeader as="h2" title="Necesita atención" description={`${cantidad(unidades.length, "local", "locales")} con tareas bloqueadas`} />
      <CardBody className={cn("pt-0", angosta && "max-h-72 overflow-y-auto")}>
        <ul className={cn("grid gap-x-block gap-y-snug sm:grid-cols-2", angosta ? "lg:grid-cols-1" : "lg:grid-cols-3")}>
          {unidades.map((unit) => {
            const href = projectHref(projectId, `unidades/${unit.id}`)
            return (
              <li key={unit.id} className="flex items-start gap-snug">
                <span className="mt-related text-fn-danger">
                  <Icon icon={AlertTriangle} size="xs" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <Link asChild tone="ink" className="text-label no-underline hover:underline">
                    <NextLink href={href} onClick={ir(href)}>
                      {unit.piso} · {unit.codigo}
                    </NextLink>
                  </Link>
                  <p className="truncate text-meta text-ink-muted">{unit.tipo}</p>
                </div>
              </li>
            )
          })}
        </ul>
      </CardBody>
      {verTrabajo ? (
        <CardFooter className="mt-auto">
          <Link asChild tone="ink" className="text-label">
            <NextLink href={trabajo} onClick={ir(trabajo)}>
              Ver en Trabajo diario
            </NextLink>
          </Link>
        </CardFooter>
      ) : null}
    </Card>
  )
}

/* ------------------------------------------------------------------ Avance por piso */

function AvancePorPiso({
  projectId,
  floors,
  filtro,
  onFiltroChange: setFiltro,
}: {
  projectId: string
  floors: DashboardFloor[]
  filtro: string
  onFiltroChange: (filtro: string) => void
}) {
  const ir = useIr()
  const [vista, setVista] = useState("lista")
  const [abiertos, setAbiertos] = useState<string[]>([])

  const conProblemas = floors.filter((floor) => floor.units.some((unit) => unit.hasBlockedTasks))
  const visibles = filtro === "problemas" ? conProblemas : floors
  const todosAbiertos = visibles.length > 0 && visibles.every((floor) => abiertos.includes(floor.id))
  const hrefDe = (unitId: string) => projectHref(projectId, `unidades/${unitId}`)

  return (
    <section aria-labelledby="pisos" className="flex flex-col gap-group">
      <div className="flex flex-wrap items-center justify-between gap-snug">
        <h2 id="pisos" className="text-heading">
          Avance por piso
        </h2>
        <div className="flex flex-wrap items-center gap-compact">
          <Segmented
            size="compact"
            label="Cómo ver los pisos"
            value={vista}
            onValueChange={setVista}
            options={[
              { value: "lista", label: "Lista" },
              { value: "edificio", label: "Edificio" },
            ]}
          />
          {conProblemas.length > 0 ? (
            <span id="pisos-filtro" className="scroll-mt-block">
              <Segmented
                size="compact"
                label="Qué pisos mostrar"
                value={filtro}
                onValueChange={setFiltro}
                options={[
                  { value: "todos", label: "Todos", count: floors.length },
                  { value: "problemas", label: "Con problemas", count: conProblemas.length },
                ]}
              />
            </span>
          ) : null}
          {/* Siempre está, así la barra no salta al cambiar de vista; en Edificio no aplica y queda deshabilitado. */}
          <Button
            variant="ghost"
            size="compact"
            disabled={vista !== "lista"}
            onClick={() => setAbiertos(todosAbiertos ? [] : visibles.map((floor) => floor.id))}
          >
            {todosAbiertos ? "Cerrar todos" : "Abrir todos"}
          </Button>
        </div>
      </div>

      {vista === "edificio" ? (
        <FloorPlan
          label="La obra piso por piso"
          floors={[...visibles].reverse().map((floor) => ({
            id: floor.id,
            label: floor.name,
            units: floor.units.map((unit, index) => ({
              id: unit.id,
              name: getUnitDisplayCode(unit, index + 1),
              progress: unit.progress,
              status: estadoDeUnidad(unit),
            })),
          }))}
          renderLink={(unit) => (
            <NextLink href={hrefDe(unit.id)} onClick={ir(hrefDe(unit.id))}>
              <FloorPlanCell unit={unit} />
            </NextLink>
          )}
        />
      ) : (
        <FloorList type="multiple" value={abiertos} onValueChange={setAbiertos}>
          {visibles.map((floor) => (
            <FloorItem
              key={floor.id}
              value={floor.id}
              name={floor.name}
              progress={floor.progress}
              layout="grid"
              unitCount={floor.units.length}
              blockedCount={floor.units.filter((unit) => unit.hasBlockedTasks).length}
            >
              {floor.units.map((unit, index) => (
                <UnitTile
                  key={unit.id}
                  width="fluid"
                  code={getUnitDisplayCode(unit, index + 1)}
                  type={getUnitDashboardLabel({ unit_type: unit.unit_type, name: unit.name, room_count: unit.room_count })}
                  icon={getUnitTypeIcon(unit.unit_type)}
                  progress={unit.progress}
                  progressTone={isUnitProgressComplete(unit.progress) ? "ok" : "stage-neutral"}
                  blocked={unit.hasBlockedTasks}
                  link={<NextLink href={hrefDe(unit.id)} onClick={ir(hrefDe(unit.id))} />}
                />
              ))}
            </FloorItem>
          ))}
        </FloorList>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ Pantalla */

export function ResumenDeObra({ project, dashboard, aviso }: ResumenDeObraProps) {
  const { floors, stats, curve } = dashboard
  // «Ver cuáles» cambia el filtro de «Avance por piso» a «Con problemas».
  const [filtroDePisos, setFiltroDePisos] = useState("todos")
  const puedeCargar = useProjectPermission("loadProgress")

  const bloqueadas = useMemo<UnidadConPiso[]>(
    () =>
      floors.flatMap((floor) =>
        floor.units.flatMap((unit, index) =>
          unit.hasBlockedTasks
            ? [
                {
                  ...unit,
                  piso: floor.name,
                  codigo: getUnitDisplayCode(unit, index + 1),
                  tipo: getUnitDashboardLabel({ unit_type: unit.unit_type, name: unit.name, room_count: unit.room_count }),
                },
              ]
            : [],
        ),
      ),
    [floors],
  )

  return (
    <div className={CONTENIDO}>
      {aviso ? (
        <p role="status" className="rounded-control bg-canvas-sunken px-group py-snug text-meta text-ink-muted">
          {aviso}
        </p>
      ) : null}

      <PageHeader title={project.name} />

      <MetricStrip>
        <MetricCard
          variant="block"
          tone="info"
          label="Avance general"
          icon={TrendingUp}
          value={formatPercent(stats.generalProgress)}
          progress={{ value: stats.generalProgress }}
        />
        <MetricCard
          variant="block"
          tone="ok"
          label="Locales terminados"
          icon={CheckCircle2}
          value={`${stats.completedUnits} de ${stats.totalUnits}`}
          progress={{
            value: stats.totalUnits > 0 ? (stats.completedUnits / stats.totalUnits) * 100 : 0,
          }}
        />
        <MetricCard
          variant="block"
          tone="caution"
          label="Tareas certificadas"
          icon={ClipboardCheck}
          value={String(stats.certifiedTasks)}
          delta={
            stats.certifiedTasksThisWeek > 0 ? { value: String(stats.certifiedTasksThisWeek), direction: "up", good: true, label: "esta semana" } : undefined
          }
          hint={stats.certifiedTasksThisWeek > 0 ? undefined : "Ninguna esta semana"}
        />
        <MetricCard
          variant="block"
          // El rojo, solo cuando hay algo que mirar.
          tone={stats.blockedTasks ? "danger" : "neutral"}
          label="Tareas bloqueadas"
          icon={AlertTriangle}
          value={stats.blockedTasks == null ? "—" : String(stats.blockedTasks)}
          hint={
            bloqueadas.length > 0 ? (
              <Link
                href="#pisos-filtro"
                tone="ink"
                onClick={(event) => {
                  event.preventDefault()
                  setFiltroDePisos("problemas")
                  irASeccion("pisos-filtro", { resaltar: '[data-state="on"]' })
                }}
              >
                Ver cuáles
              </Link>
            ) : (
              "Ningún local trabado"
            )
          }
        />
      </MetricStrip>

      {(() => {
        const conCurva = MOSTRAR_CURVA_DE_AVANCE && curve
        const conAtencion = MOSTRAR_NECESITA_ATENCION && bloqueadas.length > 0
        if (conCurva && conAtencion) {
          return (
            <div className="grid gap-block lg:grid-cols-3">
              <div className="min-w-0 lg:col-span-2">
                <CurvaDeAvance curva={curve} real={stats.generalProgress} />
              </div>
              <NecesitaAtencion projectId={project.id} unidades={bloqueadas} verTrabajo={puedeCargar} angosta />
            </div>
          )
        }
        if (conCurva) return <CurvaDeAvance curva={curve} real={stats.generalProgress} />
        if (conAtencion) return <NecesitaAtencion projectId={project.id} unidades={bloqueadas} verTrabajo={puedeCargar} />
        return null
      })()}

      {floors.length > 0 ? <AvancePorPiso projectId={project.id} floors={floors} filtro={filtroDePisos} onFiltroChange={setFiltroDePisos} /> : null}
    </div>
  )
}

/** La pantalla mientras carga: vive aparte, liviana, para que el marco la muestre sin bajar esta. */
export { ResumenDeObraCargando } from "@/components/obra/EsqueletosDeLaObra"

/** No se pudo cargar y no hay nada para mostrar. */
export function ResumenDeObraError({ reintentar }: { reintentar: () => void }) {
  return (
    <EmptyState
      icon={AlertTriangle}
      title="No pudimos cargar el resumen"
      description="Puede ser un problema de conexión. Probá de nuevo en un momento."
      action={
        <Button variant="outline" onClick={reintentar}>
          Reintentar
        </Button>
      }
      className="min-h-[40vh] justify-center"
    />
  )
}
