import type { TrabajoDiarioFloor, TrabajoDiarioRubroGroup } from "@/app/project/[projectId]/trabajo-diario/actions"
import { getLoadableUnitIdsForTask, type CargarAvanceTaskDraft } from "@/lib/projects/cargarAvance"

/** Lo cargado en cada tarea, por rubro: `borradores[rubroId][tareaId]`. */
export type BorradoresPorRubro = Record<string, Record<string, CargarAvanceTaskDraft>>

/** «Cargar avance» a medio hacer: lo que se guarda en el dispositivo (lib/borradores.ts). */
export type BorradorDeAvance = {
  paso: number
  pisoId: string | null
  unidades: string[]
  rubroId: string | null
  borradores: BorradoresPorRubro
}

/** Si la persona ya puso algo en una tarea (estado, nota o fotos). */
export const tieneAlgoCargado = (borradores: BorradoresPorRubro) =>
  Object.values(borradores).some((tareas) => Object.values(tareas).some((b) => b.taskStatus !== "pending" || b.comment.trim() !== "" || b.photos.length > 0))

const conContenido = (b: CargarAvanceTaskDraft) => tieneAlgoCargado({ r: { t: b } })

type ObraDeLaCarga = {
  floors: TrabajoDiarioFloor[]
  rubroGroups: TrabajoDiarioRubroGroup[]
  assignmentsByUnit: Record<string, string[]>
  cargadas: Set<string>
}

/**
 * Al agregar o sacar locales (del mismo nivel) se conserva lo cargado: solo se va lo de los
 * locales que se sacan. Los que se agregan no se suman solos a las tareas ya cargadas: nadie
 * dijo que ahí también se hizo. `sePierde` dice si hay que preguntar antes.
 */
export function conOtrosLocales(
  actual: BorradorDeAvance,
  unidades: string[],
  obra: ObraDeLaCarga,
): { borradores: BorradoresPorRubro; sacados: CargarAvanceTaskDraft[]; sePierde: boolean } {
  const quedan = depurarBorrador({ ...actual, unidades }, obra).valor.borradores
  const borradores: BorradoresPorRubro = {}
  const sacados: CargarAvanceTaskDraft[] = []
  let sePierde = false
  for (const [rubroId, tareas] of Object.entries(actual.borradores)) {
    for (const [tareaId, antes] of Object.entries(tareas)) {
      // Sin nada cargado no hay qué conservar: arranca de nuevo con todos los locales elegidos.
      if (!conContenido(antes)) continue
      const ahora = quedan[rubroId]?.[tareaId]
      if (!ahora) {
        sacados.push(antes)
        sePierde = true
        continue
      }
      if (antes.taskStatus !== "pending" && ahora.targetUnitIds.length < antes.targetUnitIds.length) sePierde = true
      const subtareas = antes.subtareas && Object.fromEntries(Object.entries(antes.subtareas).filter(([id]) => unidades.includes(id)))
      borradores[rubroId] = { ...borradores[rubroId], [tareaId]: { ...ahora, ...(subtareas ? { subtareas } : {}) } }
    }
  }
  return { borradores, sacados, sePierde }
}

/**
 * Un borrador puede tener días: mientras tanto otra persona pudo completar una tarea, o cambiar
 * los niveles, las unidades o los rubros de la obra. Deja solo lo que todavía se puede cargar y
 * dice cuántas tareas con algo cargado se sacaron.
 */
export function depurarBorrador(
  guardado: BorradorDeAvance,
  obra: ObraDeLaCarga,
): { valor: BorradorDeAvance; sacadas: number } {
  const piso = obra.floors.find((f) => f.id === guardado.pisoId) ?? null
  const delPiso = new Set(piso?.units.map((u) => u.id))
  const unidades = guardado.unidades.filter((id) => delPiso.has(id))
  const tareasDelRubro = new Map(obra.rubroGroups.flatMap((g) => g.rubros.map((r) => [r.id, new Set(r.tasks.map((t) => t.id))] as const)))

  const borradores: BorradoresPorRubro = {}
  let sacadas = 0
  for (const [rubroId, tareas] of Object.entries(guardado.borradores)) {
    for (const [tareaId, b] of Object.entries(tareas)) {
      const cargables = tareasDelRubro.get(rubroId)?.has(tareaId) ? getLoadableUnitIdsForTask(tareaId, unidades, obra.assignmentsByUnit, obra.cargadas) : []
      const destino = b.targetUnitIds.filter((id) => cargables.includes(id))
      // Sin dónde aplicarla ya no sirve; si la persona había sacado todas las unidades, sí.
      if (cargables.length === 0 || (b.targetUnitIds.length > 0 && destino.length === 0)) {
        if (tieneAlgoCargado({ [rubroId]: { [tareaId]: b } })) sacadas += 1
        continue
      }
      borradores[rubroId] = { ...borradores[rubroId], [tareaId]: { ...b, targetUnitIds: destino } }
    }
  }

  const paso = unidades.length === 0 ? 0 : tieneAlgoCargado(borradores) ? guardado.paso : Math.min(guardado.paso, 1)
  return { valor: { paso, pisoId: piso?.id ?? null, unidades, rubroId: guardado.rubroId, borradores }, sacadas }
}
