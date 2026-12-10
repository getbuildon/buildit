"use client"

import { nombresJuntos, useOtrosEditando } from "@/lib/api/canal"
import { combinar, type Choque } from "@/lib/combinarCambios"
import { ChoquesDeCambios } from "@/components/obra/ChoquesDeCambios"
import { leerPortal } from "@/lib/api/portal"
import { useAuth } from "@/context/AuthContextSupabase"
import { useBorrador } from "@/lib/borradores"
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CircleAlert,
  CloudSun,
  Flag,
  GripVertical,
  ImageIcon,
  MoreHorizontal,
  Newspaper,
  Plus,
  Smartphone,
  Trash2,
  GitMerge,
  WifiOff,
} from "lucide-react"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"

import { Button } from "@/library/atoms/button/Button"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { Input, Textarea } from "@/library/atoms/input/Input"
import { Progress } from "@/library/atoms/progress/Progress"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { formatDate } from "@/library/foundations/format/format"
import { cn } from "@/library/lib/cn"
import { ConfirmDialog } from "@/library/molecules/confirm-dialog/ConfirmDialog"
import { DatePicker } from "@/library/molecules/date-picker/DatePicker"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Field } from "@/library/molecules/field/Field"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/library/molecules/menu/Menu"
import { Notice } from "@/library/molecules/notice/Notice"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { FormActions } from "@/library/organisms/form-section/FormSection"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"

import type { PortalClientesPreviewContext } from "@/app/project/[projectId]/portal-clientes/actions"
import { BarraAlPieDelContenido } from "@/components/obra/BarraAlPie"
import { MiUnidad } from "@/components/obra/MiUnidad"
import { ImagenDeNovedad } from "@/components/obra/portal-clientes/ImagenDeNovedad"
import { PanelDelCliente, useVistaDelClienteAbierta } from "@/components/obra/portal-clientes/PanelDelCliente"
import { useToast } from "@/components/ui/toast"
import { guardarPortal } from "@/lib/api/portal"
import { AVISO_SIN_SENAL_PARA_GUARDAR, useEnLinea } from "@/lib/api/useEnLinea"
import { invalidateProjectQueries } from "@/lib/project/invalidateProjectQueries"
import { formatDraftDateString, parseDraftDateString } from "@/lib/projects/createProjectDraft"
import {
  PORTAL_MILESTONE_STATUS_LABELS,
  PORTAL_MILESTONE_STATUS_OPTIONS,
  type PortalClientesData,
  type PortalMilestoneItem,
  type PortalMilestoneStatus,
  type PortalNewsItem,
} from "@/lib/projects/portalClientesTypes"
import {
  validatePortalClientesContent,
  type PortalMilestoneFieldErrors,
  type PortalNewsFieldErrors,
} from "@/lib/projects/portalClientesValidation"
import { revokePortalNewsPreview, uploadPortalNewsImage, type PortalNewsImageDraft } from "@/lib/projects/portalNewsPhoto.client"

/**
 * Portal de Clientes (el editor del equipo), con el armado de Configuración: a la izquierda
 * qué se edita (novedades, etapas o clima) y su lista, que se ordena arrastrando; al medio lo
 * elegido. «Ver como cliente» abre al costado la pantalla del cliente en vivo, con los cambios
 * sin guardar, sin dejar de editar (y se recuerda si quedó abierta). Se publica todo junto desde la barra
 * de guardar al pie, la misma de Configuración.
 */

/* ------------------------------------------------------------------ Estado del editor */

type Vista = "novedades" | "etapas" | "clima"

type NovedadEnEdicion = PortalNewsItem & {
  imageDraft: PortalNewsImageDraft | null
  clearedImage: boolean
}

/** Lo que se compara para saber si hay cambios sin guardar. */
type Foto = {
  weatherCity: string
  news: Array<{ id: string; title: string; description: string; sortOrder: number; imageState: string | null }>
  milestones: PortalMilestoneItem[]
}

type BorradoPendiente = { tipo: "novedad" | "hito"; id: string; nombre: string }

/** El texto va encima de la foto: más largo que esto ya no se lee bien en el celular. */
const TEXTO_RECOMENDADO = 280

const aEdicion = (item: PortalNewsItem): NovedadEnEdicion => ({ ...item, imageDraft: null, clearedImage: false })

function fotoDelEditor(weatherCity: string, news: NovedadEnEdicion[], milestones: PortalMilestoneItem[]): Foto {
  return {
    weatherCity,
    news: news.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      sortOrder: item.sortOrder,
      imageState: item.imageDraft
        ? `draft:${item.imageDraft.fileName}:${item.imageDraft.fileSize}`
        : item.clearedImage
          ? null
          : item.imageUrl,
    })),
    milestones,
  }
}

function fotoDeLosDatos(data: PortalClientesData): Foto {
  return {
    weatherCity: data.weatherCity,
    news: data.news.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      sortOrder: item.sortOrder,
      imageState: item.imageUrl,
    })),
    milestones: data.milestones,
  }
}

/** Lo que se edita y se combina si otra persona publicó a la vez. */
type Editable = { weatherCity: string; novedades: NovedadEnEdicion[]; hitos: PortalMilestoneItem[] }

const editableDe = (data: PortalClientesData): Editable => ({
  weatherCity: data.weatherCity,
  novedades: data.news.map(aEdicion),
  hitos: data.milestones,
})

const CAMPOS_DEL_PORTAL: Record<string, string> = {
  weatherCity: "Ciudad del clima",
  title: "Título",
  description: "Texto",
  imageUrl: "Foto",
  imageDraft: "Foto",
  clearedImage: "Foto",
  name: "Nombre",
  estimatedDate: "Fecha estimada",
  status: "Estado",
}
/** El orden se rearma después de combinar: no choca. */
const NO_CHOCAN = new Set(["sortOrder"])

