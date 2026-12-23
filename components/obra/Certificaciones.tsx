"use client"

import { useQueryClient } from "@tanstack/react-query"
import { endOfDay, startOfDay } from "date-fns"
import { AlertTriangle, ArrowRight, BadgeCheck, ChevronLeft, ChevronRight, Clock, CloudOff, Eye, ListFilter, ListTodo, MessageCircle, Search, ShieldCheck, Timer, UserRound } from "lucide-react"
import { useMemo, useState } from "react"
import type { DateRange } from "react-day-picker"

import { Avatar } from "@/library/atoms/avatar/Avatar"
import { Badge } from "@/library/atoms/badge/Badge"
import { Button } from "@/library/atoms/button/Button"
import { FloatingButton, floatingButtonSpace } from "@/library/atoms/button/FloatingButton"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { Textarea } from "@/library/atoms/input/Input"
import { formatDate } from "@/library/foundations/format/format"
import { Combobox } from "@/library/molecules/combobox/Combobox"
import { DateRangePicker } from "@/library/molecules/date-picker/DateRangePicker"
import { Dialog, DialogContent } from "@/library/molecules/dialog/Dialog"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Field } from "@/library/molecules/field/Field"
import { InputGroup } from "@/library/molecules/input-group/InputGroup"
import { Select, SelectItem } from "@/library/molecules/select/Select"
import { DataTable, type DataTableColumn } from "@/library/organisms/data-table/DataTable"
import { MetricCard, MetricStrip } from "@/library/organisms/metric/Metric"
import { FilterBar } from "@/library/organisms/filter-bar/FilterBar"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"
import { Sheet, SheetContent } from "@/library/organisms/sheet/Sheet"

import type { CertificacionesData, CertificacionTask } from "@/app/project/[projectId]/certificaciones/actions"
import { DetalleDeTrabajo } from "@/components/obra/DetalleDeTrabajo"
import { useToast } from "@/components/ui/toast"
import { useAuth } from "@/context/AuthContextSupabase"
import { formatArgentinaTaskDate, formatArgentinaTaskTime } from "@/lib/datetime/argentinaDateTime"
import { invalidateProjectProgress } from "@/lib/project/invalidateProjectQueries"
import { certificarAvances } from "@/lib/projects/certificar"
import type { Pendiente } from "@/lib/projects/colaDeTrabajo"

/**
 * Certificaciones con la librería BuildOn: es «Pantallas/Obra/Certificaciones · Propuesta» del
 * catálogo con los datos de verdad. Arriba, pendientes, tiempo promedio para certificar y
 * certificadas en la semana (calculados con los mismos datos: nada nuevo contra el servidor).
 * Pestañas con la cantidad de cada una, buscar, período y persona en una línea, y una tabla.
 * «Revisar» abre un panel con la tarea y certifica de a una siguiendo con la próxima; varias
 * elegidas se certifican juntas. La cantidad total no se repite abajo: ya está en las pestañas.
 */

const ENVOLTORIO = `flex flex-col gap-group py-compact sm:gap-block sm:py-block ${floatingButtonSpace}`
const DIA = 24 * 60 * 60 * 1000

type Vista = "pendientes" | "urgentes" | "certificadas"

const VISTAS: { value: Vista; label: string }[] = [
  { value: "pendientes", label: "Pendientes" },
  { value: "urgentes", label: "Urgentes" },
  { value: "certificadas", label: "Certificadas" },
]

/** De quién es la tarea en el filtro: quien certificó (certificadas) o quien la cargó. */
const personaDe = (t: CertificacionTask) => (t.status === "certified" ? (t.certifiedById ?? t.authorId) : t.authorId)
const fechaDe = (t: CertificacionTask) => (t.status === "certified" ? (t.certifiedAt ?? t.occurredAt) : t.occurredAt)
const sinTildes = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
const decimal = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 1 })
const dias = (n: number) => `${decimal(n)} ${n === 1 ? "día" : "días"}`

/** Cuánto espera: rojo si es urgente (más de 7 días), amarillo de 4 a 7, gris menos. */
function Espera({ tarea }: { tarea: CertificacionTask }) {
  const d = tarea.daysPending
  const tono = tarea.isUrgent ? "danger" : d >= 4 ? "caution" : "neutral"
  return (
    <Badge tone={tono} icon={Clock} className="rounded-compact whitespace-nowrap">
      <span className="sr-only">Espera: </span>
      {tarea.isUrgent ? `Urgente · ${d} días` : d === 1 ? "1 día" : `${d} días`}
    </Badge>
  )
}

