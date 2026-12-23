"use client"

import { useQueryClient } from "@tanstack/react-query"
import { endOfDay, endOfMonth, startOfDay, startOfMonth } from "date-fns"
import { AlertTriangle, ClipboardList, CloudOff, Eye, ListChecks, ListFilter, MapPin, Plus, Search, X } from "lucide-react"
import type { DateRange } from "react-day-picker"
import { useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"

import { Badge, type BadgeProps } from "@/library/atoms/badge/Badge"
import { Button } from "@/library/atoms/button/Button"
import { FloatingButton, floatingButtonSpace } from "@/library/atoms/button/FloatingButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { cn } from "@/library/lib/cn"
import { Combobox } from "@/library/molecules/combobox/Combobox"
import { formatPickedDate } from "@/library/molecules/date-picker/DatePicker"
import { DateRangePicker } from "@/library/molecules/date-picker/DateRangePicker"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { InputGroup } from "@/library/molecules/input-group/InputGroup"
import { Select, SelectItem } from "@/library/molecules/select/Select"
import { DataTable, type DataTableColumn } from "@/library/organisms/data-table/DataTable"
import { FilterBar } from "@/library/organisms/filter-bar/FilterBar"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"

import { CargarAvance } from "@/components/obra/CargarAvance"
import { CargarAvancePropuesta, type AccionesDeLaCarga } from "@/components/obra/CargarAvancePropuesta"
import { InterruptorDeDiseno, useDisenoAnterior } from "@/components/obra/InterruptorDeDiseno"
import { DetalleDeTrabajo } from "@/components/obra/DetalleDeTrabajo"
import type {
  TrabajoDiarioData,
  TrabajoDiarioTask,
  TrabajoDiarioTaskStatus,
} from "@/app/project/[projectId]/trabajo-diario/actions"
import { useAuth } from "@/context/AuthContextSupabase"
import { useToast } from "@/components/ui/toast"
import { descartarDeLaCola } from "@/lib/api/cola"
import { useHayBorrador } from "@/lib/borradores"
import type { Pendiente } from "@/lib/projects/colaDeTrabajo"
import { invalidateProjectProgress } from "@/lib/project/invalidateProjectQueries"
import { getUnitDisplayLabel, getUnitDisplayTitle } from "@/lib/projects/cargarAvance"
import { getFloorDisplayLabel } from "@/lib/projects/floorLabels"

/**
 * Trabajo diario con la librería BuildOn: es «Pantallas/Obra/Trabajo diario · Propuesta» del
 * catálogo con los datos de verdad. Estado en pestañas con la cantidad de cada uno; buscar,
 * período y ubicación (nivel o unidad) en una línea; los trabajos en una tabla ordenable.
 * La cantidad total no se repite abajo: ya está en las pestañas. «Cargar avance» y el detalle
 * de cada trabajo siguen con sus piezas. Mismos datos que antes: nada nuevo contra el servidor.
 */

const TONO_DEL_ESTADO: Record<TrabajoDiarioTaskStatus, NonNullable<BadgeProps["tone"]>> = {
  Completado: "ok",
  "En Proceso": "caution",
  Bloqueado: "danger",
  Certificada: "info",
}

const ENVOLTORIO = `flex flex-col gap-group py-compact sm:gap-block sm:py-block ${floatingButtonSpace}`

/** Un trabajo cargado que no llegó al servidor por un problema de datos: se ve el motivo y se puede descartar. */
function NoSeEnvio({ pendiente }: { pendiente: Pendiente }) {
  const [seguro, setSeguro] = useState(false)
  return (
    <span className="flex flex-col gap-related rounded-compact bg-fn-danger-canvas px-snug py-compact text-meta text-fn-danger sm:flex-row sm:items-center sm:justify-between">
      <span>No se pudo enviar: {pendiente.error}</span>
      <Button
        variant={seguro ? "danger" : "ghost"}
        size="compact"
        onClick={() => (seguro ? void descartarDeLaCola(pendiente.envioId) : setSeguro(true))}
      >
        {seguro ? "Sí, descartar esta carga" : "Descartar"}
      </Button>
    </span>
  )
}

type Estado = TrabajoDiarioTaskStatus | "todos"
const ESTADOS: { value: Estado; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "En Proceso", label: "En proceso" },
  { value: "Bloqueado", label: "Bloqueado" },
  { value: "Completado", label: "Completado" },
  { value: "Certificada", label: "Certificada" },
]

