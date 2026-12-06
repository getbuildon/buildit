"use client"

import dynamic from "next/dynamic"
import NextLink from "next/link"
import { useMemo, useState, type MouseEvent } from "react"
import { AlertTriangle, CheckCircle2, ClipboardCheck, Plus, TrendingUp } from "lucide-react"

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
import { FloorItem, FloorList, FloorListSkeleton, UnitTile } from "@/library/organisms/floor-progress/FloorProgress"
import { MetricCard, MetricStrip } from "@/library/organisms/metric/Metric"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"

import type { DashboardCurve, DashboardFloor, DashboardStats, DashboardUnit } from "@/app/project/[projectId]/configuracion/actions"
import { getUnitDisplayCode } from "@/lib/projects/floorLabels"
import { getUnitTypeIcon } from "@/lib/projects/unitTypeIcons"
import { getUnitDashboardLabel } from "@/lib/projects/unitTypes"
import { isUnitProgressComplete } from "@/lib/projects/dashboardProgress"
import { projectHref } from "@/lib/project/routes"
import { useProjectNavigation } from "@/components/project-shell/ProjectNavigationContext"
import { useProjectPermission } from "@/components/project-shell/ProjectAccessProvider"

/**
 * El Resumen de la obra armado con la librería BuildOn: es «Pantallas/Obra/Resumen ·
 * Propuesta» del catálogo con los datos de verdad. Título con «Cargar avance», cuatro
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
      <CardFooter className="mt-auto text-meta text-ink-muted">
        El plan reparte la obra entre su fecha de inicio y la de fin.
      </CardFooter>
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
      <CardHeader
        as="h2"
        title="Necesita atención"
        description={`${cantidad(unidades.length, "unidad", "unidades")} con tareas bloqueadas`}
      />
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

function AvancePorPiso({ projectId, floors }: { projectId: string; floors: DashboardFloor[] }) {
  const ir = useIr()
  const [vista, setVista] = useState("lista")
  const [filtro, setFiltro] = useState("todos")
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
          ) : null}
          {vista === "lista" ? (
            <Button
              variant="ghost"
              size="compact"
              onClick={() => setAbiertos(todosAbiertos ? [] : visibles.map((floor) => floor.id))}
            >
              {todosAbiertos ? "Cerrar todos" : "Abrir todos"}
            </Button>
          ) : null}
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
  const { navigate } = useProjectNavigation()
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

      <PageHeader
        title={project.name}
        description={`${cantidad(stats.totalFloors, "nivel", "niveles")} · ${cantidad(stats.totalUnits, "unidad", "unidades")}`}
        actions={
          puedeCargar ? (
            <Button onClick={() => navigate(`${projectHref(project.id, "trabajo-diario")}?cargar=1`)}>
              <Icon icon={Plus} /> Cargar avance
            </Button>
          ) : null
        }
      />

      <MetricStrip>
        <MetricCard
          label="Avance general"
          icon={TrendingUp}
          value={formatPercent(stats.generalProgress)}
          progress={{ value: stats.generalProgress, tone: "stage" }}
          hint="Promedio de todas las unidades"
        />
        <MetricCard
          label="Unidades terminadas"
          icon={CheckCircle2}
          value={`${stats.completedUnits} de ${stats.totalUnits}`}
          progress={{
            value: stats.totalUnits > 0 ? (stats.completedUnits / stats.totalUnits) * 100 : 0,
            tone: "stage",
          }}
        />
        <MetricCard
          label="Tareas certificadas"
          icon={ClipboardCheck}
          value={String(stats.certifiedTasks)}
          delta={
            stats.certifiedTasksThisWeek > 0
              ? { value: String(stats.certifiedTasksThisWeek), direction: "up", good: true, label: "esta semana" }
              : undefined
          }
          hint={stats.certifiedTasksThisWeek > 0 ? undefined : "Ninguna esta semana"}
        />
        <MetricCard
          label="Tareas bloqueadas"
          icon={AlertTriangle}
          value={stats.blockedTasks == null ? "—" : String(stats.blockedTasks)}
          hint={
            bloqueadas.length > 0 ? (
              <Link href="#atencion" tone="ink">
                Ver cuáles
              </Link>
            ) : (
              "Ninguna unidad trabada"
            )
          }
        />
      </MetricStrip>

      {curve && bloqueadas.length > 0 ? (
        <div className="grid gap-block lg:grid-cols-3">
          <div className="min-w-0 lg:col-span-2">
            <CurvaDeAvance curva={curve} real={stats.generalProgress} />
          </div>
          <NecesitaAtencion projectId={project.id} unidades={bloqueadas} verTrabajo={puedeCargar} angosta />
        </div>
      ) : curve ? (
        <CurvaDeAvance curva={curve} real={stats.generalProgress} />
      ) : bloqueadas.length > 0 ? (
        <NecesitaAtencion projectId={project.id} unidades={bloqueadas} verTrabajo={puedeCargar} />
      ) : null}

      {floors.length > 0 ? <AvancePorPiso projectId={project.id} floors={floors} /> : null}
    </div>
  )
}

/** El Resumen mientras carga: la misma pantalla con lugares vacíos. */
export function ResumenDeObraCargando() {
  return (
    <div role="status" aria-busy className={CONTENIDO}>
      <span className="sr-only">Cargando el resumen de la obra…</span>
      <div className="flex flex-col gap-group sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-compact">
          <Skeleton className="h-8 w-[min(100%,280px)] sm:h-9" />
          <Skeleton className="h-4 w-[min(100%,200px)]" />
        </div>
        <Skeleton className="h-10 w-full sm:w-40" />
      </div>
      <div className="grid gap-group sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-28 w-full rounded-surface" />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-snug">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-8 w-64" />
      </div>
      <FloorListSkeleton />
    </div>
  )
}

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