const iguales = (a: Foto, b: Foto) => JSON.stringify(a) === JSON.stringify(b)

/** Saca un campo del mapa de errores; si la fila queda sin errores, la saca entera. */
function sinError<T extends object>(errores: Record<string, T>, id: string, campo: keyof T): Record<string, T> {
  const fila = errores[id]
  if (!fila?.[campo]) return errores
  const siguiente = { ...fila, [campo]: undefined }
  if (!Object.values(siguiente).some(Boolean)) {
    const resto = { ...errores }
    delete resto[id]
    return resto
  }
  return { ...errores, [id]: siguiente }
}

function sinFila<T>(errores: Record<string, T>, id: string): Record<string, T> {
  if (!(id in errores)) return errores
  const resto = { ...errores }
  delete resto[id]
  return resto
}

/** Mueve un elemento y vuelve a numerar el orden. */
function mover<T extends { sortOrder: number }>(lista: T[], desde: number, hasta: number): T[] {
  if (desde < 0 || hasta < 0 || desde >= lista.length || hasta >= lista.length) return lista
  return arrayMove(lista, desde, hasta).map((item, i) => ({ ...item, sortOrder: i }))
}

const fechaCorta = (valor: string | null) => {
  const fecha = valor ? parseDraftDateString(valor) : null
  return fecha ? formatDate(fecha, "compact") : null
}

const PUNTO_DEL_ESTADO: Record<PortalMilestoneStatus, string> = {
  completed: "bg-fn-ok-solid",
  in_progress: "bg-fn-info-solid",
  not_started: "border border-line-strong bg-canvas-raised",
}

/* ------------------------------------------------------------------ Pantalla */

export type PortalClientesProps = {
  /** De qué versión del portal parte esta edición (se manda al publicar). */
  portalVersion?: number
  /** Otra persona publicó antes: trae lo último (descarta lo de acá). */
  alVerLoUltimo?: () => void
  projectId: string
  initialData: PortalClientesData
  previewContext: PortalClientesPreviewContext
  aviso?: string | null
}

/**
 * Si llegan datos nuevos del servidor (otro dispositivo, después de guardar), el editor
 * arranca de cero con ellos: la clave cambia y React lo vuelve a montar.
 */
export function PortalClientes(props: PortalClientesProps) {
  const { projectId, initialData } = props
  const clave = useMemo(
    () =>
      JSON.stringify({
        projectId,
        version: props.portalVersion,
        weatherCity: initialData.weatherCity,
        news: initialData.news,
        milestones: initialData.milestones,
      }),
    [projectId, initialData, props.portalVersion],
  )
  return <EditorDelPortal key={clave} {...props} />
}

