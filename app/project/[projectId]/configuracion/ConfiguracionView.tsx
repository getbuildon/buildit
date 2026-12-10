"use client"

import { nombresJuntos, useOtrosEditando } from "@/lib/api/canal"
import { CampoDeDireccion } from "@/components/CampoDeDireccion"
import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { CircleAlert, GitMerge, WifiOff } from "lucide-react"
import { useToast } from "@/components/ui/toast"
import { useAuth } from "@/context/AuthContextSupabase"
import { useBorrador } from "@/lib/borradores"
import { combinar, type Choque, type Lado } from "@/lib/combinarCambios"
import { ChoquesDeCambios } from "@/components/obra/ChoquesDeCambios"
import { RequestPlanUpgradeModal } from "@/components/team/RequestPlanUpgradeModal"
import { Button, Icon, Input } from "@/library/atoms"
import { DatePicker, Field, InputGroup, Notice } from "@/library/molecules"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/library/molecules/tabs/Tabs"
import { FormActions } from "@/library/organisms/form-section/FormSection"
import { Badge } from "@/library/atoms/badge/Badge"
import { Progress } from "@/library/atoms/progress/Progress"
import { formatDate, formatNumber } from "@/library/foundations/format/format"
import { Link } from "@/library/atoms/link/Link"
import { cn } from "@/library/lib/cn"
import {
  estadoDeLasPestanas,
  impactoSobreElAvance,
  type PestanaDeConfiguracion,
} from "@/lib/projects/estadoDeConfiguracion"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"
import { AVISO_SIN_SENAL_PARA_GUARDAR, useEnLinea } from "@/lib/api/useEnLinea"
import { invalidateProjectQueries } from "@/lib/project/invalidateProjectQueries"
import { ConfigConfirmDialog } from "./ConfigConfirmDialog"
import { BarraAlPieDelContenido } from "@/components/obra/BarraAlPie"
import { CreateProjectImageUpload } from "@/components/projects/new/CreateProjectImageUpload"
import {
  removeProjectCoverPhoto,
  revokeProjectCoverPreview,
  uploadProjectCoverPhoto,
  type ProjectCoverImageDraft,
} from "@/lib/projects/projectCoverPhoto.client"
import { ConfiguracionSectionsSkeleton } from "./ConfiguracionSectionsSkeleton"
import { getConfigBasicsFieldErrors, type ConfigBasicsFieldErrors } from "@/lib/projects/createProjectBasicValidation"
import { CreateProjectStructureStep } from "@/components/projects/new/steps/CreateProjectStructureStep"
import { CreateProjectTasksStep } from "@/components/projects/new/steps/CreateProjectTasksStep"
import { CreateProjectUnitTasksStep } from "@/components/projects/new/steps/CreateProjectUnitTasksStep"
import { formatDraftDateString, parseDraftDateString, type CreateProjectDraft } from "@/lib/projects/createProjectDraft"
import { unitTypeToDbFields } from "@/lib/projects/unitTypes"
import { parseRubroWeightInput } from "@/lib/projects/rubroWeights"
import { buildConfigDraftFromProjectData, exclusionsToAssignments } from "@/lib/projects/unitTaskAssignments"
import { buildPreviousAssignmentsForDiff } from "@/lib/projects/buildPreviousAssignmentsForDiff"
import { emptyRubrosIdMaps, refreshConfigDraftAfterSave } from "@/lib/projects/refreshConfigDraftAfterSave"
import {
  buildConfigSnapshot,
  getConfigDirtySections,
  getConfigSaveConfirmMessage,
  isConfigBasicsDirty,
  isConfigDirty,
  type ConfigBasicsState,
  type ConfigSavedSnapshot,
} from "@/lib/projects/configDirtyState"
import {
  getStructureStepFieldErrors,
  getFirstStructureFieldErrorTarget,
  hasStructureStepFieldErrors,
  type StructureStepFieldErrors,
} from "@/lib/projects/createProjectStructureValidation"
import {
  formatSquareMeters,
  getProjectPlanSurfaceLimitErrorFromDraft,
  isTotalSurfaceOverPlanLimit,
  parseTotalSurfaceM2,
  scrollToStructureSurfaceLimitBanner,
  sumStructureUnitsSquareMeters,
} from "@/lib/projects/structureSurfaceLimits"
import { finalizeTotalSurfaceInput, normalizeTotalSurfaceInput } from "@/lib/projects/totalSurfaceInput"
import { clearUnitAssetsFromDraft, uploadUnitAssetsFromDraft } from "@/lib/projects/unitPlanPhoto.client"
import {
  avisarImagenesGuardadas,
  guardarAsignaciones,
  guardarDatosBasicos,
  guardarEstructura,
  guardarRubros,
  leerConfiguracion,
} from "@/lib/api/configuracion"
import type { ConfigPageData, FloorData, ProjectBasics, RubroGroupData, UnitData } from "./actions"
import {
  countAssignmentRows,
  createConfigSavePerfTrace,
  jsonPayloadBytes,
  summarizeConfigSaveRubros,
  summarizeConfigSaveStructure,
  summarizePendingUnitAssets,
} from "@/lib/observability/configSavePerformanceTrace"

type ConfiguracionViewProps = {
  project: ProjectBasics
  planSurfaceMaxM2?: number | null
  initialFloors: FloorData[]
  initialUnits: UnitData[]
  initialGroups: RubroGroupData[]
  initialAssignmentsByUnit: Record<string, string[]>
  /** Algo al final del contenido, arriba de la barra de guardar (el interruptor de diseño). */
  pie?: ReactNode
  /** Unidad → tareas que ya tienen avance cargado: para avisar antes de quitarlas. */
  conAvance?: Record<string, string[]>
  /** De qué versión de la configuración parte esta edición (se manda al guardar). */
  configVersion?: number
  /** Otra persona guardó antes: descarta lo de acá y trae lo último. */
  alVerLoUltimo?: () => void
}

/** choque: otra persona guardó mientras se editaba (no se guardó nada). */
/** Última pestaña abierta de cada obra, mientras la app siga abierta. */
const PESTANA_POR_OBRA = new Map<string, PestanaDeConfiguracion>()

/** Lo que se edita en Configuración y se combina si otra persona guardó a la vez. */
type Editable = { basics: ConfigBasicsState; draft: CreateProjectDraft }

/** Lo editable tal como está en la base, a partir de una lectura. */
function editableDe(page: ConfigPageData): Editable {
  const basics: ConfigBasicsState = {
    name: page.project.name,
    location: page.project.location,
    totalSurface: page.project.totalSurface,
    startDate: page.project.startDate,
    endDate: page.project.endDate,
  }
  return {
    basics,
    draft: buildConfigDraftFromProjectData({
      projectName: basics.name,
      location: basics.location,
      floors: page.floors,
      units: page.units,
      groups: page.groups,
      assignmentsByUnit: page.assignments.byUnit,
    }),
  }
}

/** Nombres de los campos para la lista de choques. */
const CAMPOS_DE_CONFIGURACION: Record<string, string> = {
  name: "Nombre",
  location: "Ubicación",
  totalSurface: "Superficie total",
  startDate: "Fecha de inicio",
  endDate: "Fecha de fin",
  identifier: "Identificador",
  level: "Nivel",
  code: "Código",
  type: "Tipo",
  typeCategory: "Categoría",
  squareMeters: "Superficie (m²)",
  roomCount: "Ambientes",
  officeSize: "Tamaño",
  planUrl: "Plano",
  planRemoved: "Plano",
  planImage: "Plano",
  renderUrl: "Render",
  renderRemoved: "Render",
  renderImage: "Render",
  weightPercent: "Incidencia",
  trackingType: "Cómo se mide",
}