const sinTildes = (texto: string) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
const esteMes = (): DateRange => ({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) })

/** «En proceso» y no «En Proceso»: el estado se lee como frase. */
function EstadoDelTrabajo({ estado }: { estado: TrabajoDiarioTaskStatus }) {
  return (
    <Badge tone={TONO_DEL_ESTADO[estado]} className="rounded-compact">
      {estado.charAt(0) + estado.slice(1).toLowerCase()}
    </Badge>
  )
}

function columnasDe(pendientes: Map<string, Pendiente> | undefined, alAbrir: (id: string) => void): DataTableColumn<TrabajoDiarioTask>[] {
  return [
    {
      key: "fecha",
      header: "Fecha",
      width: "7rem",
      hideBelow: "sm",
      sortValue: (t) => t.occurredAt ?? "",
      cell: (t) => <span className="whitespace-nowrap tabular-nums">{t.date}</span>,
    },
    {
      key: "tarea",
      header: "Tarea",
      fillOnPhone: true,
      sortValue: (t) => sinTildes(t.name),
      cell: (t) => {
        const pendiente = pendientes?.get(t.id)
        // Lo que todavía no llegó al servidor no tiene detalle para abrir.
        const sinDetalle = pendiente != null && !pendiente.soloCertificacion
        return (
          <span className="flex min-w-0 flex-col gap-0.5">
            {sinDetalle ? (
              <span id={`${t.id}-primary`} className="text-label text-ink">
                {t.name}
              </span>
            ) : (
              <button
                id={`${t.id}-primary`}
                type="button"
                onClick={() => alAbrir(t.id)}
                className="focus-ring cursor-pointer self-start rounded-box text-left text-label text-ink underline-offset-4 hover:underline"
              >
                {t.name}
              </button>
            )}
            <span className="flex flex-wrap items-center gap-x-snug gap-y-related">
              <span className="font-mono text-meta text-ink-muted">{t.taskCode}</span>
              {t.subtasks ? <SubtareasHechas {...t.subtasks} /> : null}
            </span>
            {/* En pantallas chicas, la fecha, la ubicación y el estado van acá (sus columnas se ocultan). */}
            <span className="text-meta text-ink-muted md:hidden">
              <span className="sm:hidden">{t.date} · </span>
              {t.floorName} · {t.unitLabel}
            </span>
            <span className="mt-related flex flex-wrap gap-compact sm:hidden">
              {pendiente && !pendiente.error ? (
                <Badge tone="neutral" icon={CloudOff} className="rounded-compact">
                  Sin enviar
                </Badge>
              ) : null}
              <EstadoDelTrabajo estado={t.status} />
            </span>
            {pendiente?.error ? <NoSeEnvio pendiente={pendiente} /> : null}
          </span>
        )
      },
    },
    { key: "rubro", header: "Rubro", sortValue: (t) => sinTildes(t.category), cell: (t) => t.category, hideBelow: "lg" },
    {
      key: "ubicacion",
      header: "Ubicación",
      sortValue: (t) => `${t.floorName} ${t.unitLabel}`,
      cell: (t) => (
        <span className="whitespace-nowrap">
          {t.floorName} · {t.unitLabel}
        </span>
      ),
      hideBelow: "md",
    },
    {
      key: "estado",
      header: "Estado",
      sortValue: (t) => t.status,
      hideBelow: "sm",
      cell: (t) => {
        const pendiente = pendientes?.get(t.id)
        return (
          <span className="flex flex-wrap items-center gap-compact">
            {pendiente && !pendiente.error ? (
              <Badge tone="neutral" icon={CloudOff} className="rounded-compact">
                Sin enviar
              </Badge>
            ) : null}
            <EstadoDelTrabajo estado={t.status} />
          </span>
        )
      },
    },
  ]
}