function EditorDelPortal({
  projectId,
  initialData,
  previewContext,
  aviso,
  portalVersion,
  alVerLoUltimo,
}: PortalClientesProps) {
  const toast = useToast()
  // Versión de la que parte esta edición: si otra persona publicó en el medio, no se pisa.
  const versionRef = useRef(portalVersion)
  const [choque, setChoque] = useState(false)
  // Lo que había al empezar a editar (o al último publicado): la referencia para combinar.
  const [base, setBase] = useState<Editable>(() => editableDe(initialData))
  const [choques, setChoques] = useState<Choque[]>([])
  const [combinado, setCombinado] = useState(false)
  const combinacion = useRef<{ mio: Editable; suyo: Editable; data: PortalClientesData; version?: number } | null>(null)
  const queryClient = useQueryClient()
  const enLinea = useEnLinea()

  const [vista, setVista] = useState<Vista>("novedades")
  const [novedadElegida, setNovedadElegida] = useState<string | null>(null)
  const [hitoElegido, setHitoElegido] = useState<string | null>(null)
  const [verComoCliente, setVerComoCliente] = useVistaDelClienteAbierta()

  const [weatherCity, setWeatherCity] = useState(initialData.weatherCity)
  const [novedades, setNovedades] = useState<NovedadEnEdicion[]>(() => initialData.news.map(aEdicion))
  const [hitos, setHitos] = useState<PortalMilestoneItem[]>(() => initialData.milestones)
  const [novedadesQuitadas, setNovedadesQuitadas] = useState<string[]>([])
  const [hitosQuitados, setHitosQuitados] = useState<string[]>([])
  const [guardado, setGuardado] = useState<Foto>(() => fotoDeLosDatos(initialData))
  const [guardando, setGuardando] = useState(false)
  const [errorAlGuardar, setErrorAlGuardar] = useState<string | null>(null)
  const [erroresNovedades, setErroresNovedades] = useState<Record<string, PortalNewsFieldErrors>>({})
  const [erroresHitos, setErroresHitos] = useState<Record<string, PortalMilestoneFieldErrors>>({})
  const [descartando, setDescartando] = useState(false)
  const [borrando, setBorrando] = useState<BorradoPendiente | null>(null)

  const hayCambios = useMemo(
    () => !iguales(fotoDelEditor(weatherCity, novedades, hitos), guardado),
    [weatherCity, novedades, hitos, guardado],
  )

  // Lo que se está editando queda en el dispositivo hasta publicar o descartar (lib/borradores.ts):
  // ir a otra pantalla, recargar o que lleguen cambios de otra persona no lo pierde.
  const { user } = useAuth()
  const valorDelBorrador = useMemo(
    () => ({ weatherCity, novedades, hitos, novedadesQuitadas, hitosQuitados, base }),
    [weatherCity, novedades, hitos, novedadesQuitadas, hitosQuitados, base],
  )
  // Quién más tiene cambios sin publicar acá ahora mismo (canal en vivo de la obra).
  const otrosEditando = useOtrosEditando("portal", user?.id ?? "", hayCambios)
  const borrador = useBorrador({
    userId: user?.id ?? "",
    pantalla: "portal",
    obra: projectId,
    valor: valorDelBorrador,
    sucio: hayCambios,
    obtenerVersion: () => versionRef.current,
    alRecuperar: ({ valor, version }) => {
      setWeatherCity(valor.weatherCity)
      setNovedades(valor.novedades)
      setHitos(valor.hitos)
      setNovedadesQuitadas(valor.novedadesQuitadas)
      setHitosQuitados(valor.hitosQuitados)
      if (valor.base) setBase(valor.base)
      // Se publica contra la versión de la que partió: si otra persona publicó mientras tanto, se avisa.
      if (version !== undefined) versionRef.current = version
    },
  })

  // Sin elección (o si se borró la elegida) queda la primera.
  const novedad = novedades.find((item) => item.id === novedadElegida) ?? novedades[0] ?? null
  const hito = hitos.find((item) => item.id === hitoElegido) ?? hitos[0] ?? null
  const indiceNovedad = novedad ? novedades.indexOf(novedad) : -1
  const indiceHito = hito ? hitos.indexOf(hito) : -1

  // Al salir de la pantalla se liberan las vistas previas de las imágenes sin guardar.
  const ultimasNovedades = useRef<NovedadEnEdicion[]>([])
  useEffect(() => {
    ultimasNovedades.current = novedades
  }, [novedades])
  useEffect(() => {
    const ultimas = ultimasNovedades
    return () => {
      for (const item of ultimas.current) revokePortalNewsPreview(item.imageDraft)
    }
  }, [])

  const cambiarNovedad = (id: string, cambio: Partial<NovedadEnEdicion>) =>
    setNovedades((actuales) => actuales.map((item) => (item.id === id ? { ...item, ...cambio } : item)))
  const cambiarHito = (id: string, cambio: Partial<PortalMilestoneItem>) =>
    setHitos((actuales) => actuales.map((item) => (item.id === id ? { ...item, ...cambio } : item)))

  const agregarNovedad = () => {
    const id = crypto.randomUUID()
    setNovedades((actuales) => [
      ...actuales,
      { id, title: "", description: "", imageUrl: null, sortOrder: actuales.length, imageDraft: null, clearedImage: false },
    ])
    setVista("novedades")
    setNovedadElegida(id)
  }

  const agregarHito = () => {
    const id = crypto.randomUUID()
    setHitos((actuales) => [
      ...actuales,
      { id, name: "", description: "", estimatedDate: null, status: "not_started", sortOrder: actuales.length },
    ])
    setVista("etapas")
    setHitoElegido(id)
  }

  const borrar = ({ tipo, id }: BorradoPendiente) => {
    if (tipo === "novedad") {
      revokePortalNewsPreview(novedades.find((item) => item.id === id)?.imageDraft ?? null)
      setNovedades((actuales) => actuales.filter((item) => item.id !== id).map((item, i) => ({ ...item, sortOrder: i })))
      setNovedadesQuitadas((actuales) => (actuales.includes(id) ? actuales : [...actuales, id]))
      setErroresNovedades((actuales) => sinFila(actuales, id))
    } else {
      setHitos((actuales) => actuales.filter((item) => item.id !== id).map((item, i) => ({ ...item, sortOrder: i })))
      setHitosQuitados((actuales) => (actuales.includes(id) ? actuales : [...actuales, id]))
      setErroresHitos((actuales) => sinFila(actuales, id))
    }
  }

  /** Vuelve a lo guardado (o a lo que devolvió el servidor al guardar). */
  const volverA = (foto: Foto) => {
    for (const item of novedades) revokePortalNewsPreview(item.imageDraft)
    setWeatherCity(foto.weatherCity)
    setNovedades(
      foto.news.map((item) => ({
        id: item.id,
        title: item.title,
        description: item.description,
        imageUrl: item.imageState,
        sortOrder: item.sortOrder,
        imageDraft: null,
        clearedImage: false,
      })),
    )
    setHitos(foto.milestones)
    setNovedadesQuitadas([])
    setHitosQuitados([])
    setGuardado(foto)
    setErrorAlGuardar(null)
    setErroresNovedades({})
    setErroresHitos({})
  }

  /** Lleva a la primera cosa con errores, para que se vea qué falta. */
  const mostrarPrimerError = (
    deNovedades: Record<string, PortalNewsFieldErrors>,
    deHitos: Record<string, PortalMilestoneFieldErrors>,
  ) => {
    const novedadConError = novedades.find((item) => deNovedades[item.id])
    if (novedadConError) {
      setVista("novedades")
      setNovedadElegida(novedadConError.id)
      return
    }
    const hitoConError = hitos.find((item) => deHitos[item.id])
    if (hitoConError) {
      setVista("etapas")
      setHitoElegido(hitoConError.id)
    }
  }

  /** Deja el editor sobre lo último publicado (por cualquiera), con `valor` encima si se combinó. */
  const adoptar = (data: PortalClientesData, version: number | undefined, valor?: Editable) => {
    const suyo = editableDe(data)
    const quedar = valor ?? suyo
    const ordenar = <T extends { sortOrder: number }>(lista: T[]) => lista.map((item, i) => ({ ...item, sortOrder: i }))
    if (!valor) for (const item of novedades) revokePortalNewsPreview(item.imageDraft)
    setWeatherCity(quedar.weatherCity)
    setNovedades(ordenar(quedar.novedades))
    setHitos(ordenar(quedar.hitos))
    // Lo que está publicado y ya no queda, se borra al publicar.
    setNovedadesQuitadas(suyo.novedades.filter((n) => !quedar.novedades.some((q) => q.id === n.id)).map((n) => n.id))
    setHitosQuitados(suyo.hitos.filter((h) => !quedar.hitos.some((q) => q.id === h.id)).map((h) => h.id))
    setGuardado(fotoDeLosDatos(data))
    setBase(suyo)
    versionRef.current = version ?? versionRef.current
    setErrorAlGuardar(null)
    setErroresNovedades({})
    setErroresHitos({})
  }

  /** Otra persona publicó mientras se editaba: se combina lo de acá con lo último. */
  const combinarConLoUltimo = async () => {
    const ultimo = await leerPortal(projectId).catch(() => null)
    if (!ultimo) {
      setErrorAlGuardar("Otra persona publicó cambios mientras editabas y no pudimos traerlos. Probá de nuevo.")
      return
    }
    const mio: Editable = { weatherCity, novedades, hitos }
    const suyo = editableDe(ultimo.data)
    combinacion.current = { mio, suyo, data: ultimo.data, version: ultimo.portalVersion }
    const resultado = combinar(base, mio, suyo, { campos: CAMPOS_DEL_PORTAL, ignorar: NO_CHOCAN })
    if (resultado.choques.length > 0) {
      setChoques(resultado.choques)
      return
    }
    terminarCombinacion(resultado.valor)
  }

  const terminarCombinacion = (valor: Editable) => {
    const c = combinacion.current
    if (!c) return
    adoptar(c.data, c.version, valor)
    combinacion.current = null
    setChoques([])
    setCombinado(true)
  }

  const guardar = async () => {
    if (!enLinea || guardando) return
    setGuardando(true)
    setErrorAlGuardar(null)

    const estadoDeImagenes = Object.fromEntries(
      novedades.map((item) => [item.id, { hasImageDraft: Boolean(item.imageDraft), clearedImage: item.clearedImage }]),
    )
    const novedadesAGuardar = novedades.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      imageUrl: item.clearedImage ? null : item.imageUrl,
      sortOrder: item.sortOrder,
    }))

    const validacion = validatePortalClientesContent(novedadesAGuardar, hitos, estadoDeImagenes)
    if (!validacion.ok) {
      setGuardando(false)
      setErroresNovedades(validacion.newsErrors)
      setErroresHitos(validacion.milestoneErrors)
      setErrorAlGuardar(validacion.error)
      mostrarPrimerError(validacion.newsErrors, validacion.milestoneErrors)
      return
    }
    setErroresNovedades({})
    setErroresHitos({})

    // Las imágenes nuevas se suben recién ahora, una por una.
    for (let i = 0; i < novedades.length; i += 1) {
      const item = novedades[i]
      if (!item.imageDraft) continue
      const subida = await uploadPortalNewsImage(projectId, item.id, item.imageDraft.file)
      if (!subida.ok) {
        setGuardando(false)
        setErroresNovedades({ [item.id]: { image: subida.error } })
        setErrorAlGuardar(subida.error)
        setVista("novedades")
        setNovedadElegida(item.id)
        toast.error(subida.error)
        return
      }
      novedadesAGuardar[i] = { ...novedadesAGuardar[i], imageUrl: subida.publicUrl }
    }

    const resultado = await guardarPortal({
      projectId,
      weatherCity,
      news: novedadesAGuardar,
      milestones: hitos,
      removedNewsIds: novedadesQuitadas,
      removedMilestoneIds: hitosQuitados,
      version: versionRef.current,
    })
    setGuardando(false)

    if (!resultado.ok) {
      if (resultado.versionCambiada) {
        void combinarConLoUltimo()
        return
      }
      setErrorAlGuardar(resultado.error)
      setChoque(false)
      return
    }
    versionRef.current = resultado.version ?? versionRef.current
    setChoque(false)
    setCombinado(false)
    setBase(editableDe(resultado.data))

    volverA(fotoDeLosDatos(resultado.data))
    void invalidateProjectQueries(queryClient, projectId)
    toast.success("Listo: tus clientes ya ven los cambios.")
  }

  const datosDeLaVistaPrevia = useMemo(
    () => ({
      weatherCity,
      news: novedades.map((item) => ({
        id: item.id,
        title: item.title,
        description: item.description,
        sortOrder: item.sortOrder,
        imageUrl: item.clearedImage ? null : (item.imageDraft?.previewUrl ?? item.imageUrl),
      })),
      milestones: hitos,
      projectName: previewContext.projectName,
      projectLocation: "",
      projectEndDate: previewContext.projectEndDate,
      weather: previewContext.weather,
      units: previewContext.units,
    }),
    [weatherCity, novedades, hitos, previewContext],
  )

  const vistaPrevia = (
    <MiUnidad
      projectId={projectId}
      data={datosDeLaVistaPrevia}
      greetingName={previewContext.greetingName}
      novedadVisible={vista === "novedades" && indiceNovedad >= 0 ? indiceNovedad : undefined}
      hitoResaltado={vista === "etapas" ? hito?.id : undefined}
    />
  )

  const terminadas = hitos.filter((item) => item.status === "completed").length
  const conErrorNovedad = (id: string) => Boolean(erroresNovedades[id])
  const conErrorHito = (id: string) => Boolean(erroresHitos[id])
  const avisoDePagina = aviso && aviso !== AVISO_SIN_SENAL_PARA_GUARDAR ? aviso : null

  return (
    <>
      <div className="@container flex w-full flex-col gap-group sm:gap-block">
        <PageHeader
          title="Portal de clientes"
          description="Lo que ven tus clientes en Mi unidad: las novedades, las etapas de la obra y el clima."
          actions={
            <Button
              variant="outline"
              aria-pressed={verComoCliente}
              onClick={() => setVerComoCliente(!verComoCliente)}
            >
              <Icon icon={Smartphone} /> {verComoCliente ? "Ocultar vista del cliente" : "Ver como cliente"}
            </Button>
          }
        />

        {!enLinea ? <Notice tone="caution">{AVISO_SIN_SENAL_PARA_GUARDAR}</Notice> : null}
        {otrosEditando.length > 0 ? (
          <Notice tone="info" title={`${nombresJuntos(otrosEditando)} también ${otrosEditando.length === 1 ? "está" : "están"} editando el portal.`}>
            Si los dos publican, los cambios se combinan; solo te vamos a preguntar si tocaron lo mismo.
          </Notice>
        ) : null}
        {borrador.recuperado ? (
          <Notice
            tone="info"
            title={`Tenés cambios sin publicar de ${borrador.recuperado.hace}.`}
            action={
              <span className="flex gap-related">
                <Button variant="ghost" size="compact" onClick={() => setDescartando(true)}>
                  Descartar
                </Button>
                <Button variant="outline" size="compact" disabled={!enLinea || guardando} onClick={() => void guardar()}>
                  Publicar
                </Button>
              </span>
            }
          >
            Quedaron guardados en este dispositivo. Tus clientes los ven cuando los publiques.
          </Notice>
        ) : null}
        {avisoDePagina ? (
          <p role="status" className="rounded-control bg-canvas-sunken px-group py-snug text-meta text-ink-muted">
            {avisoDePagina}
          </p>
        ) : null}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-block @3xl:grid-cols-[15rem_minmax(0,1fr)]">
          {/* Izquierda: qué se edita y su lista. */}
          <aside className="flex min-w-0 flex-col gap-group">
            <Segmented
              label="Qué editás"
              size="compact"
              value={vista}
              onValueChange={(valor) => setVista(valor as Vista)}
              options={[
                { value: "novedades", label: "Novedades" },
                { value: "etapas", label: "Etapas" },
                { value: "clima", label: "Clima" },
              ]}
              className="w-full [&>button]:flex-1"
            />

            {vista === "novedades" ? (
              <ListaOrdenable
                etiqueta="Novedades del portal"
                items={novedades}
                elegido={novedad?.id ?? null}
                alElegir={setNovedadElegida}
                alOrdenar={(desde, hasta) => setNovedades((actuales) => mover(actuales, desde, hasta))}
                alAgregar={agregarNovedad}
                textoAgregar="Nueva novedad"
                nombre={(item) => item.title.trim() || "Novedad sin título"}
                inicio={(item) => <Miniatura url={item.clearedImage ? null : (item.imageDraft?.previewUrl ?? item.imageUrl)} />}
                conError={conErrorNovedad}
              />
            ) : null}

            {vista === "etapas" ? (
              <ListaOrdenable
                etiqueta="Etapas de la obra"
                items={hitos}
                elegido={hito?.id ?? null}
                alElegir={setHitoElegido}
                alOrdenar={(desde, hasta) => setHitos((actuales) => mover(actuales, desde, hasta))}
                alAgregar={agregarHito}
                textoAgregar="Nueva etapa"
                nombre={(item) => item.name.trim() || "Etapa sin nombre"}
                inicio={(item) => (
                  <span className={cn("size-2.5 shrink-0 rounded-full", PUNTO_DEL_ESTADO[item.status])}>
                    <span className="sr-only">{PORTAL_MILESTONE_STATUS_LABELS[item.status]}: </span>
                  </span>
                )}
                fin={(item) => fechaCorta(item.estimatedDate)}
                conError={conErrorHito}
              />
            ) : null}

            {/* Totales: lo que hay publicado de un vistazo. */}
            <div className="hidden flex-col gap-related border-t border-line pt-group @3xl:flex">
              <p className="text-meta text-ink-muted">
                {novedades.length === 1 ? "1 novedad" : `${novedades.length} novedades`} ·{" "}
                {hitos.length === 1 ? "1 etapa" : `${hitos.length} etapas`}
              </p>
              {hitos.length > 0 ? (
                <div className="flex items-center gap-snug">
                  <Progress
                    value={(terminadas / hitos.length) * 100}
                    label="Etapas terminadas"
                    tone="ok"
                    size="thin"
                    className="flex-1"
                  />
                  <span className="shrink-0 text-meta tabular-nums text-ink-muted">
                    {terminadas} de {hitos.length} terminadas
                  </span>
                </div>
              ) : null}
            </div>
          </aside>

          {/* Al medio: lo elegido. */}
          <section aria-label="Edición" className="flex min-w-0 flex-col gap-block">
            {vista === "novedades" ? (
              novedad ? (
                <>
                  <Encabezado
                    titulo={novedad.title.trim() || "Novedad sin título"}
                    contador={`${indiceNovedad + 1} de ${novedades.length}`}
                    acciones={
                      <AccionesDelElemento
                        nombre={novedad.title.trim() || "la novedad"}
                        puedeSubir={indiceNovedad > 0}
                        puedeBajar={indiceNovedad < novedades.length - 1}
                        alSubir={() => setNovedades((actuales) => mover(actuales, indiceNovedad, indiceNovedad - 1))}
                        alBajar={() => setNovedades((actuales) => mover(actuales, indiceNovedad, indiceNovedad + 1))}
                        alEliminar={() => setBorrando({ tipo: "novedad", id: novedad.id, nombre: novedad.title })}
                        textoEliminar="Eliminar novedad"
                      />
                    }
                  />
                  <div className="grid max-w-2xl content-start gap-group">
                    <ImagenDeNovedad
                      borrador={novedad.imageDraft}
                      imagenGuardada={novedad.clearedImage ? null : novedad.imageUrl}
                      error={erroresNovedades[novedad.id]?.image}
                      alElegir={(borrador) => {
                        setErroresNovedades((actuales) => sinError(actuales, novedad.id, "image"))
                        cambiarNovedad(novedad.id, { imageDraft: borrador, clearedImage: false })
                      }}
                      alQuitar={() => {
                        setErroresNovedades((actuales) => sinError(actuales, novedad.id, "image"))
                        cambiarNovedad(novedad.id, { imageDraft: null, imageUrl: null, clearedImage: true })
                      }}
                    />
                    <Field label="Título" required error={erroresNovedades[novedad.id]?.title}>
                      <Input
                        value={novedad.title}
                        placeholder="Terminamos la losa del piso 4"
                        onChange={(event) => {
                          setErroresNovedades((actuales) => sinError(actuales, novedad.id, "title"))
                          cambiarNovedad(novedad.id, { title: event.target.value })
                        }}
                      />
                    </Field>
                    <Field
                      label="Texto"
                      required
                      error={erroresNovedades[novedad.id]?.description}
                      description={<ContadorDeTexto largo={novedad.description.length} />}
                    >
                      <Textarea
                        rows={4}
                        value={novedad.description}
                        placeholder="Contales qué pasó y qué sigue."
                        onChange={(event) => {
                          setErroresNovedades((actuales) => sinError(actuales, novedad.id, "description"))
                          cambiarNovedad(novedad.id, { description: event.target.value })
                        }}
                      />
                    </Field>
                  </div>
                </>
              ) : (
                <EmptyState
                  icon={Newspaper}
                  title="Todavía no publicaste novedades"
                  description="Contales a tus clientes cómo avanza la obra, con una foto y un par de líneas."
                  action={
                    <Button onClick={agregarNovedad}>
                      <Icon icon={Plus} /> Crear la primera
                    </Button>
                  }
                  className="rounded-surface border border-dashed border-line py-stage"
                />
              )
            ) : null}

            {vista === "etapas" ? (
              hito ? (
                <>
                  <Encabezado
                    titulo={hito.name.trim() || "Etapa sin nombre"}
                    contador={`${indiceHito + 1} de ${hitos.length}`}
                    acciones={
                      <AccionesDelElemento
                        nombre={hito.name.trim() || "la etapa"}
                        puedeSubir={indiceHito > 0}
                        puedeBajar={indiceHito < hitos.length - 1}
                        alSubir={() => setHitos((actuales) => mover(actuales, indiceHito, indiceHito - 1))}
                        alBajar={() => setHitos((actuales) => mover(actuales, indiceHito, indiceHito + 1))}
                        alEliminar={() => setBorrando({ tipo: "hito", id: hito.id, nombre: hito.name })}
                        textoEliminar="Eliminar etapa"
                      />
                    }
                  />
                  <EtapaEditable
                    key={hito.id}
                    hito={hito}
                    errores={erroresHitos[hito.id]}
                    alCambiar={(cambio) => cambiarHito(hito.id, cambio)}
                    alQuitarError={(campo) => setErroresHitos((actuales) => sinError(actuales, hito.id, campo))}
                  />
                </>
              ) : (
                <EmptyState
                  icon={Flag}
                  title="Todavía no hay etapas"
                  description="Armá las etapas de la obra (fundaciones, estructura, terminaciones…) para que tus clientes vean en qué punto está."
                  action={
                    <Button onClick={agregarHito}>
                      <Icon icon={Plus} /> Crear la primera
                    </Button>
                  }
                  className="rounded-surface border border-dashed border-line py-stage"
                />
              )
            ) : null}

            {vista === "clima" ? (
              <>
                <Encabezado titulo="Clima" />
                <div className="grid max-w-md content-start gap-group">
                  <Field
                    label="Ciudad"
                    description="Tus clientes ven el clima de hoy de esta ciudad arriba, al lado del saludo."
                  >
                    <Input
                      value={weatherCity}
                      placeholder="Buenos Aires"
                      onChange={(event) => setWeatherCity(event.target.value)}
                    />
                  </Field>
                  {previewContext.weather ? (
                    <p className="flex items-center gap-related text-meta text-ink-muted">
                      <Icon icon={CloudSun} size="xs" /> Ahora: {previewContext.weather.temperatureC}° en{" "}
                      {previewContext.weather.city}, {previewContext.weather.description.toLowerCase()}.
                    </p>
                  ) : null}
                </div>
              </>
            ) : null}
          </section>

        </div>
      </div>

      <BarraAlPieDelContenido>
        <FormActions
          dirty={hayCambios}
          saving={guardando}
          saveDisabled={!enLinea}
          saveLabel="Publicar cambios"
          status={
            errorAlGuardar ? (
              <span className="flex flex-wrap items-center gap-related text-fn-danger">
                <Icon icon={CircleAlert} size="xs" /> {errorAlGuardar}
                {choque && alVerLoUltimo ? (
                  <Button
                    variant="outline"
                    size="compact"
                    onClick={() => {
                      borrador.olvidar()
                      alVerLoUltimo()
                    }}
                  >
                    Ver lo último
                  </Button>
                ) : null}
              </span>
            ) : combinado && hayCambios ? (
              <span className="flex items-start gap-related">
                <Icon icon={GitMerge} size="xs" className="mt-px" /> Sumamos lo que publicó otra persona a tus
                cambios. Revisá y publicá.
              </span>
            ) : !enLinea && hayCambios ? (
              <span className="flex items-start gap-related">
                <Icon icon={WifiOff} size="xs" className="mt-px" /> Sin señal: publicás cuando vuelva.
              </span>
            ) : hayCambios ? (
              "Tus clientes van a ver los cambios cuando los publiques."
            ) : (
              "Todo publicado."
            )
          }
          onDiscard={() => setDescartando(true)}
          onSave={() => void guardar()}
          // Mismo alto que el bloque del usuario al pie del menú: las dos líneas coinciden.
          className="static min-h-17.5 px-(--layout-margin)"
        />
      </BarraAlPieDelContenido>

      <PanelDelCliente
        abierto={verComoCliente}
        alCerrar={() => setVerComoCliente(false)}
        seccion={vista}
        sinPublicar={hayCambios}
      >
        {vistaPrevia}
      </PanelDelCliente>

      <ChoquesDeCambios
        choques={choques}
        alConfirmar={(elecciones) => {
          const c = combinacion.current
          if (!c) return
          terminarCombinacion(
            combinar(base, c.mio, c.suyo, { campos: CAMPOS_DEL_PORTAL, ignorar: NO_CHOCAN, elecciones }).valor,
          )
        }}
        alQuedarmeConLoUltimo={() => {
          const c = combinacion.current
          setChoques([])
          combinacion.current = null
          if (c) adoptar(c.data, c.version)
        }}
        alCerrar={() => {
          setChoques([])
          combinacion.current = null
        }}
      />

      <ConfirmDialog
        open={borrando !== null}
        onOpenChange={(abierto) => (abierto ? null : setBorrando(null))}
        title={borrando?.tipo === "hito" ? "¿Eliminar la etapa?" : "¿Eliminar la novedad?"}
        description={
          borrando
            ? `${borrando.nombre.trim() ? `«${borrando.nombre.trim()}»` : borrando.tipo === "hito" ? "La etapa sin nombre" : "La novedad sin título"} deja de verse en el portal cuando publiques los cambios.`
            : ""
        }
        confirmLabel="Eliminar"
        tone="danger"
        onConfirm={() => {
          if (borrando) borrar(borrando)
          setBorrando(null)
        }}
      />
      <ConfirmDialog
        open={descartando}
        onOpenChange={setDescartando}
        title="¿Descartar los cambios?"
        description="Se pierden los cambios que no publicaste en el portal de clientes."
        confirmLabel="Descartar cambios"
        cancelLabel="Seguir editando"
        tone="danger"
        onConfirm={() => {
          volverA(guardado)
          setDescartando(false)
        }}
      />
    </>
  )
}