/** Lo que no es de la obra (lo arma la app) no choca: se queda lo de esta pantalla. */
const NO_CHOCAN = new Set(["companyId", "companyName", "projectName", "workStage", "taskInitialStatuses", "teamMembers", "seedRubrosCount", "seedTasksCount"])

/** La dirección de la imagen no cambia al reemplazarla: una marca nueva fuerza a pedirla de nuevo. */
function conMarcaNueva(url: string): string {
  return `${url}?v=${Date.now()}`
}

type SaveFeedback = { type: "success" | "error"; message: string; choque?: boolean } | null

/**
 * Aviso de que la superficie total supera la del plan, con el pedido de mejora.
 * El atributo data-structure-surface-limit-banner es el que busca el scroll al aviso.
 */
function PlanSurfaceLimitNotice({
  planSurfaceMaxM2,
  projectId,
  reportedSurfaceM2,
}: {
  planSurfaceMaxM2: number
  projectId: string
  reportedSurfaceM2: number
}) {
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false)

  return (
    <>
      <div data-structure-surface-limit-banner>
        <Notice
          tone="info"
          title={`Superaste la superficie permitida por tu plan (${formatSquareMeters(planSurfaceMaxM2)}).`}
          action={
            <Button variant="outline" size="compact" onClick={() => setUpgradeModalOpen(true)}>
              Mejorar plan
            </Button>
          }
        >
          Para agregar más metros cuadrados, pedile una mejora del plan al administrador de la organización.
        </Notice>
      </div>
      <RequestPlanUpgradeModal
        projectId={projectId}
        surfaceLimit={{
          planSurfaceMaxM2,
          unitsSurfaceM2: reportedSurfaceM2,
        }}
        open={upgradeModalOpen}
        onOpenChange={setUpgradeModalOpen}
      />
    </>
  )
}

