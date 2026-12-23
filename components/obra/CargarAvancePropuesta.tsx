"use client"

import { useQueryClient } from "@tanstack/react-query"
import { CheckCircle2, MapPin } from "lucide-react"
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react"

import { Badge } from "@/library/atoms/badge/Badge"
import { Button } from "@/library/atoms/button/Button"
import { Checkbox } from "@/library/atoms/checkbox/Checkbox"
import { Icon } from "@/library/atoms/icon/Icon"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { cn } from "@/library/lib/cn"
import { ConfirmDialog } from "@/library/molecules/confirm-dialog/ConfirmDialog"
import { ContextHeader } from "@/library/molecules/context-header/ContextHeader"
import { Field } from "@/library/molecules/field/Field"
import { Notice } from "@/library/molecules/notice/Notice"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { Select, SelectItem } from "@/library/molecules/select/Select"
import { Stepper, WizardFooter } from "@/library/organisms/wizard/Wizard"

import { registerProgressAttachments, saveCargarAvance } from "@/app/project/[projectId]/trabajo-diario/actions"
import type { CargarAvanceProps } from "@/components/obra/CargarAvance"
import { ESTADOS, TareaDeLaCarga } from "@/components/obra/carga/TareaDeLaCarga"
import { useAuth } from "@/context/AuthContextSupabase"
import { descartarDeLaCola, encolarAvance, type EstadoDeTarea } from "@/lib/api/cola"
import { apiDisponible } from "@/lib/api/navegador"
import { useBorrador } from "@/lib/borradores"
import { invalidateProjectProgress } from "@/lib/project/invalidateProjectQueries"
import {
  buildLoadedUnitTaskKeySet,
  createEmptyTaskDraft,
  getAssignedSelectedUnitIdsForTask,
  getDefaultTargetUnitIdsForTask,
  getRubrosForUnits,
  getTasksForRubroAndUnits,
  getUnitDisplayLabel,
  getUnitDisplayTitle,
  hasTaskDraftContent,
  isTaskLoadableForUnits,
  isUnitTaskLoaded,
  revokeAllTaskDrafts,
  sortUnitIdsByDisplayOrder,
  type CargarAvanceTaskDraft,
  type CargarAvanceTaskStatus,
} from "@/lib/projects/cargarAvance"
import { conOtrosLocales, depurarBorrador, tieneAlgoCargado, type BorradorDeAvance, type BorradoresPorRubro } from "@/lib/projects/borradorDeAvance"
import { tildesParaGuardar, unidadesConFaltantes } from "@/lib/projects/subtareasDeLaCarga"
import { dondeVaLaTarea, textoDeLocales } from "@/lib/projects/textoDeLocales"
import { getFloorDisplayLabel } from "@/lib/projects/floorLabels"
import { buildAttachmentsForTaskPhotos } from "@/lib/progress/linkProgressPhotos.client"

/**
 * «Cargar avance» con el diseño de la propuesta («Pantallas/Obra/Cargar avance · Propuesta»
 * del catálogo) y los datos de verdad. Tres pasos: dónde (nivel y locales), qué se hizo (el
 * estado de cada tarea, por rubro) y revisar. Se pueden cargar varios rubros en la misma carga:
 * cada rubro se guarda como un registro aparte, igual que en el diseño anterior.
 *
 * Mismas reglas que antes: en cada tarea, a qué locales aplicar (los ya completados no se
 * tocan), «Completado» solo con todas las subtareas hechas, comentarios y fotos.
 * Las subtareas se tildan acá mismo y se guardan junto con el avance.
 * Mientras se carga, todo queda como borrador en el dispositivo (fotos incluidas): al ir a otra
 * pantalla o cerrar la app y volver, sigue donde estaba. Se borra al guardar o al cancelar.
 *
 * Guardar: con el servidor de datos va a la cola del dispositivo; sin él, por las server actions.
 */

const PASOS = [
  { id: "donde", label: "Dónde", description: "Nivel y locales" },
  { id: "que", label: "Qué se hizo", description: "Estado de cada tarea" },
  { id: "revisar", label: "Revisar", description: "Confirmar y guardar" },
] as const