/* ------------------------------------------------------------------ Piezas */

/** Encabezado del panel del medio: misma altura y línea que en Configuración. */
function Encabezado({ titulo, contador, acciones }: { titulo: string; contador?: string; acciones?: ReactNode }) {
  return (
    <header className="flex box-content h-control items-center gap-snug border-b border-line pb-snug">
      <h3 className="min-w-0 truncate text-heading">{titulo}</h3>
      {contador ? <span className="shrink-0 font-ui text-meta tabular-nums text-ink-muted">{contador}</span> : null}
      {acciones ? <div className="ml-auto shrink-0">{acciones}</div> : null}
    </header>
  )
}

/** El «⋯»: mover (sirve en el celular, donde no hay agarre) y eliminar. */
function AccionesDelElemento({
  nombre,
  puedeSubir,
  puedeBajar,
  alSubir,
  alBajar,
  alEliminar,
  textoEliminar,
}: {
  nombre: string
  puedeSubir: boolean
  puedeBajar: boolean
  alSubir: () => void
  alBajar: () => void
  alEliminar: () => void
  textoEliminar: string
}) {
  return (
    <Menu>
      <MenuTrigger asChild>
        <IconButton icon={MoreHorizontal} label={`Más acciones de ${nombre}`} variant="ghost" />
      </MenuTrigger>
      <MenuContent>
        <MenuItem icon={ArrowUp} disabled={!puedeSubir} onSelect={alSubir}>
          Mover antes
        </MenuItem>
        <MenuItem icon={ArrowDown} disabled={!puedeBajar} onSelect={alBajar}>
          Mover después
        </MenuItem>
        <MenuSeparator />
        <MenuItem icon={Trash2} tone="danger" onSelect={alEliminar}>
          {textoEliminar}
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}

function ContadorDeTexto({ largo }: { largo: number }) {
  const largoDeMas = largo > TEXTO_RECOMENDADO
  return (
    <span className="flex justify-between gap-snug">
      <span>Va sobre la foto: mejor corto, dos o tres líneas.</span>
      <span className={cn("shrink-0 tabular-nums", largoDeMas && "text-fn-caution")}>
        {largo}/{TEXTO_RECOMENDADO}
      </span>
    </span>
  )
}

function Miniatura({ url }: { url: string | null }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- vista previa local o del almacenamiento
    <img src={url} alt="" className="size-8 shrink-0 rounded-compact object-cover" />
  ) : (
    <span className="grid size-8 shrink-0 place-items-center rounded-compact bg-canvas-sunken text-ink-subtle">
      <Icon icon={ImageIcon} size="xs" />
    </span>
  )
}