export function ConfiguracionView({
  project,
  planSurfaceMaxM2 = null,
  initialFloors,
  initialUnits,
  initialGroups,
  initialAssignmentsByUnit,
  pie,
  conAvance,
  configVersion,
  alVerLoUltimo,
}: ConfiguracionViewProps) {
  const toast = useToast()
  const { user } = useAuth()
  // Versión de la que parte cada paso del guardado: la que se leyó y, después, la que devuelve
  // cada paso. Si otra persona guardó en el medio, el servidor no escribe y avisa.
  const versionRef = useRef(configVersion)
  const queryClient = useQueryClient()
  const enLinea = useEnLinea()
  const [draft, setDraft] = useState<CreateProjectDraft | null>(() =>
    buildConfigDraftFromProjectData({
      projectName: project.name,
      location: project.location,
      floors: initialFloors,
      units: initialUnits,
      groups: initialGroups,
      assignmentsByUnit: initialAssignmentsByUnit,
    }),
  )
  const [savedSnapshot, setSavedSnapshot] = useState<ConfigSavedSnapshot | null>(() =>
    buildConfigSnapshot(
      {
        name: project.name,
        location: project.location,
        totalSurface: project.totalSurface,
        startDate: project.startDate,
        endDate: project.endDate,
      },
      buildConfigDraftFromProjectData({
        projectName: project.name,
        location: project.location,
        floors: initialFloors,
        units: initialUnits,
        groups: initialGroups,
        assignmentsByUnit: initialAssignmentsByUnit,
      }),
    ),
  )

  // Lo que había al empezar a editar (o al último guardado): la referencia para combinar.
  const [base, setBase] = useState<Editable | null>(() =>
    draft
      ? {
          basics: {
            name: project.name,
            location: project.location,
            totalSurface: project.totalSurface,
            startDate: project.startDate,
            endDate: project.endDate,
          },
          draft,
        }
      : null,
  )
  // Choques con lo que guardó otra persona, y lo que se leyó para combinar.
  const [choques, setChoques] = useState<Choque[]>([])
  const combinacion = useRef<{ mio: Editable; suyo: Editable; page: ConfigPageData } | null>(null)

  const [name, setName] = useState(project.name)
  const [location, setLocation] = useState(project.location)
  const [totalSurface, setTotalSurface] = useState(project.totalSurface)
  const [startDate, setStartDate] = useState(project.startDate)
  const [endDate, setEndDate] = useState(project.endDate)
  // Imagen de la obra: la guardada, la nueva elegida (se sube al guardar) o «quitada».
  const [coverUrl, setCoverUrl] = useState<string | null>(project.coverUrl ?? null)
  const [coverImage, setCoverImage] = useState<ProjectCoverImageDraft | null>(null)
  const [coverRemoved, setCoverRemoved] = useState(false)
  const coverDirty = coverImage != null || coverRemoved
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<SaveFeedback>(null)
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false)
  const [saveDialogOpen, setSaveDialogOpen] = useState(false)
  const [structureFieldErrors, setStructureFieldErrors] = useState<StructureStepFieldErrors>({})
  const [basicFieldErrors, setBasicFieldErrors] = useState<ConfigBasicsFieldErrors>({})
  // Una pestaña por tema (General, Estructura, Rubros y tareas, Rubros por local).
  // La pestaña sobrevive si la pantalla se rearma con lo que guardó otra persona.
  const [pestana, setPestanaElegida] = useState<PestanaDeConfiguracion>(() => PESTANA_POR_OBRA.get(project.id) ?? "general")
  const setPestana = (valor: PestanaDeConfiguracion) => {
    PESTANA_POR_OBRA.set(project.id, valor)
    setPestanaElegida(valor)
  }
  // La tabla por unidad es la más pesada: se arma la primera vez que se abre y después queda.
  const [porUnidadAbierta, setPorUnidadAbierta] = useState(false)
  if (pestana === "por-unidad" && !porUnidadAbierta) setPorUnidadAbierta(true)
  // Si algo de la estructura necesita atención (un error, el límite del plan), se va a esa pestaña.
  const setStructureSectionOpen = (abrir: boolean) => {
    if (abrir) setPestana("estructura")
  }
  const wasOverSurfaceLimit = useRef(false)

  const parsedStartDate = parseDraftDateString(startDate)
  const parsedEndDate = parseDraftDateString(endDate)

  const basicsState = useMemo<ConfigBasicsState>(
    () => ({ name, location, totalSurface, startDate, endDate }),
    [name, location, totalSurface, startDate, endDate],
  )

  const isDirty = useMemo(
    () => isConfigDirty(basicsState, draft, savedSnapshot) || coverDirty,
    [basicsState, draft, savedSnapshot, coverDirty],
  )

  // Lo que se está editando queda en el dispositivo hasta guardar o descartar (lib/borradores.ts):
  // ir a otra pantalla, recargar o cerrar la pestaña no lo pierde.
  const valorDelBorrador = useMemo(
    () => ({ basics: basicsState, draft, coverImage, coverRemoved, base }),
    [basicsState, draft, coverImage, coverRemoved, base],
  )
  // Quién más tiene cambios sin guardar acá ahora mismo (canal en vivo de la obra).
  const otrosEditando = useOtrosEditando("configuracion", user?.id ?? "", isDirty)
  const borrador = useBorrador({
    userId: user?.id ?? "",
    pantalla: "configuracion",
    obra: project.id,
    valor: valorDelBorrador,
    sucio: isDirty,
    obtenerVersion: () => versionRef.current,
    alRecuperar: ({ valor, version }) => {
      setName(valor.basics.name)
      setLocation(valor.basics.location)
      setTotalSurface(valor.basics.totalSurface)
      setStartDate(valor.basics.startDate)
      setEndDate(valor.basics.endDate)
      if (valor.draft) setDraft(valor.draft)
      setCoverImage(valor.coverImage)
      setCoverRemoved(valor.coverRemoved)
      if (valor.base) setBase(valor.base)
      // Se guarda contra la versión de la que partió el borrador: si otra persona guardó
      // mientras tanto, el servidor avisa en vez de pisarla.
      if (version !== undefined) versionRef.current = version
    },
  })
  const saveConfirmMessage = useMemo(
    () => getConfigSaveConfirmMessage(basicsState, draft, savedSnapshot),
    [basicsState, draft, savedSnapshot],
  )
  const planSurfaceLimitError = useMemo(() => {
    if (!draft) return null
    return getProjectPlanSurfaceLimitErrorFromDraft({ ...draft, totalSurface }, planSurfaceMaxM2)
  }, [draft, totalSurface, planSurfaceMaxM2])
  const totalSurfaceOverPlan = useMemo(
    () => isTotalSurfaceOverPlanLimit(totalSurface, planSurfaceMaxM2),
    [totalSurface, planSurfaceMaxM2],
  )
  const errorMessage = feedback?.type === "error" ? feedback.message : null

  // Qué le falta a cada pestaña, a medida que se edita (no recién al guardar).
  const pendientes = useMemo(
    () =>
      estadoDeLasPestanas({
        basics: basicsState,
        draft,
        limiteDelPlan: planSurfaceLimitError,
      }),
    [basicsState, draft, planSurfaceLimitError],
  )
  // Qué tocaría este guardado de lo que ya tiene avance cargado.
  const nombres = useMemo(
    () => ({
      unidad: new Map(initialUnits.map((unidad) => [unidad.id, unidad.code || unidad.name || "un local"])),
      tarea: new Map(
        initialGroups.flatMap((g) => g.rubros.flatMap((r) => r.tasks.map((t) => [t.id, t.name] as const))),
      ),
    }),
    [initialUnits, initialGroups],
  )
  const impacto = useMemo(
    () =>
      impactoSobreElAvance({
        draft,
        conAvance,
        asignadas: initialAssignmentsByUnit,
        nombreDeUnidad: nombres.unidad,
        nombreDeTarea: nombres.tarea,
      }),
    [draft, conAvance, initialAssignmentsByUnit, nombres],
  )

  const updateDraft = (patch: Partial<CreateProjectDraft>) => {
    setDraft((current) => (current ? { ...current, ...patch } : current))
    setFeedback(null)
    if ("floors" in patch) {
      setStructureFieldErrors({})
    }
  }

  // Si aparecen errores en la estructura, se abre su sección.
  const [prevStructureFieldErrors, setPrevStructureFieldErrors] = useState(structureFieldErrors)
  if (prevStructureFieldErrors !== structureFieldErrors) {
    setPrevStructureFieldErrors(structureFieldErrors)
    if (hasStructureStepFieldErrors(structureFieldErrors)) {
      setStructureSectionOpen(true)
    }
  }

  const scrollToStructureFieldError = (errors: StructureStepFieldErrors) => {
    const target = getFirstStructureFieldErrorTarget(errors)
    if (!target) return

    requestAnimationFrame(() => {
      const selector = target.unitId
        ? `[data-structure-unit-id="${target.unitId}"]`
        : `[data-structure-floor-id="${target.floorId}"]`
      document.querySelector(selector)?.scrollIntoView({ behavior: "smooth", block: "center" })
    })
  }

  const focusStructureSurfaceLimit = () => {
    setStructureSectionOpen(true)
    scrollToStructureSurfaceLimitBanner({
      // Al cambiar de pestaña el contenido ya está montado: alcanza con esperar un cuadro.
      delayMs: 50,
    })
  }

  useEffect(() => {
    if (!planSurfaceLimitError) {
      wasOverSurfaceLimit.current = false
      return
    }
    if (wasOverSurfaceLimit.current) return
    wasOverSurfaceLimit.current = true
    if (totalSurfaceOverPlan) {
      scrollToStructureSurfaceLimitBanner()
      return
    }
    // Abrir la sección cambia el estado: se hace en el próximo cuadro, fuera del cuerpo del efecto.
    requestAnimationFrame(() => focusStructureSurfaceLimit())
  }, [planSurfaceLimitError, totalSurfaceOverPlan])

  const applySavedBasics = (basics: ConfigBasicsState) => {
    setName(basics.name)
    setLocation(basics.location)
    setTotalSurface(basics.totalSurface)
    setStartDate(basics.startDate)
    setEndDate(basics.endDate)
  }

  /** Deja la pantalla igual a lo último guardado (por cualquiera): versión, referencia y todo. */
  const adoptarLoUltimo = (page: ConfigPageData, valor?: Editable) => {
    const suyo = editableDe(page)
    const quedar = valor ?? suyo
    applySavedBasics(quedar.basics)
    setDraft(quedar.draft)
    setBase(suyo)
    setSavedSnapshot(buildConfigSnapshot(suyo.basics, suyo.draft))
    versionRef.current = page.configVersion ?? versionRef.current
    if (!valor) {
      revokeProjectCoverPreview(coverImage)
      setCoverImage(null)
      setCoverRemoved(false)
      setCoverUrl(page.project.coverUrl ?? null)
    } else if (!coverImage && !coverRemoved) {
      setCoverUrl(page.project.coverUrl ?? null)
    }
  }

  const handleCancel = async () => {
    if (!savedSnapshot) return

    setFeedback(null)
    setDiscardDialogOpen(false)
    try {
      const page = await leerConfiguracion(project.id)
      if (!page) throw new Error()
      adoptarLoUltimo(page)
    } catch {
      setFeedback({
        type: "error",
        message: "No pudimos descartar los cambios. Probá de nuevo cuando tengas señal.",
      })
    }
  }

  /**
   * Otra persona guardó mientras se editaba: se trae lo último y se combina con lo de acá.
   * Lo que no choca se suma solo; si los dos tocaron lo mismo, se pregunta.
   */
  const combinarConLoUltimo = async () => {
    if (!base || !draft) return
    const page = await leerConfiguracion(project.id).catch(() => null)
    if (!page) {
      setFeedback({
        type: "error",
        message: "Otra persona guardó cambios mientras editabas y no pudimos traerlos. Probá de nuevo.",
      })
      return
    }
    const mio: Editable = { basics: basicsState, draft }
    const suyo = editableDe(page)
    combinacion.current = { mio, suyo, page }
    const resultado = combinar(base, mio, suyo, { campos: CAMPOS_DE_CONFIGURACION, ignorar: NO_CHOCAN })
    if (resultado.choques.length > 0) {
      setChoques(resultado.choques)
      return
    }
    terminarCombinacion(resultado.valor)
  }

  const terminarCombinacion = (valor: Editable) => {
    const c = combinacion.current
    if (!c) return
    adoptarLoUltimo(c.page, valor)
    combinacion.current = null
    setChoques([])
    setFeedback({
      type: "success",
      message: "Sumamos los cambios que guardó otra persona a los tuyos. Revisá y guardá.",
    })
  }

  const elegirEnLosChoques = (elecciones: Record<string, Lado>) => {
    const c = combinacion.current
    if (!c || !base) return
    const { valor } = combinar(base, c.mio, c.suyo, {
      campos: CAMPOS_DE_CONFIGURACION,
      ignorar: NO_CHOCAN,
      elecciones,
    })
    terminarCombinacion(valor)
  }

  const handleConfirmDiscard = () => {
    void handleCancel()
  }

  const validateBeforeSave = (): boolean => {
    setFeedback(null)

    const basicsErrors = getConfigBasicsFieldErrors(basicsState)
    if (Object.keys(basicsErrors).length > 0) {
      setBasicFieldErrors(basicsErrors)
      setPestana("general")
      requestAnimationFrame(() =>
        document.getElementById("config-basic-info")?.scrollIntoView({ behavior: "smooth", block: "start" }),
      )
      return false
    }
    setBasicFieldErrors({})

    if (!draft) return false

    const draftForValidation = {
      ...draft,
      projectName: name,
      location,
      totalSurface,
      startDate,
      endDate,
    }

    const structureErrors = getStructureStepFieldErrors(draftForValidation)
    if (hasStructureStepFieldErrors(structureErrors)) {
      setStructureFieldErrors(structureErrors)
      setStructureSectionOpen(true)
      scrollToStructureFieldError(structureErrors)
      return false
    }
    setStructureFieldErrors({})

    const surfaceLimitError = getProjectPlanSurfaceLimitErrorFromDraft(draftForValidation, planSurfaceMaxM2)
    if (surfaceLimitError) {
      if (isTotalSurfaceOverPlanLimit(totalSurface, planSurfaceMaxM2)) {
        scrollToStructureSurfaceLimitBanner()
      } else {
        setStructureSectionOpen(true)
        focusStructureSurfaceLimit()
      }
      return false
    }

    // El servidor no deja borrar unidades ni tareas con avance: se avisa antes, con nombres.
    if (impacto.unidadesBorradas.length > 0 || impacto.tareasBorradas.length > 0) {
      const partes = [
        impacto.unidadesBorradas.length > 0 ? `los locales ${listar(impacto.unidadesBorradas)}` : null,
        impacto.tareasBorradas.length > 0 ? `las tareas ${listar(impacto.tareasBorradas)}` : null,
      ].filter(Boolean)
      setFeedback({
        type: "error",
        message: `No se pueden borrar ${partes.join(" ni ")} porque ya tienen avance cargado. Volvé a agregar lo que borraste o descartá los cambios.`,
      })
      setPestana(impacto.unidadesBorradas.length > 0 ? "estructura" : "rubros")
      return false
    }

    return true
  }

  const handleSave = async (): Promise<boolean> => {
    if (!validateBeforeSave()) {
      return false
    }

    // Capturar snapshot síncrono del draft antes de cualquier await
    const draftSnapshot = draft
    const snapshotAtSave = savedSnapshot
    const exclusionsSnapshot = draft?.unitTaskExclusions ?? {}
    const currentBasics: ConfigBasicsState = {
      name,
      location,
      totalSurface,
      startDate,
      endDate,
    }
    const basicsDirty = isConfigBasicsDirty(currentBasics, snapshotAtSave)
    const dirtySections = getConfigDirtySections(currentBasics, draftSnapshot, snapshotAtSave)
    const structureDirty = dirtySections.floors
    const rubrosDirty = dirtySections.groups
    const exclusionsDirty = dirtySections.exclusions

    const floorsData = (draftSnapshot?.floors || []).map((f) => ({
      id: f.id,
      name: f.name,
      identifier: f.identifier.trim() || null,
      level: f.level || null,
      units: f.units.map((u) => {
        const { room_count, name } = unitTypeToDbFields({
          type: u.type,
          roomCount: u.roomCount,
          officeSize: u.officeSize,
        })

        return {
          id: u.id,
          code: u.code.trim(),
          name,
          unit_type: u.type,
          unit_category: u.typeCategory,
          room_count,
          area_m2: parseTotalSurfaceM2(u.squareMeters),
        }
      }),
    }))

    const groupsData = (draftSnapshot?.groups || []).map((g) => ({
      id: g.id,
      name: g.name,
      rubros: g.rubros.map((r) => ({
        id: r.id,
        name: r.name,
        weight_percent: parseRubroWeightInput(r.weightPercent),
        tasks: r.tasks.map((t) => ({
          id: t.id,
          name: t.name,
          default_weight: t.weightPercent ? parseFloat(t.weightPercent) : null,
          subtasks: t.subtasks?.map((sub) => ({ id: sub.id, name: sub.name })),
        })),
      })),
    }))

    const structureSummary = summarizeConfigSaveStructure(floorsData)
    const rubrosSummary = summarizeConfigSaveRubros(groupsData)
    const unitsWithAssets = (draftSnapshot?.floors ?? []).flatMap((floor) => floor.units)
    const assetsSummary = summarizePendingUnitAssets(unitsWithAssets)

    const perf = createConfigSavePerfTrace(project.id)
    perf.setPayload({
      floors: structureSummary.floorCount,
      units: structureSummary.unitCount,
      groups: rubrosSummary.groupCount,
      rubros: rubrosSummary.rubroCount,
      tasks: rubrosSummary.taskCount,
      assetUploads: assetsSummary.uploadCount,
      assetClears: assetsSummary.clearCount,
      floorsPayloadKb: Math.round(jsonPayloadBytes(floorsData) / 1024),
      rubrosPayloadKb: Math.round(jsonPayloadBytes(groupsData) / 1024),
      exclusionsPayloadKb: Math.round(jsonPayloadBytes(exclusionsSnapshot) / 1024),
    })

    setSaving(true)

    if (basicsDirty) {
      const basicResult = await guardarDatosBasicos({
        projectId: project.id,
        name,
        location,
        ubicacion: draft?.ubicacion,
        startDate,
        endDate,
        totalSurface,
        version: versionRef.current,
      })
      perf.step("basics")

      if (!basicResult.ok) {
        setSaving(false)
        avisarFalla(basicResult)
        perf.finish(false)
        return false
      }
      versionRef.current = basicResult.version ?? versionRef.current
    } else {
      perf.step("basics", { skipped: true })
    }

    // Imagen de la obra: se sube (o se quita) recién al guardar.
    if (coverImage) {
      const coverResult = await uploadProjectCoverPhoto(project.id, coverImage.file)
      if (!coverResult.ok) {
        setSaving(false)
        setFeedback({ type: "error", message: coverResult.error })
        perf.finish(false)
        return false
      }
      revokeProjectCoverPreview(coverImage)
      setCoverImage(null)
      // La dirección no cambia al reemplazarla: se fuerza a pedir la nueva.
      setCoverUrl(conMarcaNueva(coverResult.publicUrl))
      void queryClient.invalidateQueries({
        predicate: ({ queryKey }) => queryKey[0] === "api" && queryKey[2] === "arranque",
      })
    } else if (coverRemoved) {
      const coverResult = await removeProjectCoverPhoto(project.id)
      if (!coverResult.ok) {
        setSaving(false)
        setFeedback({ type: "error", message: coverResult.error })
        perf.finish(false)
        return false
      }
      setCoverRemoved(false)
      setCoverUrl(null)
      void queryClient.invalidateQueries({
        predicate: ({ queryKey }) => queryKey[0] === "api" && queryKey[2] === "arranque",
      })
    }

    // Guardar estructura (pisos y unidades)
    let floorIdByDraftId: Record<string, string> = {}
    let unitIdByDraftId: Record<string, string> = {}

    if (structureDirty) {
      const structureResult = await guardarEstructura(project.id, floorsData, versionRef.current)
      perf.step("structure", {
        mappedUnits: Object.keys(structureResult.ok ? structureResult.unitIdByDraftId : {}).length,
      })

      if (!structureResult.ok && structureResult.versionCambiada) {
        setSaving(false)
        avisarFalla(structureResult)
        perf.finish(false)
        return false
      }
      if (!structureResult.ok) {
        setSaving(false)
        const structureErrorsOnFailure = getStructureStepFieldErrors({
          ...draftSnapshot!,
          projectName: name,
          location,
          totalSurface,
          startDate,
          endDate,
        })
        if (hasStructureStepFieldErrors(structureErrorsOnFailure)) {
          setStructureFieldErrors(structureErrorsOnFailure)
          setStructureSectionOpen(true)
          scrollToStructureFieldError(structureErrorsOnFailure)
          setSaveDialogOpen(false)
        } else {
          setFeedback({ type: "error", message: structureResult.error })
        }
        perf.finish(false)
        return false
      }

      floorIdByDraftId = structureResult.floorIdByDraftId
      unitIdByDraftId = structureResult.unitIdByDraftId
      versionRef.current = structureResult.version ?? versionRef.current
    } else {
      perf.step("structure", { skipped: true })
      for (const floor of draftSnapshot?.floors ?? []) {
        floorIdByDraftId[floor.id] = floor.id
        for (const unit of floor.units) {
          unitIdByDraftId[unit.id] = unit.id
        }
      }
    }

    let unitAssetUpdates = {}

    if (structureDirty || assetsSummary.uploadCount > 0 || assetsSummary.clearCount > 0) {
      const assetUploadResult = await uploadUnitAssetsFromDraft(project.id, unitIdByDraftId, unitsWithAssets)
      perf.step("unitAssets.upload", {
        skipped: assetsSummary.uploadCount === 0,
      })

      if (!assetUploadResult.ok) {
        setSaving(false)
        setFeedback({ type: "error", message: assetUploadResult.error })
        perf.finish(false)
        return false
      }

      unitAssetUpdates = assetUploadResult.assetUpdates

      const assetClearResult = await clearUnitAssetsFromDraft(project.id, unitIdByDraftId, unitsWithAssets)
      perf.step("unitAssets.clear", {
        clearedAssets: assetClearResult.ok ? assetClearResult.clearedAssets : 0,
        skipped: assetsSummary.clearCount === 0,
      })

      if (!assetClearResult.ok) {
        setSaving(false)
        setFeedback({ type: "error", message: assetClearResult.error })
        perf.finish(false)
        return false
      }

      unitAssetUpdates = {
        ...unitAssetUpdates,
        ...assetClearResult.assetUpdates,
      }
    } else {
      perf.step("unitAssets.upload", { skipped: true })
      perf.step("unitAssets.clear", { skipped: true, clearedAssets: 0 })
    }

    let rubrosIdMaps = emptyRubrosIdMaps()

    if (rubrosDirty) {
      const rubrosResult = await guardarRubros(project.id, groupsData, versionRef.current)
      perf.step("rubros")

      if (!rubrosResult.ok) {
        setSaving(false)
        avisarFalla(rubrosResult)
        perf.finish(false)
        return false
      }
      versionRef.current = rubrosResult.version ?? versionRef.current

      rubrosIdMaps = {
        groupIdByDraftId: rubrosResult.groupIdByDraftId,
        rubroIdByDraftId: rubrosResult.rubroIdByDraftId,
        taskIdByDraftId: rubrosResult.taskIdByDraftId,
      }
    } else {
      perf.step("rubros", { skipped: true })
      if (draftSnapshot) {
        for (const group of draftSnapshot.groups) {
          rubrosIdMaps.groupIdByDraftId[group.id] = group.id
          for (const rubro of group.rubros) {
            rubrosIdMaps.rubroIdByDraftId[rubro.id] = rubro.id
            for (const task of rubro.tasks) {
              rubrosIdMaps.taskIdByDraftId[task.id] = task.id
            }
          }
        }
      }
    }

    const refreshedDraft = draftSnapshot
      ? refreshConfigDraftAfterSave(draftSnapshot, {
          projectName: name,
          location,
          structureMaps: { floorIdByDraftId, unitIdByDraftId },
          rubrosMaps: rubrosIdMaps,
          unitAssets: unitAssetUpdates,
        })
      : null

    perf.step("reload", { skipped: true, local: true })

    if (!refreshedDraft) {
      setSaving(false)
      perf.finish(false)
      return false
    }

    const assignmentsPayload = exclusionsToAssignments(refreshedDraft.unitTaskExclusions, refreshedDraft)

    perf.setPayload({
      assignmentRows: countAssignmentRows(assignmentsPayload),
      assignmentsPayloadKb: Math.round(jsonPayloadBytes(assignmentsPayload) / 1024),
    })

    if (exclusionsDirty) {
      const previousAssignments =
        snapshotAtSave && draftSnapshot
          ? buildPreviousAssignmentsForDiff(snapshotAtSave, draftSnapshot, currentBasics, refreshedDraft, {
              structureSynced: structureDirty,
              rubrosSynced: rubrosDirty,
            })
          : {}

      const assignmentsResult = await guardarAsignaciones(
        project.id,
        assignmentsPayload,
        previousAssignments,
        versionRef.current,
      )
      perf.step("assignments", {
        inserted: assignmentsResult.ok ? assignmentsResult.inserted : 0,
        deleted: assignmentsResult.ok ? assignmentsResult.deleted : 0,
        unchanged: assignmentsResult.ok ? assignmentsResult.unchanged : 0,
      })

      if (!assignmentsResult.ok) {
        setSaving(false)
        avisarFalla(assignmentsResult)
        perf.finish(false)
        return false
      }
      versionRef.current = assignmentsResult.version ?? versionRef.current
    } else {
      perf.step("assignments", { skipped: true })
    }

    setSaving(false)
    // Portada, planos o renders: se guardan directo en la base; el canal en vivo avisa igual.
    if (coverDirty || assetsSummary.uploadCount > 0 || assetsSummary.clearCount > 0) {
      void avisarImagenesGuardadas(project.id)
    }
    void invalidateProjectQueries(queryClient, project.id)
    setDraft(refreshedDraft)
    setSavedSnapshot(buildConfigSnapshot({ name, location, totalSurface, startDate, endDate }, refreshedDraft))
    setBase({ basics: { name, location, totalSurface, startDate, endDate }, draft: refreshedDraft })
    toast.success("Cambios guardados correctamente.")
    setFeedback(null)
    perf.finish(true)
    return true
  }

  /** Error de un paso del guardado. Si chocó con otro guardado, cierra el diálogo y ofrece ver lo último. */
  function avisarFalla(resultado: { error: string; versionCambiada?: true }) {
    if (resultado.versionCambiada) {
      setSaveDialogOpen(false)
      setFeedback(null)
      void combinarConLoUltimo()
      return
    }
    setFeedback({ type: "error", message: resultado.error })
  }

  const handleConfirmSave = async () => {
    // Guardar necesita señal: si se cortó con el diálogo abierto, se cierra y la barra de abajo lo avisa.
    if (!enLinea) {
      setSaveDialogOpen(false)
      return
    }
    const saved = await handleSave()
    if (saved) {
      setSaveDialogOpen(false)
      return
    }
    // Si no se pudo guardar, el diálogo queda abierto (el error se ve en la barra de abajo).
    throw new Error("No se pudieron guardar los cambios.")
  }

  return (
    <>
      <div className="flex w-full flex-col">
        <div className="flex flex-col gap-group sm:gap-block">
          <PageHeader
            title="Configuración"
            description="Datos de la obra, estructura del edificio y cómo se mide el avance."
          />

          {!enLinea ? <Notice tone="caution">{AVISO_SIN_SENAL_PARA_GUARDAR}</Notice> : null}

          {otrosEditando.length > 0 ? (
            <Notice tone="info" title={`${nombresJuntos(otrosEditando)} también ${otrosEditando.length === 1 ? "está" : "están"} editando la configuración.`}>
              Si los dos guardan, los cambios se combinan; solo te vamos a preguntar si tocaron lo mismo.
            </Notice>
          ) : null}
          {borrador.recuperado && isDirty ? (
            <Notice
              tone="info"
              title={`Tenés cambios sin guardar de ${borrador.recuperado.hace}.`}
              action={
                <span className="flex gap-related">
                  <Button variant="ghost" size="compact" onClick={() => setDiscardDialogOpen(true)}>
                    Descartar
                  </Button>
                  <Button
                    variant="outline"
                    size="compact"
                    disabled={!enLinea}
                    onClick={() => {
                      if (!validateBeforeSave()) return
                      setSaveDialogOpen(true)
                    }}
                  >
                    Guardar
                  </Button>
                </span>
              }
            >
              Quedaron guardados en este dispositivo. Revisalos y guardalos para que los vea el resto.
            </Notice>
          ) : null}

          {/* Una pestaña por tema, en vez de una página larga con todo. Las pestañas quedan
              montadas: al ir y volver no se pierde lo abierto ni lo que se estaba editando. */}
          <Tabs value={pestana} onValueChange={(valor) => setPestana(valor as PestanaDeConfiguracion)}>
            <TabsList aria-label="Secciones de la configuración">
              <TabsTrigger value="general">
                General
                <InsigniaDePendientes items={pendientes.general} />
              </TabsTrigger>
              <TabsTrigger value="estructura">
                Estructura
                <InsigniaDePendientes items={pendientes.estructura} />
              </TabsTrigger>
              <TabsTrigger value="rubros">
                Rubros y tareas
                <InsigniaDePendientes items={pendientes.rubros} />
              </TabsTrigger>
              <TabsTrigger value="por-unidad">
                Rubros por local
                <InsigniaDePendientes items={pendientes["por-unidad"]} />
              </TabsTrigger>
            </TabsList>

            <TabsContent value="general" forceMount className="pt-block data-[state=inactive]:hidden">
              {/* Como las otras pestañas: a la izquierda la obra a la vista; a la derecha sus datos.
                  Angosto (celular): la obra arriba y el formulario debajo. */}
              <div id="config-basic-info" className="@container scroll-mt-block">
                <div className="grid grid-cols-[minmax(0,1fr)] gap-block @3xl:grid-cols-[15rem_minmax(0,1fr)]">
                  <aside className="flex min-w-0 flex-col gap-group">
                    <CreateProjectImageUpload
                      value={coverImage}
                      onChange={(next) => {
                        revokeProjectCoverPreview(coverImage)
                        setCoverImage(next)
                        if (next) setCoverRemoved(false)
                        setFeedback(null)
                      }}
                      existingCoverUrl={coverRemoved ? null : coverUrl}
                      onExistingCoverRemove={() => {
                        setCoverRemoved(true)
                        setFeedback(null)
                      }}
                    />
                    <div className="flex min-w-0 flex-col gap-related px-related">
                      <p className="truncate text-label">{name.trim() || "Nombre de la obra"}</p>
                      <p className="truncate text-meta text-ink-muted">{location.trim() || "Sin dirección"}</p>
                    </div>
                    <FichaDeLaObra inicio={parsedStartDate} fin={parsedEndDate} draft={draft} />
                  </aside>

                  <section aria-label="Datos de la obra" className="flex min-w-0 flex-col gap-block">
                    <header className="flex box-content h-control items-center gap-snug border-b border-line pb-snug">
                      <h3 className="text-heading">Datos de la obra</h3>
                    </header>
                    <div className="grid max-w-3xl content-start gap-group">
                      <Field label="Nombre de la obra" required error={basicFieldErrors.projectName}>
                        <Input
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value)
                            updateDraft({ projectName: e.target.value })
                            setFeedback(null)
                            if (basicFieldErrors.projectName) {
                              setBasicFieldErrors((current) => ({
                                ...current,
                                projectName: undefined,
                              }))
                            }
                          }}
                        />
                      </Field>

                      <Field label="Dirección" required error={basicFieldErrors.location}>
                        <CampoDeDireccion
                          placeholder="Calle, número y ciudad"
                          value={location}
                          onChange={(texto, ubicacion) => {
                            setLocation(texto)
                            updateDraft({ location: texto, ubicacion })
                            if (basicFieldErrors.location) {
                              setBasicFieldErrors((current) => ({
                                ...current,
                                location: undefined,
                              }))
                            }
                          }}
                        />
                      </Field>
                    </div>

                    <div className="flex max-w-3xl flex-col gap-snug">
                      <h4 className="text-label">Plazos</h4>
                      <div className="grid gap-group sm:grid-cols-2">
                        <Field
                          id="config-start-date"
                          label="Inicio de obra"
                          required
                          error={basicFieldErrors.startDate}
                        >
                          <DatePicker
                            value={parsedStartDate}
                            onChange={(date) => {
                              const nextStartDate = formatDraftDateString(date)
                              setStartDate(nextStartDate)
                              if (date && parsedEndDate && date > parsedEndDate) {
                                setEndDate(nextStartDate)
                              }
                              if (basicFieldErrors.startDate) {
                                setBasicFieldErrors((current) => ({
                                  ...current,
                                  startDate: undefined,
                                }))
                              }
                            }}
                            max={parsedEndDate}
                          />
                        </Field>
                        <Field id="config-end-date" label="Fin estimado" required error={basicFieldErrors.endDate}>
                          <DatePicker
                            value={parsedEndDate}
                            onChange={(date) => {
                              const nextEndDate = formatDraftDateString(date)
                              setEndDate(nextEndDate)
                              if (date && parsedStartDate && date < parsedStartDate) {
                                setStartDate(nextEndDate)
                              }
                              if (basicFieldErrors.endDate) {
                                setBasicFieldErrors((current) => ({
                                  ...current,
                                  endDate: undefined,
                                }))
                              }
                            }}
                            min={parsedStartDate}
                          />
                        </Field>
                      </div>
                      <LineaDeTiempo inicio={parsedStartDate} fin={parsedEndDate} />
                    </div>

                    <div className="flex max-w-3xl flex-col gap-snug">
                      <Field
                        label="Superficie total"
                        required
                        error={basicFieldErrors.totalSurface}
                        className="sm:max-w-[calc(50%-var(--spacing-group)/2)]"
                      >
                        <InputGroup
                          end="m²"
                          placeholder="Ej. 2.000,50"
                          inputMode="decimal"
                          value={totalSurface}
                          onChange={(e) => {
                            const nextValue = normalizeTotalSurfaceInput(e.target.value)
                            setTotalSurface(nextValue)
                            updateDraft({ totalSurface: nextValue })
                            if (basicFieldErrors.totalSurface) {
                              setBasicFieldErrors((current) => ({
                                ...current,
                                totalSurface: undefined,
                              }))
                            }
                          }}
                          onBlur={() => {
                            const nextValue = finalizeTotalSurfaceInput(totalSurface)
                            setTotalSurface(nextValue)
                            updateDraft({ totalSurface: nextValue })
                          }}
                        />
                      </Field>
                      <MedidorDeSuperficie
                        total={parseTotalSurfaceM2(totalSurface)}
                        locales={draft ? sumStructureUnitsSquareMeters(draft.floors) : 0}
                        plan={planSurfaceMaxM2}
                        onIrAEstructura={() => setPestana("estructura")}
                      />
                      {totalSurfaceOverPlan && planSurfaceMaxM2 != null ? (
                        <PlanSurfaceLimitNotice
                          planSurfaceMaxM2={planSurfaceMaxM2}
                          projectId={project.id}
                          reportedSurfaceM2={parseTotalSurfaceM2(totalSurface) ?? 0}
                        />
                      ) : null}
                    </div>
                  </section>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="estructura" forceMount className="pt-block data-[state=inactive]:hidden">
              <AvisoDePendientes items={pendientes.estructura} />
              {draft ? (
                <CreateProjectStructureStep
                  draft={draft}
                  onChange={updateDraft}
                  fieldErrors={structureFieldErrors}
                  projectId={project.id}
                  planSurfaceMaxM2={planSurfaceMaxM2}
                />
              ) : (
                <ConfiguracionSectionsSkeleton />
              )}
            </TabsContent>

            <TabsContent value="rubros" forceMount className="pt-block data-[state=inactive]:hidden">
              <AvisoDePendientes items={pendientes.rubros} />
              {draft ? (
                <CreateProjectTasksStep draft={draft} onChange={updateDraft} />
              ) : (
                <ConfiguracionSectionsSkeleton />
              )}
            </TabsContent>

            <TabsContent value="por-unidad" forceMount className="pt-block data-[state=inactive]:hidden">
              <AvisoDePendientes items={pendientes["por-unidad"]} />
              {!porUnidadAbierta ? null : draft ? (
                <CreateProjectUnitTasksStep draft={draft} onChange={updateDraft} conAvance={conAvance} />
              ) : (
                <ConfiguracionSectionsSkeleton />
              )}
            </TabsContent>
          </Tabs>
          {pie}
        </div>
      </div>

      {/* Siempre a la vista, al pie y de todo el ancho: dice si hay cambios sin guardar o por
          qué no se puede guardar. Va en el lugar fijo al pie del marco (no dentro del contenido),
          así queda abajo aunque haya poco y llega de borde a borde. */}
      <BarraAlPieDelContenido>
        <FormActions
          dirty={isDirty}
          saving={saving}
          saveDisabled={!enLinea}
          status={
            errorMessage ? (
              <span className="flex flex-wrap items-center gap-related text-fn-danger">
                <Icon icon={CircleAlert} size="xs" /> {errorMessage}
                {feedback?.choque && alVerLoUltimo ? (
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
            ) : feedback?.type === "success" && isDirty ? (
              <span className="flex items-start gap-related">
                <Icon icon={GitMerge} size="xs" className="mt-px" /> {feedback.message}
              </span>
            ) : !enLinea && isDirty ? (
              <span className="flex items-start gap-related">
                <Icon icon={WifiOff} size="xs" className="mt-px" /> Sin señal: guardás cuando vuelva.
              </span>
            ) : undefined
          }
          onDiscard={() => setDiscardDialogOpen(true)}
          onSave={() => {
            if (!enLinea) return
            if (!validateBeforeSave()) return
            setSaveDialogOpen(true)
          }}
          // Mismo alto que el bloque del usuario al pie del menú: las dos líneas coinciden.
          className="static min-h-17.5 px-(--layout-margin)"
        />
      </BarraAlPieDelContenido>

      <ChoquesDeCambios
        choques={choques}
        alConfirmar={elegirEnLosChoques}
        alQuedarmeConLoUltimo={() => {
          const c = combinacion.current
          setChoques([])
          combinacion.current = null
          if (c) adoptarLoUltimo(c.page)
        }}
        alCerrar={() => {
          setChoques([])
          combinacion.current = null
        }}
      />

      <ConfigConfirmDialog
        open={saveDialogOpen}
        onOpenChange={(open) => {
          if (saving) return
          setSaveDialogOpen(open)
        }}
        title="Confirmar cambios"
        description={
          impacto.quitadas.length > 0 ? (
            <span className="flex flex-col gap-snug">
              <span>{saveConfirmMessage}</span>
              <Notice tone="caution" title="Vas a quitar tareas que ya tienen avance">
                {listar(impacto.quitadas, 5)}. Ese avance deja de contar para esas unidades; si después las volvés a
                asignar, vuelve a contar.
              </Notice>
            </span>
          ) : (
            saveConfirmMessage
          )
        }
        confirmLabel="Confirmar"
        cancelLabel="Seguir editando"
        onConfirm={handleConfirmSave}
      />

      <ConfigConfirmDialog
        open={discardDialogOpen}
        onOpenChange={setDiscardDialogOpen}
        title="¿Descartar cambios?"
        description="Se perderán todos los cambios no guardados en la configuración del proyecto. ¿Querés continuar?"
        confirmLabel="Descartar cambios"
        cancelLabel="Seguir editando"
        tone="danger"
        onConfirm={handleConfirmDiscard}
      />
    </>
  )
}

