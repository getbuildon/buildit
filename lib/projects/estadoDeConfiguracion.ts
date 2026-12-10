import type { CreateProjectDraft } from "@/lib/projects/createProjectDraft"
import { getConfigBasicsFieldErrors } from "@/lib/projects/createProjectBasicValidation"
import { getStructureStepFieldErrors } from "@/lib/projects/createProjectStructureValidation"
import { getAllRubrosFromGroups, isManualRubroWeightOverLimit } from "@/lib/projects/rubroWeights"

/* Qué le falta a cada pestaña de la configuración y qué se perdería del avance al guardar. */

export type PestanaDeConfiguracion = "general" | "estructura" | "rubros" | "por-unidad"

/** Lo pendiente de cada pestaña, en frases cortas («3 locales sin m²»). */
export type EstadoDeLasPestanas = Record<PestanaDeConfiguracion, string[]>

const cantidad = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

export function estadoDeLasPestanas(input: {
  basics: { name: string; location: string; totalSurface: string; startDate: string; endDate: string }
  draft: CreateProjectDraft | null
  /** El mensaje del límite de superficie del plan, si se pasa. */
  limiteDelPlan: string | null
}): EstadoDeLasPestanas {
  const { basics, draft } = input
  const estado: EstadoDeLasPestanas = { general: [], estructura: [], rubros: [], "por-unidad": [] }

  const basicos = getConfigBasicsFieldErrors(basics)
  const faltan = Object.keys(basicos).length
  if (faltan > 0) estado.general.push(cantidad(faltan, "dato para completar", "datos para completar"))

  if (!draft) return estado

  // Estructura: los mismos errores que frenan el guardado, contados por tipo.
  const errores = getStructureStepFieldErrors({ ...draft, ...{ projectName: basics.name } })
  let niveles = 0
  let sinId = 0
  let sinM2 = 0
  for (const nivel of Object.values(errores)) {
    if (nivel.name || nivel.identifier) niveles += 1
    for (const local of Object.values(nivel.unitErrors ?? {})) {
      if (local.code) sinId += 1
      if (local.squareMeters) sinM2 += 1
    }
  }
  if (niveles > 0) estado.estructura.push(cantidad(niveles, "nivel para revisar", "niveles para revisar"))
  if (sinId > 0) estado.estructura.push(cantidad(sinId, "local con el ID para revisar", "locales con el ID para revisar"))
  if (sinM2 > 0) estado.estructura.push(cantidad(sinM2, "local sin m²", "locales sin m²"))
  if (input.limiteDelPlan) estado.estructura.push("Superficie por encima del plan")

  // Rubros: incidencias fijas que se pasan y rubros que no se pueden medir (sin tareas).
  const rubros = getAllRubrosFromGroups(draft.groups)
  if (isManualRubroWeightOverLimit(rubros)) estado.rubros.push("Las incidencias fijas se pasan del 100%")
  const sinTareas = rubros.filter((rubro) => rubro.tasks.every((tarea) => !tarea.name.trim())).length
  if (sinTareas > 0) estado.rubros.push(cantidad(sinTareas, "rubro sin tareas", "rubros sin tareas"))

  // Por unidad: locales a las que no les quedó ninguna tarea.
  const tareas = rubros.flatMap((rubro) => rubro.tasks.map((tarea) => tarea.id))
  if (tareas.length > 0) {
    const vacias = draft.floors
      .flatMap((nivel) => nivel.units)
      .filter((unidad) => {
        const excluidas = new Set(draft.unitTaskExclusions[unidad.id] ?? [])
        return tareas.every((tarea) => excluidas.has(tarea))
      }).length
    if (vacias > 0) estado["por-unidad"].push(cantidad(vacias, "local sin tareas", "locales sin tareas"))
  }

  return estado
}

/** Lo que el guardado tocaría de algo que ya tiene avance cargado. */
export type ImpactoSobreElAvance = {
  /** Unidades borradas con avance: el guardado no las deja borrar. */
  unidadesBorradas: string[]
  /** Tareas borradas con avance: el guardado no las deja borrar. */
  tareasBorradas: string[]
  /** «Pintura en 801»: tareas que se le quitan a una unidad que ya tenía avance en ellas. */
  quitadas: string[]
}

export function impactoSobreElAvance(input: {
  draft: CreateProjectDraft | null
  /** Unidad → tareas con avance (de la lectura). */
  conAvance: Record<string, string[]> | undefined
  /** Lo guardado hoy: unidad → tareas asignadas. */
  asignadas: Record<string, string[]>
  /** Para nombrar: id → código de unidad y id → nombre de tarea, de lo guardado. */
  nombreDeUnidad: Map<string, string>
  nombreDeTarea: Map<string, string>
}): ImpactoSobreElAvance {
  const vacio = { unidadesBorradas: [], tareasBorradas: [], quitadas: [] }
  const { draft, conAvance } = input
  if (!draft || !conAvance) return vacio

  const unidades = new Set(draft.floors.flatMap((nivel) => nivel.units.map((unidad) => unidad.id)))
  const tareas = new Set(draft.groups.flatMap((g) => g.rubros.flatMap((r) => r.tasks.map((t) => t.id))))

  const unidadesBorradas: string[] = []
  const tareasBorradas = new Set<string>()
  const quitadas: string[] = []

  for (const [unidad, conAvanceEnUnidad] of Object.entries(conAvance)) {
    const codigo = input.nombreDeUnidad.get(unidad)
    if (!codigo) continue
    if (!unidades.has(unidad)) {
      unidadesBorradas.push(codigo)
      continue
    }
    const excluidas = new Set(draft.unitTaskExclusions[unidad] ?? [])
    const antes = new Set(input.asignadas[unidad] ?? [])
    for (const tarea of conAvanceEnUnidad) {
      const nombre = input.nombreDeTarea.get(tarea)
      if (!nombre) continue
      if (!tareas.has(tarea)) {
        tareasBorradas.add(nombre)
        continue
      }
      // Solo lo que se quita ahora: lo que ya estaba quitado no es un cambio de este guardado.
      if (antes.has(tarea) && excluidas.has(tarea)) quitadas.push(`${nombre} en ${codigo}`)
    }
  }

  return { unidadesBorradas, tareasBorradas: [...tareasBorradas], quitadas }
}