const ETIQUETA: Record<CargarAvanceTaskStatus, string> = Object.fromEntries(ESTADOS.map((e) => [e.value, e.label])) as Record<CargarAvanceTaskStatus, string>
const TONO = { pending: "neutral", in_progress: "caution", completed: "ok", blocked: "danger" } as const
/** Con más rubros que estos, las pestañas no entran: se elige en una lista. */
const RUBROS_EN_PESTANAS = 5

const cantidad = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/* ------------------------------------------------------------------ Pantalla */

export type AccionesDeLaCarga = {
  /** «Cancelar»: si ya hay algo cargado pregunta antes; si no, sale. */
  pedirCancelar: () => void
}

export function CargarAvancePropuesta({
  projectId,
  floors,
  rubroGroups,
  assignmentsByUnit,
  loadedUnitTaskKeys,
  subtareas,
  onClose,
  onSaved,
  ref,
}: CargarAvanceProps & { ref?: Ref<AccionesDeLaCarga> }) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const [paso, setPaso] = useState(0)
  const [pisoId, setPisoId] = useState<string | null>(floors.length === 1 ? floors[0]!.id : null)
  const [unidades, setUnidades] = useState<string[]>([])
  const [rubroId, setRubroId] = useState<string | null>(null)
  const [borradores, setBorradores] = useState<BorradoresPorRubro>({})
  const [cambioPendiente, setCambioPendiente] = useState<{ aplicar: () => void; aviso: string } | null>(null)
  const [cancelando, setCancelando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  /** Rubros que ya salieron en este guardado: dejan de ser borrador (si no, al volver se cargarían dos veces). */
  const [enviados, setEnviados] = useState<string[]>([])
  const [sacadas, setSacadas] = useState(0)
  const [avisoCerrado, setAvisoCerrado] = useState(false)
  const [estadoDelGuardado, setEstadoDelGuardado] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const piso = floors.find((f) => f.id === pisoId) ?? null
  const cargadas = useMemo(() => buildLoadedUnitTaskKeySet(loadedUnitTaskKeys), [loadedUnitTaskKeys])
  const ordenDeUnidades = useMemo(() => (piso ? piso.units.map((u) => u.id) : []), [piso])
  const etiquetas = useMemo(() => {
    const mapa: Record<string, string> = {}
    piso?.units.forEach((u, i) => (mapa[u.id] = getUnitDisplayLabel(u, i + 1)))
    return mapa
  }, [piso])
  const etiquetaDeUnidad = (id: string) => etiquetas[id] ?? id.slice(0, 8)
  const nombresDeUnidades = (ids: string[]) => sortUnitIdsByDisplayOrder(ids, ordenDeUnidades).map(etiquetaDeUnidad)
  const todasLasTareas = useMemo(() => rubroGroups.flatMap((g) => g.rubros.flatMap((r) => r.tasks)), [rubroGroups])
  const nombreDeTarea = useMemo(() => new Map(todasLasTareas.map((t) => [t.id, t.name])), [todasLasTareas])

  const rubros = useMemo(() => getRubrosForUnits(unidades, rubroGroups, assignmentsByUnit, cargadas), [unidades, rubroGroups, assignmentsByUnit, cargadas])
  const rubroVigente = rubroId && rubros.some((r) => r.id === rubroId) ? rubroId : (rubros[0]?.id ?? null)
  const rubro = rubros.find((r) => r.id === rubroVigente) ?? null
  const tareas = useMemo(
    () => (rubroVigente ? getTasksForRubroAndUnits(rubroVigente, rubroGroups, unidades, assignmentsByUnit, cargadas) : []),
    [rubroVigente, rubroGroups, unidades, assignmentsByUnit, cargadas],
  )

  const porGuardar = useMemo<BorradorDeAvance>(
    () => ({
      paso,
      pisoId,
      unidades,
      rubroId,
      borradores: enviados.length === 0 ? borradores : Object.fromEntries(Object.entries(borradores).filter(([id]) => !enviados.includes(id))),
    }),
    [paso, pisoId, unidades, rubroId, borradores, enviados],
  )
  const borrador = useBorrador<BorradorDeAvance>({
    userId: user?.id ?? "",
    pantalla: "avance",
    obra: projectId,
    valor: porGuardar,
    sucio: enviados.length > 0 ? tieneAlgoCargado(porGuardar.borradores) : unidades.length > 0,
    obtenerVersion: () => undefined,
    alRecuperar: ({ valor: guardado }) => {
      const { valor, sacadas: cuantas } = depurarBorrador(guardado, { floors, rubroGroups, assignmentsByUnit, cargadas })
      setPaso(valor.paso)
      setPisoId(valor.pisoId)
      setUnidades(valor.unidades)
      setRubroId(valor.rubroId)
      setBorradores(valor.borradores)
      setSacadas(cuantas)
    },
  })
  const cancelar = () => {
    borrador.olvidar()
    onClose()
  }
  useImperativeHandle(ref, () => ({
    pedirCancelar: () => {
      if (guardando) return
      if (tieneAlgoCargado(borradores)) setCancelando(true)
      else cancelar()
    },
  }))

  const borradorDe = (rId: string, tareaId: string): CargarAvanceTaskDraft =>
    borradores[rId]?.[tareaId] ?? createEmptyTaskDraft(getDefaultTargetUnitIdsForTask(tareaId, unidades, assignmentsByUnit, cargadas))
  const actualizar = (rId: string, tareaId: string, cambio: Partial<CargarAvanceTaskDraft>) =>
    setBorradores((actual) => ({ ...actual, [rId]: { ...actual[rId], [tareaId]: { ...borradorDe(rId, tareaId), ...cambio } } }))

  // Lo cargado, de todos los rubros: lo que se revisa y se guarda.
  const cargado = rubros.flatMap((r) =>
    Object.entries(borradores[r.id] ?? {})
      .filter(([, b]) => hasTaskDraftContent(b) && b.taskStatus !== "pending")
      .map(([tareaId, b]) => ({ rubro: r, tareaId, b })),
  )
  const cuantasEn = (rId: string) => cargado.filter((c) => c.rubro.id === rId).length
  const completanConPendientes = cargado.filter(
    (c) => c.b.taskStatus === "completed" && unidadesConFaltantes(subtareas, c.b, c.b.targetUnitIds, c.tareaId).length > 0,
  )
  const sinUnidades = cargado.filter((c) => c.b.targetUnitIds.length === 0)
  const bloqueadasSinMotivo = cargado.filter((c) => c.b.taskStatus === "blocked" && !c.b.comment.trim())

  // Al salir se liberan las vistas previas de las fotos.
  const ultimos = useRef(borradores)
  useEffect(() => {
    ultimos.current = borradores
  }, [borradores])
  useEffect(() => () => Object.values(ultimos.current).forEach(revokeAllTaskDrafts), [])

  const limpiar = () => {
    Object.values(borradores).forEach(revokeAllTaskDrafts)
    setBorradores({})
    setRubroId(null)
    setError(null)
  }
  /** Otro nivel es otra carga: empieza de cero. Si ya hay algo, se pregunta antes. */
  const elegirPiso = (id: string) => {
    if (id === pisoId) return
    const aplicar = () => {
      setPisoId(id)
      setUnidades([])
      limpiar()
    }
    if (tieneAlgoCargado(borradores)) setCambioPendiente({ aplicar, aviso: "Si cambiás de nivel, se pierde lo que cargaste en las tareas." })
    else aplicar()
  }
  /** Agregar o sacar locales conserva lo cargado; se pregunta solo si se pierde algo. */
  const cambiarUnidades = (siguientes: string[]) => {
    const { borradores: quedan, sacados, sePierde } = conOtrosLocales(porGuardar, siguientes, { floors, rubroGroups, assignmentsByUnit, cargadas })
    const aplicar = () => {
      revokeAllTaskDrafts(Object.fromEntries(sacados.map((b, i) => [i, b])))
      setUnidades(siguientes)
      setBorradores(quedan)
      setError(null)
    }
    const salen = nombresDeUnidades(unidades.filter((u) => !siguientes.includes(u)))
    if (sePierde) {
      const donde = salen.length === 1 ? `en el local ${salen[0]}` : `en los ${salen.length} locales que sacás`
      setCambioPendiente({ aplicar, aviso: `Se pierde lo que cargaste ${donde}.${siguientes.length > 0 ? " Lo demás queda como está." : ""}` })
    } else aplicar()
  }

  const tareasPorHacer = (unidadId: string) => todasLasTareas.filter((t) => isTaskLoadableForUnits(t.id, [unidadId], assignmentsByUnit, cargadas)).length

  const siguiente = () => {
    setError(null)
    if (paso === 0) {
      if (!piso) return setError("Elegí el nivel donde se hizo el trabajo.")
      if (unidades.length === 0) return setError("Elegí al menos un local.")
      if (rubros.length === 0) return setError("Los locales elegidos ya tienen todas sus tareas completadas.")
    }
    if (paso === 1 && cargado.length === 0) return setError("Elegí el estado de al menos una tarea.")
    if (paso === 1 && completanConPendientes.length > 0) {
      const { rubro: r, tareaId } = completanConPendientes[0]!
      setRubroId(r.id)
      return setError(`«${nombreDeTarea.get(tareaId) ?? "Una tarea"}» está como Completado y le faltan subtareas. Tildalas o elegí otro estado.`)
    }
    if (paso < PASOS.length - 1) return setPaso(paso + 1)
    void guardar()
  }

  /* ---------------------------------------------------------------- Guardar */

  /** Las subtareas que cambian en esa unidad. Con la tarea bloqueada no se marca ninguna. */
  const tildesDe = (tareaId: string, b: CargarAvanceTaskDraft, unidadId: string) =>
    b.taskStatus === "blocked" ? [] : tildesParaGuardar(subtareas, b, unidadId, tareaId).map((t) => ({ ...t, id: crypto.randomUUID() }))

  const guardarRubroEnCola = async (rId: string, items: typeof cargado): Promise<string | null> => {
    if (!pisoId || !user) return "No pudimos guardar el avance."
    const envioId = crypto.randomUUID()
    const resultado = await encolarAvance({
      id: envioId,
      userId: user.id,
      obraId: projectId,
      hechoEn: new Date().toISOString(),
      pisoId,
      rubroId: rId,
      tareas: items.map(({ tareaId, b }) => ({
        tareaId,
        estado: b.taskStatus as EstadoDeTarea,
        comentario: b.comment.trim() || null,
        unidades: b.targetUnitIds.map((unidadId) => ({ unidadId, avanceId: crypto.randomUUID(), subtareas: tildesDe(tareaId, b, unidadId) })),
      })),
      fotos: items.flatMap(({ tareaId, b }) =>
        b.photos.map((f) => ({ id: crypto.randomUUID(), tareaId, archivo: f.file, nombre: f.fileName, tipo: f.fileType, tamano: f.fileSize })),
      ),
    })
    if (resultado.estado === "rechazado") {
      await descartarDeLaCola(envioId)
      return resultado.error
    }
    return resultado.estado === "pendiente" ? "pendiente" : null
  }

  const guardarRubroConServerActions = async (rId: string, items: typeof cargado): Promise<string | null> => {
    if (!pisoId) return "No pudimos guardar el avance."
    const resultado = await saveCargarAvance({
      projectId,
      floorId: pisoId,
      rubroId: rId,
      unitIds: unidades,
      tasks: items.map(({ tareaId, b }) => ({
        taskId: tareaId,
        unitIds: b.targetUnitIds,
        taskStatus: b.taskStatus,
        comment: b.comment || null,
        photoCount: b.photos.length,
        subtareas: b.targetUnitIds.flatMap((unidadId) => tildesDe(tareaId, b, unidadId).map((t) => ({ ...t, unidadId }))),
      })),
    })
    if (!resultado.ok) return resultado.error
    const porTarea = new Map<string, string[]>()
    for (const e of resultado.entries) porTarea.set(e.taskId, [...(porTarea.get(e.taskId) ?? []), e.entryId])
    const conFotos = Object.fromEntries(items.filter(({ b }) => b.photos.length > 0).map(({ tareaId, b }) => [tareaId, b]))
    if (Object.keys(conFotos).length > 0) {
      setEstadoDelGuardado("Subiendo fotos…")
      const fotos = await buildAttachmentsForTaskPhotos({
        projectId,
        batchId: crypto.randomUUID(),
        entriesByTaskId: porTarea,
        taskDrafts: conFotos,
        onUploadProgress: (hechas, total) => setEstadoDelGuardado(`Subiendo fotos (${hechas}/${total})…`),
      })
      if (!fotos.ok) return `${fotos.error} El avance se guardó, pero las fotos no. Podés editarlo desde Trabajos Cargados.`
      if (fotos.attachments.length > 0) {
        const registro = await registerProgressAttachments(projectId, fotos.attachments)
        if (!registro.ok) return `${registro.error} El avance se guardó, pero las fotos no quedaron vinculadas.`
      }
    }
    return null
  }

  const guardar = async () => {
    if (completanConPendientes.length > 0)
      return setError("Hay tareas completadas con subtareas sin hacer. Volvé a «Qué se hizo» y tildalas, o cambiá el estado.")
    if (sinUnidades.length > 0) return setError("Hay tareas sin locales elegidos. Volvé a «Qué se hizo» y elegí dónde se aplica.")
    setGuardando(true)
    setError(null)
    const enCola = apiDisponible()
    let quedoEnCola = false
    const porRubro = new Map<string, typeof cargado>()
    for (const c of cargado) porRubro.set(c.rubro.id, [...(porRubro.get(c.rubro.id) ?? []), c])
    const guardados: string[] = []
    for (const [rId, items] of porRubro) {
      setEnviados((actual) => [...actual, rId])
      setEstadoDelGuardado(porRubro.size > 1 ? `Guardando ${items[0]!.rubro.name}…` : "Guardando avance…")
      let problema: string | null
      try {
        problema = enCola ? await guardarRubroEnCola(rId, items) : await guardarRubroConServerActions(rId, items)
      } catch {
        problema = "No pudimos guardar el avance. Probá de nuevo."
      }
      if (problema === "pendiente") quedoEnCola = true
      else if (problema) {
        // Lo que ya se guardó sale del formulario; lo que falló queda para reintentar.
        setBorradores((actual) => Object.fromEntries(Object.entries(actual).filter(([id]) => !guardados.includes(id))))
        setEnviados([])
        setGuardando(false)
        setEstadoDelGuardado(null)
        if (!enCola) void invalidateProjectProgress(queryClient, projectId)
        return setError(guardados.length > 0 ? `Se guardó una parte, pero ${items[0]!.rubro.name} no: ${problema}` : problema)
      }
      guardados.push(rId)
    }
    if (!enCola) void invalidateProjectProgress(queryClient, projectId)
    setGuardando(false)
    setEstadoDelGuardado(null)
    borrador.olvidar()
    onSaved(enCola ? { enCola: quedoEnCola } : undefined)
  }

  /* ---------------------------------------------------------------- Vista */

  /** « · 2 subtareas marcadas», para la revisión. */
  const subtareasMarcadas = (tareaId: string, b: CargarAvanceTaskDraft) => {
    const n = new Set(b.targetUnitIds.flatMap((u) => tildesDe(tareaId, b, u).flatMap((t) => (t.hecha ? [t.subtareaId] : [])))).size
    return n > 0 ? ` · ${cantidad(n, "subtarea marcada", "subtareas marcadas")}` : ""
  }

  const todasElegidas = piso ? unidades.length === piso.units.length : false

  // Mientras se busca el borrador (un instante) no se muestra vacío: lo que se tocara se pisaría.
  if (user && !borrador.listo) {
    return (
      <div aria-busy="true" className="grid gap-block lg:grid-cols-[14rem_minmax(0,1fr)]">
        <span className="sr-only">Cargando…</span>
        <Skeleton className="h-12 lg:h-44" />
        <Skeleton className="h-80 rounded-surface" />
      </div>
    )
  }

  return (
    // Cerrar y el título ya están en el encabezado de la página («Cancelar»).
    <section aria-labelledby="carga" className="flex flex-col gap-group">
      <h2 id="carga" className="sr-only">
        Cargar avance
      </h2>
      {(borrador.recuperado || sacadas > 0) && !avisoCerrado ? (
        <Notice tone="info" onDismiss={() => setAvisoCerrado(true)}>
          {borrador.recuperado ? `Seguís con la carga que dejaste sin guardar ${borrador.recuperado.hace}. ` : null}
          {sacadas > 0
            ? sacadas === 1
              ? "Sacamos 1 tarea que ya no se puede cargar: se completó o cambió en la obra mientras tanto."
              : `Sacamos ${sacadas} tareas que ya no se pueden cargar: se completaron o cambiaron en la obra mientras tanto.`
            : null}
        </Notice>
      ) : null}
      <div className="grid gap-block lg:grid-cols-[14rem_minmax(0,1fr)]">
        <Stepper
          steps={PASOS}
          current={paso}
          onStepClick={(i) => {
            // Se puede volver atrás siempre; adelante, solo con lo anterior completo.
            if (i < paso) {
              setError(null)
              setPaso(i)
            }
          }}
        />
        <div className="flex flex-col overflow-hidden rounded-surface border border-line bg-canvas-raised">
          <div className="flex flex-col gap-block p-group sm:p-block">
            <h3 className="sr-only">{PASOS[paso].label}</h3>

            {paso === 0 ? (
              <>
                <div role="radiogroup" aria-labelledby="carga-nivel" className="flex flex-col gap-compact">
                  <p id="carga-nivel" className="text-label">
                    Nivel
                  </p>
                  {floors.length === 0 ? (
                    <p className="text-body text-ink-muted">No hay niveles configurados en esta obra.</p>
                  ) : (
                    <div className="flex flex-wrap gap-compact">
                      {floors.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          role="radio"
                          aria-checked={pisoId === f.id}
                          title={f.name}
                          onClick={() => elegirPiso(f.id)}
                          className={cn(
                            "focus-ring motion-color h-control cursor-pointer rounded-control border px-group text-body",
                            pisoId === f.id
                              ? "border-action bg-action-soft font-medium text-action-text"
                              : "border-line bg-canvas-raised text-ink hover:border-line-strong",
                          )}
                        >
                          {getFloorDisplayLabel(f)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {piso ? (
                  <div role="group" aria-labelledby="carga-unidades" className="flex flex-col gap-compact">
                    <div className="flex items-center justify-between gap-snug">
                      <p id="carga-unidades" className="text-label">
                        Locales <span className="text-meta font-regular text-ink-muted">· podés elegir varios</span>
                      </p>
                      {piso.units.length > 1 ? (
                        <Button variant="ghost" size="compact" onClick={() => cambiarUnidades(todasElegidas ? [] : piso.units.map((u) => u.id))}>
                          {todasElegidas ? "Quitar todos" : "Elegir todos"}
                        </Button>
                      ) : null}
                    </div>
                    {piso.units.length === 0 ? (
                      <p className="text-body text-ink-muted">No hay locales configurados en este nivel.</p>
                    ) : (
                      <div className="grid grid-cols-2 gap-compact sm:grid-cols-3 lg:grid-cols-4">
                        {piso.units.map((u, i) => {
                          const elegida = unidades.includes(u.id)
                          const porHacer = tareasPorHacer(u.id)
                          return (
                            <label
                              key={u.id}
                              title={getUnitDisplayTitle(u, piso, i + 1)}
                              className={cn(
                                "motion-color flex cursor-pointer items-start gap-compact rounded-control border p-snug",
                                elegida ? "border-action bg-action-soft" : "border-line hover:border-line-strong",
                              )}
                            >
                              <Checkbox
                                checked={elegida}
                                onCheckedChange={() => cambiarUnidades(elegida ? unidades.filter((x) => x !== u.id) : [...unidades, u.id])}
                                className="mt-0.5"
                              />
                              <span className="flex min-w-0 flex-col">
                                <span className="truncate text-label">{getUnitDisplayLabel(u, i + 1)}</span>
                                <span className="text-meta text-ink-muted">
                                  {porHacer === 0 ? "Todo completado" : cantidad(porHacer, "tarea por hacer", "tareas por hacer")}
                                </span>
                              </span>
                            </label>
                          )
                        })}
                      </div>
                    )}
                  </div>
                ) : null}
              </>
            ) : null}

            {/* Lo elegido en «Dónde» vale para lo que sigue: arriba y grande en los dos pasos. */}
            {paso > 0 && piso ? (
              <ContextHeader
                icon={MapPin}
                title={piso.name}
                description={textoDeLocales(nombresDeUnidades(unidades))}
                action={
                  <Button
                    variant="outline"
                    size="compact"
                    aria-label="Cambiar el nivel o los locales"
                    disabled={guardando}
                    onClick={() => {
                      setError(null)
                      setPaso(0)
                    }}
                  >
                    Cambiar
                  </Button>
                }
              />
            ) : null}

            {paso === 1 && piso ? (
              <>
                <div className="flex flex-col gap-compact">
                  {rubros.length <= RUBROS_EN_PESTANAS ? (
                    <Segmented
                      label="Rubro"
                      value={rubroVigente ?? ""}
                      onValueChange={setRubroId}
                      className="relative max-w-full self-start overflow-x-auto"
                      options={rubros.map((r) => ({
                        value: r.id,
                        label: (
                          <span className="flex items-center gap-related whitespace-nowrap">
                            {r.name}
                            {cuantasEn(r.id) > 0 ? (
                              <span className="rounded-pill bg-action px-1.5 text-micro text-action-ink tabular-nums">{cuantasEn(r.id)}</span>
                            ) : null}
                          </span>
                        ),
                      }))}
                    />
                  ) : (
                    <Field label="Rubro">
                      <Select value={rubroVigente ?? undefined} onValueChange={setRubroId}>
                        {rubros.map((r) => (
                          <SelectItem key={r.id} value={r.id}>
                            {cuantasEn(r.id) > 0 ? `${r.name} (${cantidad(cuantasEn(r.id), "cargada", "cargadas")})` : r.name}
                          </SelectItem>
                        ))}
                      </Select>
                    </Field>
                  )}
                </div>
                {unidades.length > 1 && tareas.some((t) => getAssignedSelectedUnitIdsForTask(t.id, unidades, assignmentsByUnit).length < unidades.length) ? (
                  <Notice tone="info">Algunas tareas no están en todos los locales elegidos: en esas se aplica solo donde corresponde.</Notice>
                ) : null}
                {rubro ? (
                  <>
                    <div className="flex items-center justify-between gap-snug">
                      <h4 className="text-section">{rubro.name}</h4>
                      {tareas.length > 1 ? (
                        <Button
                          variant="ghost"
                          size="compact"
                          onClick={() =>
                            tareas.forEach((t) => {
                              const b = borradorDe(rubro.id, t.id)
                              if (unidadesConFaltantes(subtareas, b, b.targetUnitIds, t.id).length === 0 && b.targetUnitIds.length > 0)
                                actualizar(rubro.id, t.id, { taskStatus: "completed" })
                            })
                          }
                        >
                          <Icon icon={CheckCircle2} /> Marcar todas completadas
                        </Button>
                      ) : null}
                    </div>
                    {tareas.length === 0 ? (
                      <p className="text-body text-ink-muted">No hay tareas para cargar en los locales elegidos.</p>
                    ) : (
                      <ul className="flex flex-col divide-y divide-line">
                        {tareas.map((t) => {
                          const b = borradorDe(rubro.id, t.id)
                          return (
                            <TareaDeLaCarga
                              key={`${rubro.id}-${t.id}`}
                              tareaId={t.id}
                              nombre={t.name}
                              borrador={b}
                              unidades={sortUnitIdsByDisplayOrder(getAssignedSelectedUnitIdsForTask(t.id, unidades, assignmentsByUnit), ordenDeUnidades)}
                              etiquetaDeUnidad={etiquetaDeUnidad}
                              yaCompletada={(unidadId) => isUnitTaskLoaded(cargadas, unidadId, t.id)}
                              subtareas={subtareas}
                              alCambiar={(cambio) => actualizar(rubro.id, t.id, cambio)}
                            />
                          )
                        })}
                      </ul>
                    )}
                  </>
                ) : null}
              </>
            ) : null}

            {paso === 2 && piso ? (
              cargado.length === 0 ? (
                <Notice tone="caution" title="Todavía no marcaste ninguna tarea">
                  Volvé al paso anterior y elegí el estado de lo que se hizo.
                </Notice>
              ) : (
                <div className="flex flex-col gap-group">
                  <p className="text-label">
                    {cantidad(cargado.length, "tarea", "tareas")} en {cantidad(new Set(cargado.map((c) => c.rubro.id)).size, "rubro", "rubros")}
                  </p>
                  {bloqueadasSinMotivo.length > 0 ? (
                    <Notice tone="caution">
                      {bloqueadasSinMotivo.length === 1
                        ? "Hay 1 tarea bloqueada sin motivo. Contar por qué ayuda a destrabarla más rápido."
                        : `Hay ${bloqueadasSinMotivo.length} tareas bloqueadas sin motivo. Contar por qué ayuda a destrabarlas más rápido.`}
                    </Notice>
                  ) : null}
                  <ul className="flex flex-col divide-y divide-line rounded-control border border-line">
                    {cargado.map(({ rubro: r, tareaId, b }) => (
                      <li key={`${r.id}-${tareaId}`} className="flex flex-col gap-compact px-group py-snug sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="text-label">{nombreDeTarea.get(tareaId) ?? "Tarea"}</p>
                          <p className="text-meta text-ink-muted">
                            {[r.name, dondeVaLaTarea(nombresDeUnidades(b.targetUnitIds), unidades.length)].filter(Boolean).join(" · ")}
                            {subtareasMarcadas(tareaId, b)}
                            {b.photos.length > 0 ? ` · ${cantidad(b.photos.length, "foto", "fotos")}` : ""}
                          </p>
                        </div>
                        <Badge tone={TONO[b.taskStatus]} className="self-start rounded-compact sm:self-auto">
                          {ETIQUETA[b.taskStatus]}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            ) : null}

            {error ? (
              <p role="alert" className="text-body text-fn-danger">
                {error}
              </p>
            ) : null}
          </div>
          <WizardFooter
            className="mt-auto"
            current={paso}
            total={PASOS.length}
            onBack={() => {
              setError(null)
              setPaso((p) => Math.max(0, p - 1))
            }}
            onNext={siguiente}
            loading={guardando}
            finishLabel={guardando && estadoDelGuardado ? estadoDelGuardado : "Guardar avance"}
            secondary={
              cargado.length > 0 ? (
                <p className="hidden text-meta text-ink-muted sm:block" aria-live="polite">
                  {cantidad(cargado.length, "tarea cargada", "tareas cargadas")} · Borrador guardado
                </p>
              ) : null
            }
          />
        </div>
      </div>

      <ConfirmDialog
        open={cambioPendiente !== null}
        onOpenChange={(abierto) => (abierto ? null : setCambioPendiente(null))}
        title="¿Cambiar dónde se cargó?"
        description={cambioPendiente?.aviso ?? ""}
        confirmLabel="Cambiar"
        tone="danger"
        onConfirm={() => {
          cambioPendiente?.aplicar()
          setCambioPendiente(null)
        }}
      />

      <ConfirmDialog
        open={cancelando}
        onOpenChange={setCancelando}
        title="¿Cancelar la carga de avance?"
        description="Se pierde todo lo que cargaste, con sus notas y fotos. No se puede deshacer."
        confirmLabel="Descartar carga"
        cancelLabel="Seguir cargando"
        tone="danger"
        onConfirm={cancelar}
      />
    </section>
  )
}