/* ------------------------------------------------------------------ Indicadores */

/** Promedio de días entre la carga y la certificación de las certificadas en [desde, hasta). */
function promedioParaCertificar(tareas: CertificacionTask[], desde: number, hasta: number) {
  const tiempos = tareas
    .filter((t) => t.status === "certified" && t.certifiedAt)
    .map((t) => ({ cuando: new Date(t.certifiedAt!).getTime(), demora: new Date(t.certifiedAt!).getTime() - new Date(t.occurredAt).getTime() }))
    .filter((t) => t.cuando >= desde && t.cuando < hasta)
    .map((t) => Math.max(0, t.demora) / DIA)
  return tiempos.length ? tiempos.reduce((a, b) => a + b, 0) / tiempos.length : null
}

function certificadasEntre(tareas: CertificacionTask[], desde: number, hasta: number) {
  return tareas.filter((t) => {
    if (t.status !== "certified" || !t.certifiedAt) return false
    const cuando = new Date(t.certifiedAt).getTime()
    return cuando >= desde && cuando < hasta
  }).length
}

function Indicadores({ tareas }: { tareas: CertificacionTask[] }) {
  // La hora de cuando se abrió la pantalla: alcanza para contar «esta semana».
  const [ahora] = useState(() => Date.now())
  const pendientes = tareas.filter((t) => t.status === "pending")
  const urgentes = pendientes.filter((t) => t.isUrgent).length
  const promedio = promedioParaCertificar(tareas, ahora - 30 * DIA, ahora)
  const promedioAntes = promedioParaCertificar(tareas, ahora - 60 * DIA, ahora - 30 * DIA)
  const semana = certificadasEntre(tareas, ahora - 7 * DIA, ahora)
  const semanaAntes = certificadasEntre(tareas, ahora - 14 * DIA, ahora - 7 * DIA)
  const cambioDePromedio = promedio != null && promedioAntes != null ? promedio - promedioAntes : null

  return (
    <MetricStrip className="lg:grid-cols-3">
      <MetricCard
        variant="block"
        // El rojo, solo cuando hay algo urgente; sin pendientes, gris.
        tone={urgentes > 0 ? "danger" : pendientes.length > 0 ? "caution" : "neutral"}
        label="Pendientes"
        icon={ListTodo}
        value={String(pendientes.length)}
        hint={
          pendientes.length === 0
            ? "Todo certificado"
            : urgentes === 0
              ? "Ninguna espera hace más de 7 días"
              : `${urgentes} ${urgentes === 1 ? "espera" : "esperan"} hace más de 7 días`
        }
      />
      <MetricCard
        variant="block"
        tone="info"
        label="Tiempo promedio para certificar"
        icon={Timer}
        value={promedio == null ? "—" : dias(Number(promedio.toFixed(1)))}
        delta={
          cambioDePromedio != null && Math.abs(cambioDePromedio) >= 0.1
            ? { value: dias(Number(Math.abs(cambioDePromedio).toFixed(1))), direction: cambioDePromedio < 0 ? "down" : "up", good: cambioDePromedio < 0, label: "vs. el mes anterior" }
            : undefined
        }
        hint={promedio == null ? "No hubo certificaciones en los últimos 30 días" : "Desde que se carga hasta que se certifica, últimos 30 días"}
      />
      <MetricCard
        variant="block"
        tone="ok"
        label="Certificadas esta semana"
        icon={BadgeCheck}
        value={String(semana)}
        delta={
          semana !== semanaAntes
            ? { value: String(Math.abs(semana - semanaAntes)), direction: semana > semanaAntes ? "up" : "down", good: semana > semanaAntes, label: "vs. la semana anterior" }
            : undefined
        }
        hint="Últimos 7 días"
      />
    </MetricStrip>
  )
}

/* ------------------------------------------------------------------ Revisar */