/** Una etapa. Va aparte para que la fecha (Date) sea la misma mientras no cambie el texto guardado. */
function EtapaEditable({
  hito,
  errores,
  alCambiar,
  alQuitarError,
}: {
  hito: PortalMilestoneItem
  errores?: PortalMilestoneFieldErrors
  alCambiar: (cambio: Partial<PortalMilestoneItem>) => void
  alQuitarError: (campo: keyof PortalMilestoneFieldErrors) => void
}) {
  const fecha = useMemo(() => parseDraftDateString(hito.estimatedDate ?? ""), [hito.estimatedDate])

  return (
    <div className="grid max-w-2xl content-start gap-group">
      <Field label="Nombre" required error={errores?.name}>
        <Input
          value={hito.name}
          placeholder="Estructura"
          onChange={(event) => {
            alQuitarError("name")
            alCambiar({ name: event.target.value })
          }}
        />
      </Field>
      <div className="grid gap-group sm:grid-cols-[12rem_minmax(0,1fr)]">
        <Field label="Fecha estimada" required error={errores?.estimatedDate}>
          <DatePicker
            value={fecha}
            onChange={(elegida) => {
              alQuitarError("estimatedDate")
              alCambiar({ estimatedDate: formatDraftDateString(elegida) || null })
            }}
          />
        </Field>
        <Field label="Estado" error={errores?.status}>
          <Segmented
            label={`Estado de ${hito.name.trim() || "la etapa"}`}
            value={hito.status}
            onValueChange={(estado) => {
              alQuitarError("status")
              alCambiar({ status: estado as PortalMilestoneStatus })
            }}
            options={PORTAL_MILESTONE_STATUS_OPTIONS.map((value) => ({ value, label: PORTAL_MILESTONE_STATUS_LABELS[value] }))}
            className="w-full [&>button]:flex-1"
          />
        </Field>
      </div>
      <Field label="Descripción" optional description="Una línea que aparece debajo del nombre.">
        <Textarea
          rows={2}
          value={hito.description}
          placeholder="Hormigonado de losas y columnas."
          onChange={(event) => alCambiar({ description: event.target.value })}
        />
      </Field>
    </div>
  )
}