/** Cuántas cosas le faltan a la pestaña; el detalle, al pasar el mouse y para lector de pantalla. */
function InsigniaDePendientes({ items }: { items: string[] }) {
  if (items.length === 0) return null
  return (
    <Badge tone="caution" size="compact" title={items.join(" · ")}>
      {items.length}
      <span className="sr-only"> para revisar: {items.join(", ")}</span>
    </Badge>
  )
}

/** Lo que falta en la pestaña, arriba de todo, para no enterarse recién al guardar. */
function AvisoDePendientes({ items }: { items: string[] }) {
  if (items.length === 0) return null
  return (
    <Notice tone="caution" title="Para revisar" className="mb-group">
      {items.join(" · ")}
    </Notice>
  )
}

/** «801, 802 y 3 más.» */
function listar(items: string[], maximo = 3): string {
  if (items.length <= maximo)
    return items.length > 1 ? `${items.slice(0, -1).join(", ")} y ${items.at(-1)}` : (items[0] ?? "")
  return `${items.slice(0, maximo).join(", ")} y ${items.length - maximo} más`
}

/** «Faltan 5 meses y 11 días.» hasta el fin estimado; nada si ya pasó o no hay fecha. */
function cuantoFalta(fin: Date | undefined): string | undefined {
  if (!fin) return undefined
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  if (fin <= hoy) return undefined
  let meses = (fin.getFullYear() - hoy.getFullYear()) * 12 + (fin.getMonth() - hoy.getMonth())
  if (fin.getDate() < hoy.getDate()) meses -= 1
  const desde = new Date(hoy.getFullYear(), hoy.getMonth() + meses, hoy.getDate())
  const dias = Math.round((fin.getTime() - desde.getTime()) / 86_400_000)
  const partes = [
    meses > 0 ? `${meses} ${meses === 1 ? "mes" : "meses"}` : null,
    dias > 0 ? `${dias} ${dias === 1 ? "día" : "días"}` : null,
  ].filter(Boolean)
  if (partes.length === 0) return undefined
  const singular = partes.length === 1 && (meses === 1 || (meses === 0 && dias === 1))
  return `${singular ? "Falta" : "Faltan"} ${partes.join(" y ")}.`
}