/** El panel para revisar una tarea y certificarla, siguiendo con la próxima de la cola. */
function Revisar({
  tarea,
  posicion,
  total,
  alIr,
  puedeCertificar,
  alCerrar,
  alVerDetalle,
  alCertificar,
}: {
  tarea: CertificacionTask | undefined
  /** Dónde está en la cola de pendientes (desde 0) y cuántas hay; -1 si no está en la cola. */
  posicion: number
  total: number
  /** Ir a otra de la cola sin certificar: -1 la anterior, 1 la siguiente. */
  alIr: (paso: -1 | 1) => void
  puedeCertificar: boolean
  alCerrar: () => void
  alVerDetalle: (id: string) => void
  /** Devuelve el error, o null si salió bien. */
  alCertificar: (id: string, nota: string) => Promise<string | null>
}) {
  const [nota, setNota] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sigue = posicion >= 0 && posicion < total - 1

  const certificar = async () => {
    if (!tarea) return
    setEnviando(true)
    setError(null)
    const falla = await alCertificar(tarea.entryId, nota)
    setEnviando(false)
    if (falla) return setError(falla)
    setNota("")
  }

  return (
    <Sheet open={tarea !== undefined} onOpenChange={(abierto) => !abierto && !enviando && alCerrar()}>
      {tarea ? (
        <SheetContent
          title={tarea.taskName}
          description={`${tarea.taskCode} · ${tarea.rubroName} · ${tarea.floorName} · ${tarea.unitLabel}`}
          footer={
            <>
              <Button variant="outline" disabled={enviando} onClick={() => alVerDetalle(tarea.entryId)}>
                <Icon icon={Eye} /> Ver detalle
              </Button>
              {puedeCertificar && tarea.status === "pending" ? (
                <Button loading={enviando} loadingLabel="Certificando" onClick={() => void certificar()}>
                  <Icon icon={BadgeCheck} /> {sigue ? "Certificar y seguir" : "Certificar"}
                  {sigue ? <Icon icon={ArrowRight} /> : null}
                </Button>
              ) : null}
            </>
          }
        >
          <div className="flex flex-col gap-block p-group">
            {posicion >= 0 && total > 1 ? (
              <nav aria-label="Pendientes para revisar" className="-mb-compact flex items-center justify-between gap-snug">
                <p className="text-meta text-ink-muted" aria-live="polite">
                  Pendiente {posicion + 1} de {total}
                </p>
                <span className="flex gap-related">
                  <IconButton icon={ChevronLeft} label="Anterior" size="compact" variant="outline" disabled={enviando || posicion === 0} onClick={() => alIr(-1)} />
                  <IconButton icon={ChevronRight} label="Siguiente, sin certificar esta" size="compact" variant="outline" disabled={enviando || posicion === total - 1} onClick={() => alIr(1)} />
                </span>
              </nav>
            ) : null}
            <dl className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-x-group gap-y-snug text-body">
              <dt className="text-ink-muted">Cargó</dt>
              <dd className="flex min-w-0 items-center gap-compact">
                <Avatar name={tarea.authorName} size="sm" />
                <span className="truncate">{tarea.authorName}</span>
              </dd>
              <dt className="text-ink-muted">Cuándo</dt>
              <dd>
                {formatArgentinaTaskDate(tarea.occurredAt)} · {formatArgentinaTaskTime(tarea.occurredAt)}
              </dd>
              <dt className="text-ink-muted">Espera</dt>
              <dd>{tarea.status === "pending" ? <Espera tarea={tarea} /> : "—"}</dd>
            </dl>
            {tarea.comment ? (
              <div className="flex flex-col gap-related">
                <p className="text-meta text-ink-muted">Comentario del equipo</p>
                <p className="rounded-control bg-canvas-sunken px-group py-snug text-body">{tarea.comment}</p>
              </div>
            ) : null}
            {puedeCertificar && tarea.status === "pending" ? (
              <Field label="Notas de certificación" optional description="Quedan en la actividad del trabajo.">
                <Textarea value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Qué se verificó en la inspección…" disabled={enviando} />
              </Field>
            ) : null}
            {error ? (
              <p role="alert" className="text-body text-fn-danger">
                {error}
              </p>
            ) : null}
          </div>
        </SheetContent>
      ) : null}
    </Sheet>
  )
}