function TrabajosCargados({
  data,
  pendientes,
  alAbrir,
}: {
  data: TrabajoDiarioData
  pendientes?: Map<string, Pendiente>
  alAbrir: (id: string) => void
}) {
  const [busqueda, setBusqueda] = useState("")
  const [estado, setEstado] = useState<Estado>("todos")
  const [periodo, setPeriodo] = useState<DateRange | undefined>(esteMes)
  /** «nivel:id» o «unidad:id»; sin valor, toda la obra. */
  const [ubicacion, setUbicacion] = useState<string | undefined>()

  const ubicaciones = useMemo(
    () =>
      data.floors.flatMap((piso) => [
        { value: `nivel:${piso.id}`, label: `${getFloorDisplayLabel(piso)} (todo el nivel)`, group: getFloorDisplayLabel(piso) },
        ...piso.units.map((u, i) => ({
          value: `unidad:${u.id}`,
          label: getUnitDisplayLabel(u, i + 1),
          description: getUnitDisplayTitle(u, piso, i + 1),
          group: getFloorDisplayLabel(piso),
        })),
      ]),
    [data.floors],
  )

  /** Todo menos el estado: así cada pestaña muestra cuántos hay con los demás filtros. */
  const filtrados = useMemo(() => {
    const consulta = sinTildes(busqueda.trim())
    const inicio = periodo?.from ? startOfDay(periodo.from) : null
    const fin = periodo?.to ? endOfDay(periodo.to) : periodo?.from ? endOfDay(periodo.from) : null
    return data.tasks.filter((t) => {
      if (ubicacion?.startsWith("nivel:") && t.floorId !== ubicacion.slice(6)) return false
      if (ubicacion?.startsWith("unidad:") && t.unitId !== ubicacion.slice(7)) return false
      if (t.occurredAt) {
        const fecha = new Date(t.occurredAt)
        if ((inicio && fecha < inicio) || (fin && fecha > fin)) return false
      }
      return !consulta || sinTildes(`${t.taskCode} ${t.name} ${t.category}`).includes(consulta)
    })
  }, [data.tasks, busqueda, periodo, ubicacion])

  const filas = estado === "todos" ? filtrados : filtrados.filter((t) => t.status === estado)
  const cuantos = (valor: Estado) => (valor === "todos" ? filtrados.length : filtrados.filter((t) => t.status === valor).length)

  const cuantosTrabajos = `${filas.length} ${filas.length === 1 ? "trabajo" : "trabajos"}`

  const quitarFiltros = () => {
    setBusqueda("")
    setEstado("todos")
    setUbicacion(undefined)
    setPeriodo(undefined)
  }

  return (
    <>
      <FilterBar
        filters={[
          { label: "Período", control: <DateRangePicker value={periodo} onChange={setPeriodo} aria-label="Período" placeholder="Todas las fechas" className="w-full" /> },
          {
            label: "Estado",
            control: (
              <Select value={estado} onValueChange={(valor) => setEstado(valor as Estado)} aria-label="Filtrar por estado" icon={ListFilter} className="w-full">
                {ESTADOS.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label} <span className="text-ink-muted tabular-nums">· {cuantos(value)}</span>
                  </SelectItem>
                ))}
              </Select>
            ),
          },
          {
            label: "Ubicación",
            control: (
              <Combobox
                options={ubicaciones}
                value={ubicacion}
                onValueChange={setUbicacion}
                placeholder="Toda la obra"
                searchPlaceholder="Buscar nivel o local"
                emptyText="No hay niveles ni locales con ese nombre."
                aria-label="Ubicación"
                icon={MapPin}
                className="w-full"
              />
            ),
          },
        ]}
        search={
          <InputGroup
            type="search"
            aria-label="Buscar trabajos"
            placeholder="Buscar tarea, código o rubro"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onClear={() => setBusqueda("")}
            start={<Search />}
            groupClassName="min-w-0"
          />
        }
        active={[periodo, estado !== "todos", ubicacion].filter(Boolean).length}
        onClear={() => {
          setEstado("todos")
          setUbicacion(undefined)
          setPeriodo(undefined)
        }}
        resultLabel={`Ver ${cuantosTrabajos}`}
        summary={`${periodo?.from ? `${formatPickedDate(periodo.from)} – ${formatPickedDate(periodo.to ?? periodo.from)}` : "Todas las fechas"} · ${cuantosTrabajos}`}
      />

      <DataTable
        caption="Trabajos cargados"
        columns={columnasDe(pendientes, alAbrir)}
        rows={filas}
        getRowId={(t) => t.id}
        defaultSort={{ key: "fecha", direction: "desc" }}
        rowActions={(t) => {
          // Lo que todavía no llegó al servidor no tiene detalle para abrir.
          const pendiente = pendientes?.get(t.id)
          if (pendiente && !pendiente.soloCertificacion) return null
          return (
            <Button variant="outline" size="compact" onClick={() => alAbrir(t.id)}>
              <Icon icon={Eye} size="xs" />
              <span className="max-sm:sr-only">Ver detalle</span>
              <span className="sr-only"> de {t.name}</span>
            </Button>
          )
        }}
        empty={
          <EmptyState
            icon={ClipboardList}
            size="compact"
            title={data.tasks.length === 0 ? "Todavía no hay trabajos cargados" : "No hay trabajos con estos filtros"}
            description={data.tasks.length === 0 ? "Cargá el primer avance del día." : "Probá con otro período o con toda la obra."}
            action={
              data.tasks.length > 0 ? (
                <Button variant="outline" size="compact" onClick={quitarFiltros}>
                  Quitar filtros
                </Button>
              ) : undefined
            }
          />
        }
      />
    </>
  )
}