/** Datos que salen de lo cargado, para tener la obra a la vista mientras se edita. */
function FichaDeLaObra({
  inicio,
  fin,
  draft,
}: {
  inicio: Date | undefined
  fin: Date | undefined
  draft: CreateProjectDraft | null
}) {
  const niveles = draft?.floors.length ?? 0
  const locales = draft?.floors.reduce((total, nivel) => total + nivel.units.length, 0) ?? 0
  const filas: [string, string][] = [
    ["Duración", duracion(inicio, fin) ?? "—"],
    ["Niveles", String(niveles)],
    ["Locales", String(locales)],
  ]
  return (
    <dl className="flex flex-col gap-compact rounded-control border border-line p-group">
      {filas.map(([nombre, valor]) => (
        <div key={nombre} className="flex items-baseline justify-between gap-snug">
          <dt className="text-meta text-ink-muted">{nombre}</dt>
          <dd className="text-body tabular-nums">{valor}</dd>
        </div>
      ))}
    </dl>
  )
}

/** «18 meses» entre inicio y fin; nada si falta alguna fecha. */
function duracion(inicio: Date | undefined, fin: Date | undefined): string | undefined {
  if (!inicio || !fin || fin <= inicio) return undefined
  const meses =
    (fin.getFullYear() - inicio.getFullYear()) * 12 +
    (fin.getMonth() - inicio.getMonth()) -
    (fin.getDate() < inicio.getDate() ? 1 : 0)
  if (meses >= 1) return `${meses} ${meses === 1 ? "mes" : "meses"}`
  const dias = Math.round((fin.getTime() - inicio.getTime()) / 86_400_000)
  return `${dias} ${dias === 1 ? "día" : "días"}`
}