/** Certificar varias elegidas juntas, con una nota para todas. */
function CertificarVarias({
  tareas,
  alCerrar,
  alConfirmar,
}: {
  tareas: CertificacionTask[]
  alCerrar: () => void
  alConfirmar: (nota: string) => Promise<string | null>
}) {
  const [nota, setNota] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const confirmar = async () => {
    setEnviando(true)
    setError(null)
    const falla = await alConfirmar(nota)
    setEnviando(false)
    if (falla) setError(falla)
  }
  return (
    <Dialog open={tareas.length > 0} onOpenChange={(abierto) => !abierto && !enviando && alCerrar()}>
      <DialogContent
        title={tareas.length === 1 ? "Certificar 1 tarea" : `Certificar ${tareas.length} tareas`}
        description="Impacta en el avance de la obra y no se puede deshacer."
        footer={
          <>
            <Button variant="outline" disabled={enviando} onClick={alCerrar}>
              Cancelar
            </Button>
            <Button loading={enviando} loadingLabel="Certificando" onClick={() => void confirmar()}>
              <Icon icon={BadgeCheck} /> Certificar
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-group">
          <ul className="flex max-h-48 flex-col gap-related overflow-y-auto rounded-control bg-canvas-sunken px-group py-snug text-body">
            {tareas.map((t) => (
              <li key={t.entryId} className="flex items-center gap-compact">
                <Icon icon={BadgeCheck} size="xs" className="shrink-0 text-action-text" />
                <span className="truncate">
                  {t.taskName} <span className="text-ink-muted">· {t.floorName} · {t.unitLabel}</span>
                </span>
              </li>
            ))}
          </ul>
          <Field label="Notas de certificación" optional description="La misma nota queda en todas.">
            <Textarea value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Qué se verificó en la inspección…" disabled={enviando} />
          </Field>
          {error ? (
            <p role="alert" className="text-body text-fn-danger">
              {error}
            </p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ Pantalla */

export type CertificacionesProps = {
  projectId: string
  data: CertificacionesData
  pendientes?: Map<string, Pendiente>
  aviso?: string | null
}

export function Certificaciones({ projectId, data, pendientes, aviso }: CertificacionesProps) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { tasks, members, canCertify } = data

  const [vista, setVista] = useState<Vista>("pendientes")
  // Cambiar de vista suelta lo elegido: la selección es solo de pendientes.
  const cambiarVista = (valor: string) => {
    setVista(valor as Vista)
    setElegidas(new Set())
  }
  const [busqueda, setBusqueda] = useState("")
  // Sin período de entrada: lo que falta certificar no se esconde por fecha.
  const [periodo, setPeriodo] = useState<DateRange | undefined>()
  const [persona, setPersona] = useState<string | undefined>()
  const [elegidas, setElegidas] = useState<Set<string>>(new Set())
  const [varias, setVarias] = useState<string[]>([])
  const [revisando, setRevisando] = useState<string | null>(null)
  const [detalle, setDetalle] = useState<string | null>(null)
  /** Ya certificadas en esta pantalla y todavía no llegaron con `data`: salen de la cola al toque. */
  const [hechas, setHechas] = useState<Set<string>>(new Set())

  const tareas = useMemo(
    () => tasks.map((t) => (hechas.has(t.entryId) && t.status === "pending" ? { ...t, status: "certified" as const } : t)),
    [tasks, hechas],
  )

  /** Todo menos la pestaña: así cada pestaña muestra cuántas hay con los demás filtros. */
  const filtradas = useMemo(() => {
    const consulta = sinTildes(busqueda.trim())
    const inicio = periodo?.from ? startOfDay(periodo.from) : null
    const fin = periodo?.to ? endOfDay(periodo.to) : periodo?.from ? endOfDay(periodo.from) : null
    return tareas.filter((t) => {
      if (persona && personaDe(t) !== persona) return false
      const fecha = new Date(fechaDe(t))
      if ((inicio && fecha < inicio) || (fin && fecha > fin)) return false
      return !consulta || sinTildes(`${t.taskCode} ${t.taskName} ${t.rubroName} ${t.floorName} ${t.unitLabel}`).includes(consulta)
    })
  }, [tareas, busqueda, periodo, persona])

  const deLaVista = (v: Vista) =>
    filtradas.filter((t) => (v === "certificadas" ? t.status === "certified" : t.status === "pending" && (v === "pendientes" || t.isUrgent)))
  const filas = deLaVista(vista)
  const conSeleccion = canCertify && vista !== "certificadas"

  /** La cola de «Revisar»: las pendientes que se ven, las que más esperan primero. */
  const cola = filas.filter((t) => t.status === "pending").sort((a, b) => b.daysPending - a.daysPending)
  const enCola = cola.findIndex((t) => t.entryId === revisando)
  const tareaRevisada = tareas.find((t) => t.entryId === revisando)
  const todasLasPendientes = tareas.filter((t) => t.status === "pending").sort((a, b) => b.daysPending - a.daysPending)

  const certificar = async (ids: string[], nota: string): Promise<string | null> => {
    if (!user) return "Tu sesión se cerró. Volvé a entrar."
    const resultado = await certificarAvances({ projectId, userId: user.id, avanceIds: ids, nota })
    if (!resultado.ok) {
      toast.error(resultado.error)
      return resultado.error
    }
    setHechas((previas) => new Set([...previas, ...ids]))
    setElegidas((previas) => {
      const siguientes = new Set(previas)
      ids.forEach((id) => siguientes.delete(id))
      return siguientes
    })
    void invalidateProjectProgress(queryClient, projectId)
    toast.success(
      resultado.enCola
        ? "Certificación guardada en este dispositivo. Se envía cuando vuelva la señal."
        : resultado.cantidad === 1
          ? "Tarea certificada."
          : `${resultado.cantidad} tareas certificadas.`,
    )
    return null
  }

  const abrirTarea = (t: CertificacionTask) => (t.status === "pending" && canCertify ? setRevisando(t.entryId) : setDetalle(t.entryId))

  const columnas: DataTableColumn<CertificacionTask>[] = [
    {
      key: "cargada",
      header: "Cargada",
      width: "7rem",
      hideBelow: "sm",
      sortValue: (t) => t.occurredAt,
      cell: (t) => (
        <span className="whitespace-nowrap tabular-nums" title={`${formatArgentinaTaskDate(t.occurredAt)} · ${formatArgentinaTaskTime(t.occurredAt)}`}>
          {formatDate(t.occurredAt, "compact")}
        </span>
      ),
    },
    {
      key: "tarea",
      header: "Tarea",
      fillOnPhone: true,
      sortValue: (t) => sinTildes(t.taskName),
      cell: (t) => {
        const pendiente = pendientes?.get(t.entryId)
        return (
          <span className="flex min-w-0 flex-col gap-0.5">
            <button
              id={`${t.entryId}-primary`}
              type="button"
              onClick={() => abrirTarea(t)}
              className="focus-ring cursor-pointer self-start rounded-box text-left text-label text-ink underline-offset-4 hover:underline"
            >
              {t.taskName}
            </button>
            <span className="flex items-center gap-related text-meta text-ink-muted">
              <span className="font-mono">{t.taskCode}</span>
              {t.comment ? (
                <span className="inline-flex items-center" title={t.comment}>
                  <Icon icon={MessageCircle} size="xs" />
                  <span className="sr-only">con comentario</span>
                </span>
              ) : null}
            </span>
            {/* En pantallas chicas, lo de las columnas que se ocultan va acá. */}
            <span className="text-meta text-ink-muted md:hidden">
              <span className="sm:hidden">{formatDate(t.occurredAt, "compact")} · </span>
              {t.floorName} · {t.unitLabel}
            </span>
            <span className="mt-related flex flex-wrap items-center gap-compact sm:hidden">
              {pendiente && !pendiente.error ? (
                <Badge tone="neutral" icon={CloudOff} className="rounded-compact">
                  Sin enviar
                </Badge>
              ) : null}
              {t.status === "certified" ? (
                <span className="inline-flex items-center gap-related text-meta text-fn-info">
                  <Icon icon={ShieldCheck} size="xs" /> {t.certifiedByName ?? "—"}
                </span>
              ) : (
                <Espera tarea={t} />
              )}
            </span>
            {pendiente?.error ? (
              <span role="alert" className="mt-related rounded-compact bg-fn-danger-canvas px-snug py-compact text-meta text-fn-danger">
                No se pudo certificar: {pendiente.error}
              </span>
            ) : null}
          </span>
        )
      },
    },
    { key: "rubro", header: "Rubro", sortValue: (t) => sinTildes(t.rubroName), cell: (t) => t.rubroName, hideBelow: "lg" },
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
      key: "cargo",
      header: "Cargó",
      sortValue: (t) => sinTildes(t.authorName),
      hideBelow: "lg",
      cell: (t) => (
        <span className="flex min-w-0 items-center gap-compact">
          <Avatar name={t.authorName} size="sm" />
          <span className="truncate">{t.authorName}</span>
        </span>
      ),
    },
    vista === "certificadas"
      ? {
          key: "certifico",
          header: "Certificó",
          hideBelow: "sm",
          sortValue: (t) => t.certifiedAt ?? "",
          cell: (t) => (
            <span className="flex flex-col">
              <span className="inline-flex items-center gap-related text-fn-info">
                <Icon icon={ShieldCheck} size="xs" /> {t.certifiedByName ?? "—"}
              </span>
              <span className="text-meta text-ink-muted">
                {t.certifiedAt ? `${formatArgentinaTaskDate(t.certifiedAt)} · ${formatArgentinaTaskTime(t.certifiedAt)}` : "Recién"}
              </span>
            </span>
          ),
        }
      : {
          key: "espera",
          header: "Espera",
          hideBelow: "sm",
          sortValue: (t) => t.daysPending,
          cell: (t) => {
            const pendiente = pendientes?.get(t.entryId)
            return (
              <span className="flex flex-wrap items-center gap-compact">
                {pendiente && !pendiente.error ? (
                  <Badge tone="neutral" icon={CloudOff} className="rounded-compact">
                    Sin enviar
                  </Badge>
                ) : null}
                <Espera tarea={t} />
              </span>
            )
          },
        },
  ]

  return (
    <div className={ENVOLTORIO}>
      {aviso ? <p role="status" className="rounded-control bg-canvas-sunken px-group py-snug text-meta text-ink-muted">{aviso}</p> : null}

      <PageHeader
        title="Certificación de Tareas"
        actions={
          canCertify && todasLasPendientes.length > 0 ? (
            <FloatingButton onClick={() => setRevisando((cola[0] ?? todasLasPendientes[0]).entryId)}>
              <Icon icon={Eye} /> Revisar pendientes
            </FloatingButton>
          ) : null
        }
      />

      <Indicadores tareas={tareas} />

      <FilterBar
        filters={[
          { label: "Período", control: <DateRangePicker value={periodo} onChange={setPeriodo} aria-label="Período" placeholder="Todas las fechas" className="w-full" /> },
          {
            label: "Qué tareas ver",
            control: (
              <Select value={vista} onValueChange={cambiarVista} aria-label="Qué tareas ver" icon={ListFilter} className="w-full">
                {VISTAS.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label} <span className="text-ink-muted tabular-nums">· {deLaVista(value).length}</span>
                  </SelectItem>
                ))}
              </Select>
            ),
          },
          {
            label: vista === "certificadas" ? "Quién certificó" : "Quién cargó",
            control: (
              <Combobox
                options={members.map((m) => ({ value: m.userId, label: m.name }))}
                value={persona}
                onValueChange={setPersona}
                placeholder={vista === "certificadas" ? "Cualquiera certificó" : "Cualquiera cargó"}
                searchPlaceholder="Buscar persona"
                emptyText="No hay nadie con ese nombre."
                aria-label={vista === "certificadas" ? "Quién certificó" : "Quién cargó"}
                icon={UserRound}
                className="w-full"
              />
            ),
          },
        ]}
        search={
          <InputGroup
            type="search"
            aria-label="Buscar tareas"
            placeholder="Buscar tarea, código o local"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onClear={() => setBusqueda("")}
            start={<Search />}
            groupClassName="min-w-0"
          />
        }
        active={[periodo, vista !== "pendientes", persona].filter(Boolean).length}
        onClear={() => {
          cambiarVista("pendientes")
          setPersona(undefined)
          setPeriodo(undefined)
        }}
        resultLabel={`Ver ${filas.length} ${filas.length === 1 ? "tarea" : "tareas"}`}
        summary={`${VISTAS.find((v) => v.value === vista)?.label} · ${filas.length} ${filas.length === 1 ? "tarea" : "tareas"}`}
      />

      {conSeleccion && elegidas.size > 0 ? (
        <div className="-mb-snug flex flex-wrap items-center gap-snug rounded-control border border-line bg-canvas-raised px-group py-compact" role="region" aria-label="Tareas elegidas">
          <span className="text-label">{elegidas.size === 1 ? "1 elegida" : `${elegidas.size} elegidas`}</span>
          <Button size="compact" onClick={() => setVarias([...elegidas])}>
            <Icon icon={BadgeCheck} size="xs" /> Certificar {elegidas.size}
          </Button>
          <Button size="compact" variant="ghost" onClick={() => setElegidas(new Set())}>
            Quitar selección
          </Button>
        </div>
      ) : null}

      <DataTable
        key={vista}
        caption={vista === "certificadas" ? "Tareas certificadas" : "Tareas para certificar"}
        columns={columnas}
        rows={filas}
        getRowId={(t) => t.entryId}
        defaultSort={vista === "certificadas" ? { key: "certifico", direction: "desc" } : { key: "espera", direction: "desc" }}
        selectedIds={conSeleccion ? elegidas : undefined}
        onSelectionChange={conSeleccion ? setElegidas : undefined}
        rowActions={(t) =>
          t.status === "pending" && canCertify ? (
            <Button variant="outline" size="compact" onClick={() => setRevisando(t.entryId)}>
              Revisar<span className="sr-only"> {t.taskName}</span>
            </Button>
          ) : (
            // Certificadas (o sin permiso para certificar): el detalle. Ahí quien puede certificar
            // también puede cambiar el estado de una ya certificada.
            <Button variant="outline" size="compact" onClick={() => setDetalle(t.entryId)}>
              <Icon icon={Eye} size="xs" />
              <span className="max-sm:sr-only">Ver detalle</span>
              <span className="sr-only"> de {t.taskName}</span>
            </Button>
          )
        }
        empty={
          <EmptyState
            icon={BadgeCheck}
            size="compact"
            title={vista === "certificadas" ? "No hay tareas certificadas" : "Nada para certificar"}
            description={
              tasks.length > 0 && (periodo || persona || busqueda.trim()) ? (
                <>
                  Probá con otros filtros.{" "}
                  <button
                    type="button"
                    className="focus-ring cursor-pointer rounded-box text-ink underline underline-offset-4"
                    onClick={() => {
                      setBusqueda("")
                      setPersona(undefined)
                      setPeriodo(undefined)
                    }}
                  >
                    Quitar filtros
                  </button>
                </>
              ) : vista === "certificadas" ? (
                "Cuando certifiques una tarea, aparece acá."
              ) : (
                "Cuando el equipo cargue avances, aparecen acá para certificar."
              )
            }
          />
        }
      />

      <Revisar
        key={revisando ?? "nada"}
        tarea={tareaRevisada}
        posicion={enCola}
        total={cola.length}
        alIr={(paso) => {
          const otra = cola[enCola + paso]
          if (otra) setRevisando(otra.entryId)
        }}
        puedeCertificar={canCertify}
        alCerrar={() => setRevisando(null)}
        alVerDetalle={(id) => {
          setRevisando(null)
          setDetalle(id)
        }}
        alCertificar={async (id, nota) => {
          const siguiente = enCola >= 0 && enCola < cola.length - 1 ? cola[enCola + 1].entryId : null
          const falla = await certificar([id], nota)
          if (!falla) setRevisando(siguiente)
          return falla
        }}
      />

      <CertificarVarias
        key={varias.join(",")}
        tareas={varias.map((id) => tareas.find((t) => t.entryId === id)).filter((t): t is CertificacionTask => t != null)}
        alCerrar={() => setVarias([])}
        alConfirmar={async (nota) => {
          const falla = await certificar(varias, nota)
          if (!falla) setVarias([])
          return falla
        }}
      />

      <DetalleDeTrabajo
        // Lo que todavía no llegó al servidor no tiene detalle (salvo una certificación pendiente).
        open={detalle !== null && !(pendientes?.get(detalle) && !pendientes.get(detalle)?.soloCertificacion)}
        onOpenChange={(v) => !v && setDetalle(null)}
        projectId={projectId}
        entryId={detalle}
        onEntryIdChange={setDetalle}
        onSaved={() => void invalidateProjectProgress(queryClient, projectId)}
      />
    </div>
  )
}

/** La pantalla mientras carga: vive aparte, liviana, para que el marco la muestre sin bajar esta. */
export { CertificacionesCargando } from "@/components/obra/EsqueletosDeLaObra"

export function CertificacionesError({ reintentar }: { reintentar: () => void }) {
  return (
    <EmptyState
      icon={AlertTriangle}
      title="No pudimos cargar las certificaciones"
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