/**
 * Lista de la columna izquierda: se elige con un clic y se ordena arrastrando el agarre (o con
 * el teclado: espacio, flechas y espacio). En lugares angostos pasa a ser una fila que se
 * desliza de costado, sin agarre (ahí se mueve desde el «⋯»).
 */
function ListaOrdenable<T extends { id: string }>({
  etiqueta,
  items,
  elegido,
  alElegir,
  alOrdenar,
  alAgregar,
  textoAgregar,
  nombre,
  inicio,
  fin,
  conError,
}: {
  etiqueta: string
  items: T[]
  elegido: string | null
  alElegir: (id: string) => void
  alOrdenar: (desde: number, hasta: number) => void
  alAgregar: () => void
  textoAgregar: string
  nombre: (item: T) => string
  inicio: (item: T) => ReactNode
  fin?: (item: T) => ReactNode
  conError: (id: string) => boolean
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const alSoltar = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    alOrdenar(
      items.findIndex((item) => item.id === active.id),
      items.findIndex((item) => item.id === over.id),
    )
  }

  return (
    <nav aria-label={etiqueta} className="flex min-w-0 flex-col gap-compact">
      {items.length > 0 ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={alSoltar}>
          <SortableContext items={items.map((item) => item.id)} strategy={rectSortingStrategy}>
            <ol className="flex gap-compact overflow-x-auto pb-related @3xl:flex-col @3xl:overflow-visible @3xl:pb-0">
              {items.map((item) => (
                <ElementoOrdenable
                  key={item.id}
                  id={item.id}
                  nombre={nombre(item)}
                  inicio={inicio(item)}
                  fin={fin?.(item)}
                  elegido={item.id === elegido}
                  conError={conError(item.id)}
                  alElegir={() => alElegir(item.id)}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      ) : null}
      <button
        type="button"
        onClick={alAgregar}
        className="focus-ring motion-color flex h-control-compact shrink-0 cursor-pointer items-center justify-center gap-compact rounded-control border border-dashed border-line-strong px-snug text-label text-ink-muted hover:border-action hover:text-action-text"
      >
        <Icon icon={Plus} size="sm" /> {textoAgregar}
      </button>
    </nav>
  )
}

function ElementoOrdenable({
  id,
  nombre,
  inicio,
  fin,
  elegido,
  conError,
  alElegir,
}: {
  id: string
  nombre: string
  inicio: ReactNode
  fin?: ReactNode
  elegido: boolean
  conError: boolean
  alElegir: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "relative flex max-w-60 shrink-0 items-center rounded-control border motion-color @3xl:max-w-none",
        elegido ? "border-action bg-action-soft" : "border-line bg-canvas-raised hover:border-line-strong",
        isDragging && "z-10 shadow-overlay",
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Mover ${nombre}. Con el teclado: espacio para tomarlo, flechas para moverlo y espacio para soltarlo.`}
        className="focus-ring hidden h-full w-7 shrink-0 cursor-grab touch-none place-items-center self-stretch rounded-l-control text-ink-subtle hover:text-ink active:cursor-grabbing @3xl:grid"
      >
        <Icon icon={GripVertical} size="sm" />
      </button>
      <button
        type="button"
        onClick={alElegir}
        aria-current={elegido ? "true" : undefined}
        className="focus-ring flex min-w-0 flex-1 cursor-pointer items-center gap-snug rounded-control py-related pr-snug pl-related text-left @3xl:pl-0"
      >
        {inicio}
        <span className={cn("min-w-0 flex-1 truncate text-body", elegido ? "text-action-text" : "text-ink")}>
          {nombre}
        </span>
        {fin ? <span className="shrink-0 text-meta tabular-nums text-ink-muted">{fin}</span> : null}
        {conError ? (
          <span className="size-2 shrink-0 rounded-full bg-fn-danger-solid">
            <span className="sr-only">, tiene algo para corregir</span>
          </span>
        ) : null}
      </button>
    </li>
  )
}

/* ------------------------------------------------------------------ Carga y error */

/** Portal de Clientes mientras carga: el mismo armado de columnas. */
export function PortalClientesCargando() {
  return (
    <div role="status" aria-busy className="@container flex w-full flex-col gap-group sm:gap-block">
      <span className="sr-only">Cargando el portal de clientes…</span>
      <div className="flex flex-col gap-compact">
        <Skeleton className="h-8 w-[min(100%,260px)]" />
        <Skeleton className="h-4 w-[min(100%,420px)]" />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-block @3xl:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-compact">
          <Skeleton className="h-9" />
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-11" />
          ))}
        </div>
        <div className="flex flex-col gap-group">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="aspect-video max-w-2xl" />
          <Skeleton className="h-14 max-w-2xl" />
          <Skeleton className="h-24 max-w-2xl" />
        </div>
      </div>
    </div>
  )
}

export function PortalClientesError({ reintentar }: { reintentar: () => void }) {
  return (
    <EmptyState
      icon={AlertTriangle}
      title="No pudimos cargar el portal de clientes"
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