/** Del inicio al fin, con una marca en «hoy»: cuánto lleva la obra y cuánto le falta. */
function LineaDeTiempo({ inicio, fin }: { inicio: Date | undefined; fin: Date | undefined }) {
  if (!inicio || !fin || fin <= inicio) return null
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const avance = Math.min(1, Math.max(0, (hoy.getTime() - inicio.getTime()) / (fin.getTime() - inicio.getTime())))
  const estado =
    hoy < inicio
      ? `Empieza el ${formatDate(inicio)}`
      : hoy >= fin
        ? "Ya pasó la fecha de fin"
        : `Hoy · ${(cuantoFalta(fin) ?? "").replace(/\.$/, "").toLowerCase()}`
  return (
    <div className="flex flex-col gap-related">
      <div role="img" aria-label={`Plazo de la obra: ${estado}.`} className="relative h-2 rounded-pill bg-canvas-track">
        <span
          className="absolute inset-y-0 left-0 rounded-pill bg-action"
          // El ancho y la posición salen de las fechas: es lo único que no puede ser una clase.
          style={{ width: `${avance * 100}%` }}
        />
        {avance > 0 && avance < 1 ? (
          <span
            className="absolute top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-canvas-raised bg-action shadow-near"
            style={{ left: `${avance * 100}%` }}
          />
        ) : null}
      </div>
      <div className="flex items-baseline justify-between gap-snug text-meta text-ink-muted">
        <span className="tabular-nums">{formatDate(inicio)}</span>
        <span className="text-ink">{estado}</span>
        <span className="tabular-nums">{formatDate(fin)}</span>
      </div>
    </div>
  )
}