export type TrabajoDiarioProps = {
  projectId: string
  data: TrabajoDiarioData
  /** Aviso arriba: sin conexión, no se pudo actualizar. */
  aviso?: string | null
  /** Lo cargado en el dispositivo que todavía no llegó al servidor (por id de avance). */
  pendientes?: Map<string, Pendiente>
}

export function TrabajoDiario({ projectId, data, aviso, pendientes }: TrabajoDiarioProps) {
  const toast = useToast()
  const queryClient = useQueryClient()
  // Desde el Resumen, «Cargar avance» llega con ?cargar=1 y abre la carga directo.
  const searchParams = useSearchParams()
  // null: todavía no se sabe si quedó una carga a medio hacer (hace falta saber quién es).
  const [abierta, setCargando] = useState<boolean | null>(() => (searchParams.get("cargar") === "1" ? true : null))
  const cargando = abierta === true
  useEffect(() => {
    if (!searchParams.has("cargar")) return
    const url = new URL(window.location.href)
    url.searchParams.delete("cargar")
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`)
  }, [searchParams])
  const [trabajoAbierto, setTrabajoAbierto] = useState<string | null>(null)
  const [detalleAbierto, setDetalleAbierto] = useState(false)

  const salirDeCargar = () => setCargando(false)
  // Diseño anterior o propuesta de la carga, mientras el cliente valida (ver InterruptorDeDiseno).
  const disenoAnterior = useDisenoAnterior()
  // Al volver con una carga a medio hacer, se abre sola donde quedó. Se decide una vez, al entrar.
  const { user } = useAuth()
  const hayBorrador = useHayBorrador(user?.id ?? "", "avance", projectId)
  if (abierta === null && user) setCargando(hayBorrador && !disenoAnterior)
  const carga = useRef<AccionesDeLaCarga>(null)

  return (
    <div className={ENVOLTORIO}>
      {aviso ? (
        <p role="status" className="rounded-control bg-canvas-sunken px-group py-snug text-meta text-ink-muted">
          {aviso}
        </p>
      ) : null}
      <PageHeader
        title="Trabajo Diario"
        actions={
          cargando ? (
            <Button variant="outline" onClick={() => (carga.current ? carga.current.pedirCancelar() : salirDeCargar())}>
              <Icon icon={X} /> Cancelar
            </Button>
          ) : (
            <FloatingButton onClick={() => setCargando(true)}>
              <Icon icon={Plus} /> Cargar avance
            </FloatingButton>
          )
        }
      />

      {cargando ? (
        <div className="flex flex-col gap-group">
          {disenoAnterior ? (
            <CargarAvance
              projectId={projectId}
              floors={data.floors}
              rubroGroups={data.rubroGroups}
              assignmentsByUnit={data.assignmentsByUnit}
              loadedUnitTaskKeys={data.loadedUnitTaskKeys}
              unitTaskStatuses={data.unitTaskStatuses}
              subtareas={data.subtareas}
              onClose={salirDeCargar}
              onSaved={(resultado) => {
                salirDeCargar()
                if (resultado?.enCola) toast.success("Guardado en este dispositivo. Se envía solo cuando vuelva la señal.")
                else toast.success("Trabajo diario registrado exitosamente")
              }}
            />
          ) : (
            <CargarAvancePropuesta
              ref={carga}
              projectId={projectId}
              floors={data.floors}
              rubroGroups={data.rubroGroups}
              assignmentsByUnit={data.assignmentsByUnit}
              loadedUnitTaskKeys={data.loadedUnitTaskKeys}
              unitTaskStatuses={data.unitTaskStatuses}
              subtareas={data.subtareas}
              onClose={salirDeCargar}
              onSaved={(resultado) => {
                salirDeCargar()
                if (resultado?.enCola) toast.success("Guardado en este dispositivo. Se envía solo cuando vuelva la señal.")
                else toast.success("Trabajo diario registrado exitosamente")
              }}
            />
          )}
          <InterruptorDeDiseno />
        </div>
      ) : (
        <TrabajosCargados
          data={data}
          pendientes={pendientes}
          alAbrir={(id) => {
            setTrabajoAbierto(id)
            setDetalleAbierto(true)
          }}
        />
      )}

      <DetalleDeTrabajo
        open={detalleAbierto}
        onOpenChange={setDetalleAbierto}
        projectId={projectId}
        entryId={trabajoAbierto}
        onEntryIdChange={setTrabajoAbierto}
        onSaved={() => void invalidateProjectProgress(queryClient, projectId)}
      />
    </div>
  )
}

/** La pantalla mientras carga: vive aparte, liviana, para que el marco la muestre sin bajar esta. */
export { TrabajoDiarioCargando } from "@/components/obra/EsqueletosDeLaObra"

/** No se pudo cargar y no hay nada guardado para mostrar. */
export function TrabajoDiarioError({ reintentar }: { reintentar: () => void }) {
  return (
    <EmptyState
      icon={AlertTriangle}
      title="No pudimos cargar el trabajo diario"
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

/** «3 de 5» subtareas hechas en ese local. Verde cuando están todas. */
function SubtareasHechas({ done, total }: { done: number; total: number }) {
  const todas = done >= total
  return (
    <span
      className={cn(
        "inline-flex items-center gap-related text-meta tabular-nums",
        todas ? "text-fn-ok" : "text-ink-muted",
      )}
    >
      <Icon icon={ListChecks} size="xs" />
      {done}/{total}
      <span className="sr-only"> subtareas hechas</span>
    </span>
  )
}
