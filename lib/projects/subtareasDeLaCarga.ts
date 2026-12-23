import type { EscrituraEnCola } from "@/lib/api/cola"
import { getUnitTaskKey, type CargarAvanceTaskDraft } from "@/lib/projects/cargarAvance"

/**
 * Las subtareas dentro de «Cargar avance»: cuáles están hechas en cada unidad, contando lo que
 * la persona tildó en el borrador y lo que todavía espera en la cola del dispositivo.
 */

export type SubtareasDeLaObra = {
  /** Cuántas subtareas tiene cada tarea. */
  totales: Record<string, number>
  /** Cuántas hay hechas por `unidad:tarea`. */
  hechas: Record<string, number>
  /** Los nombres, en orden, por tarea. Falta en un servidor viejo: ahí no se pueden tildar. */
  lista?: Record<string, { id: string; name: string }[]>
  /** Cuáles están hechas por `unidad:tarea`, solo donde hay algunas y no todas. */
  marcadas?: Record<string, string[]>
}

type Borrador = Pick<CargarAvanceTaskDraft, "subtareas">

/** Las hechas que ya están guardadas (sin el borrador). */
function guardadas(datos: SubtareasDeLaObra, unidadId: string, tareaId: string): Set<string> {
  const lista = datos.lista?.[tareaId] ?? []
  const par = getUnitTaskKey(unidadId, tareaId)
  if ((datos.hechas[par] ?? 0) >= lista.length) return new Set(lista.map((s) => s.id))
  return new Set(datos.marcadas?.[par])
}

/** Las hechas en una unidad como se ven en la carga: lo guardado, con los tildes del borrador encima. */
export function hechasEnLaCarga(datos: SubtareasDeLaObra, borrador: Borrador, unidadId: string, tareaId: string): Set<string> {
  const hechas = guardadas(datos, unidadId, tareaId)
  for (const [id, hecha] of Object.entries(borrador.subtareas?.[unidadId] ?? {})) {
    if (hecha) hechas.add(id)
    else hechas.delete(id)
  }
  return hechas
}

/** Lo que cambia respecto de lo guardado: es lo que se manda. Una subtarea que ya no existe no viaja. */
export function tildesParaGuardar(datos: SubtareasDeLaObra | undefined, borrador: Borrador, unidadId: string, tareaId: string) {
  const elegidas = borrador.subtareas?.[unidadId]
  if (!datos?.lista || !elegidas) return []
  const antes = guardadas(datos, unidadId, tareaId)
  return (datos.lista[tareaId] ?? [])
    .filter((s) => elegidas[s.id] !== undefined && elegidas[s.id] !== antes.has(s.id))
    .map((s) => ({ subtareaId: s.id, hecha: elegidas[s.id]! }))
}

/** De las unidades pedidas, en cuáles faltan subtareas (ahí la tarea no se puede completar). */
export function unidadesConFaltantes(datos: SubtareasDeLaObra | undefined, borrador: Borrador, unidades: string[], tareaId: string): string[] {
  const total = datos?.totales[tareaId] ?? 0
  if (!datos || total === 0) return []
  if (!datos.lista) return unidades.filter((u) => (datos.hechas[getUnitTaskKey(u, tareaId)] ?? 0) < total)
  const lista = datos.lista[tareaId] ?? []
  return unidades.filter((u) => {
    const hechas = hechasEnLaCarga(datos, borrador, u, tareaId)
    return lista.some((s) => !hechas.has(s.id))
  })
}

/** Suma los tildes que esperan en la cola, en el orden en que se cargaron: es lo último que se hizo. */
export function conLosTildesDeLaCola(datos: SubtareasDeLaObra, cola: EscrituraEnCola[]): SubtareasDeLaObra {
  if (!datos.lista) return datos
  const porPar = new Map<string, { unidadId: string; tareaId: string; tildes: Record<string, boolean> }>()
  const sumar = (unidadId: string, tareaId: string, subtareaId: string, hecha: boolean) => {
    const par = getUnitTaskKey(unidadId, tareaId)
    const actual = porPar.get(par) ?? { unidadId, tareaId, tildes: {} }
    actual.tildes[subtareaId] = hecha
    porPar.set(par, actual)
  }
  for (const item of cola) {
    if (item.error || item.tipo === "certificacion") continue
    if (item.tipo === "subtareas") {
      for (const t of item.tildes) sumar(t.unidadId, t.tareaId, t.subtareaId, t.hecha)
      continue
    }
    for (const tarea of item.tareas) {
      for (const u of tarea.unidades) {
        for (const s of [...(u.subtareas ?? []), ...(tarea.subtareas ?? [])]) sumar(u.unidadId, tarea.tareaId, s.subtareaId, s.hecha)
      }
    }
  }
  if (porPar.size === 0) return datos
  const hechas = { ...datos.hechas }
  const marcadas = { ...datos.marcadas }
  for (const [par, { unidadId, tareaId, tildes }] of porPar) {
    const lista = datos.lista[tareaId] ?? []
    const juntas = hechasEnLaCarga(datos, { subtareas: { [unidadId]: tildes } }, unidadId, tareaId)
    const vigentes = lista.filter((s) => juntas.has(s.id)).map((s) => s.id)
    hechas[par] = vigentes.length
    marcadas[par] = vigentes
  }
  return { ...datos, hechas, marcadas }
}