/**
 * La superficie total puesta en contexto, en dos renglones cortos: cuánto usa del plan y cuánto
 * ya está cargado en locales. Cada uno con su barra y «lo que hay / el máximo» a la derecha.
 */
function MedidorDeSuperficie({
  total,
  locales,
  plan,
  onIrAEstructura,
}: {
  total: number | null
  locales: number
  plan: number | null
  onIrAEstructura: () => void
}) {
  const conTotal = total != null && total > 0
  const pasaPlan = plan != null && conTotal && total > plan
  const localesDeMas = conTotal && locales > total + 0.005
  if (plan == null && !conTotal && locales <= 0) return null

  return (
    <div className="flex flex-col gap-snug rounded-control border border-line p-snug">
      {plan != null ? (
        <Renglon
          nombre="Del plan"
          valor={conTotal ? `${formatNumber(total, 2)} / ${formatSquareMeters(plan)}` : `hasta ${formatSquareMeters(plan)}`}
          porcentaje={conTotal ? (total / plan) * 100 : 0}
          tono={pasaPlan ? "danger" : "action"}
          etiqueta="Superficie total contra el máximo del plan"
        />
      ) : null}
      <Renglon
        nombre="En locales"
        valor={conTotal ? `${formatNumber(locales, 2)} / ${formatSquareMeters(total)}` : formatSquareMeters(locales)}
        porcentaje={conTotal ? (locales / total) * 100 : 0}
        tono={localesDeMas ? "caution" : "ok"}
        etiqueta="Metros cargados en locales contra la superficie total"
      />
      {localesDeMas ? (
        <p className="flex flex-wrap items-baseline gap-x-compact text-meta text-ink-muted">
          <span>
            Los locales de Estructura suman {formatSquareMeters(locales - total)} más que la superficie total.
            Corregí la que no esté bien.
          </span>
          <Link asChild>
            <button type="button" className="cursor-pointer text-meta" onClick={onIrAEstructura}>
              Ver locales
            </button>
          </Link>
        </p>
      ) : null}
    </div>
  )
}

function Renglon({
  nombre,
  valor,
  porcentaje,
  tono,
  etiqueta,
}: {
  nombre: string
  valor: string
  porcentaje: number
  tono: "action" | "ok" | "caution" | "danger"
  etiqueta: string
}) {
  return (
    <div className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-snug">
      <span className="text-meta text-ink-muted">{nombre}</span>
      <Progress value={Math.min(100, porcentaje)} label={etiqueta} tone={tono} size="thin" />
      <span
        className={cn(
          "text-meta tabular-nums",
          tono === "danger" ? "text-fn-danger" : tono === "caution" ? "text-fn-caution" : "text-ink",
        )}
      >
        {valor}
      </span>
    </div>
  )
}
