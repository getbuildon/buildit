import type {
  TrabajoDiarioTaskAttachment,
  TrabajoDiarioTaskDetail,
  TrabajoDiarioTaskHistoryItem,
  TrabajoDiarioTaskHistoryStatus,
} from "@/app/project/[projectId]/trabajo-diario/actions"
import { formatArgentinaDateTime, formatArgentinaLongDate } from "@/lib/datetime/argentinaDateTime"
import { mapProgressStatus } from "@/lib/projects/armarTrabajoDiario"
import { getUnitLabelInFloor } from "@/lib/projects/floorLabels"

/**
 * Arma el detalle de un trabajo cargado (lo que se ve al tocarlo en la lista) a partir de
 * las filas de la base. Lo usan los dos caminos: la server action
 * (getTrabajoDiarioTaskDetail) y el servidor de datos (GET /obras/:id/avances/:avance).
 */

/** En el historial, el avance certificado sigue siendo el avance «Completado». */
export function mapHistoryWorkStatus(
  status: string,
  progressState: string,
): Exclude<TrabajoDiarioTaskHistoryStatus, "Certificada"> {
  if (status === "rejected") return "Bloqueado"
  if (progressState === "completed" || status === "approved") return "Completado"
  return "En Proceso"
}

type FilaDeHistorial = {
  id: string
  status: string
  progress_state: string
  comment: string | null
  created_at: string
  submitted_at: string | null
  created_by: string
}

export type CrudosDelDetalle = {
  avance: {
    id: string
    unit_id: string
    /** Vienen del servidor de datos: hacen falta para cambiar el estado sin señal. */
    floor_id?: string | null
    task_id?: string
    category_id?: string
    status: string
    progress_state: string
    comment: string | null
    created_at: string
    submitted_at: string | null
    rubro: string | null
    tarea: string | null
    piso: { name: string; identifier: string | null } | null
  }
  /** Unidades del piso del avance, en orden (para la etiqueta «Unidad 1A»). null: sin piso. */
  unidadesDelPiso: { id: string; code: string | null }[] | null
  /** Sin permiso de ver el historial, viene vacío. */
  historial: FilaDeHistorial[]
  validaciones: { id: string; validated_by: string; validated_at: string; comment: string | null }[]
  /** Tildes y destildes de las subtareas (del más nuevo al más viejo). Puede no venir (copias viejas). */
  tildes?: { id: string; progress_state: string; created_at: string; created_by: string; subtarea: string }[]
  adjuntos: Record<string, TrabajoDiarioTaskAttachment[]>
  /** Nombre para mostrar de cada autor o certificador. */
  nombres: Record<string, string>
  veHistorial: boolean
}

export function armarDetalleDeTrabajo(crudos: CrudosDelDetalle): TrabajoDiarioTaskDetail {
  const { avance } = crudos
  const nombre = (id: string) => crudos.nombres[id] ?? "Usuario"

  let unitLabel = "—"
  if (crudos.unidadesDelPiso) {
    const codigo = getUnitLabelInFloor(crudos.unidadesDelPiso, avance.unit_id)
    unitLabel = codigo === "—" ? "—" : `Unidad ${codigo}`
  }

  const deAvances: TrabajoDiarioTaskHistoryItem[] = crudos.historial.map((fila) => {
    const cuando = fila.submitted_at ?? fila.created_at
    return {
      id: fila.id,
      status: mapHistoryWorkStatus(fila.status, fila.progress_state),
      comment: fila.comment,
      occurredAt: cuando,
      formattedDate: formatArgentinaDateTime(cuando),
      authorName: nombre(fila.created_by),
      attachments: crudos.adjuntos[fila.id] ?? [],
    }
  })
  const deCertificaciones: TrabajoDiarioTaskHistoryItem[] = crudos.validaciones.map((v) => ({
    id: `certification-${v.id}`,
    status: "Certificada",
    comment: v.comment,
    occurredAt: v.validated_at,
    formattedDate: formatArgentinaDateTime(v.validated_at),
    authorName: nombre(v.validated_by),
    attachments: [],
  }))

  const masNuevoPrimero = (a: TrabajoDiarioTaskHistoryItem, b: TrabajoDiarioTaskHistoryItem) =>
    new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
  const historial = crudos.veHistorial ? [...deAvances, ...deCertificaciones].sort(masNuevoPrimero) : []

  // Lo de arriba del detalle (comentario, fotos, quién) sale del último cambio de estado.
  const ultimo = historial[0]
  const anteriores = historial.slice(1).map((item) => ({ ...item }))

  // Las subtareas se guardan con la misma hora y autor que su cambio de estado: así se
  // agrupan con él. Las que no tienen cambio en la lista (tildes sueltos de antes, o las del
  // último cambio, que está arriba) van como una línea propia, agrupadas por hora y autor.
  const autorDe = new Map(crudos.historial.map((f) => [f.id, f.created_by]))
  const sueltas = new Map<string, TrabajoDiarioTaskHistoryItem>()
  if (crudos.veHistorial) {
    for (const t of [...(crudos.tildes ?? [])].reverse()) {
      const cuando = new Date(t.created_at).getTime()
      const marca = { nombre: t.subtarea, hecha: t.progress_state === "completed" }
      const delCambio = anteriores.find(
        (item) => autorDe.get(item.id) === t.created_by && new Date(item.occurredAt).getTime() === cuando,
      )
      if (delCambio) {
        delCambio.subtareas = [...(delCambio.subtareas ?? []), marca]
        continue
      }
      const clave = `${t.created_by}:${cuando}`
      const grupo = sueltas.get(clave)
      if (grupo) grupo.subtareas = [...(grupo.subtareas ?? []), marca]
      else
        sueltas.set(clave, {
          id: `subtareas-${t.id}`,
          status: "En Proceso",
          comment: null,
          occurredAt: t.created_at,
          formattedDate: formatArgentinaDateTime(t.created_at),
          authorName: nombre(t.created_by),
          attachments: [],
          subtareas: [marca],
          soloSubtareas: true,
        })
    }
  }

  const cuando = ultimo?.occurredAt ?? avance.submitted_at ?? avance.created_at
  return {
    entryId: avance.id,
    unitId: avance.unit_id,
    taskId: avance.task_id ?? null,
    taskName: avance.tarea ?? "Tarea",
    rubroName: avance.rubro ?? "Rubro",
    floorName: avance.piso?.name ?? "—",
    floorIdentifier: avance.piso?.identifier ?? null,
    unitLabel,
    occurredAt: cuando,
    formattedLongDate: formatArgentinaLongDate(cuando),
    registeredByName: ultimo?.authorName ?? "Usuario",
    status: mapProgressStatus(avance.status, avance.progress_state),
    comment: ultimo ? ultimo.comment : avance.comment,
    attachments: ultimo?.attachments ?? [],
    history: [...anteriores, ...sueltas.values()].sort(masNuevoPrimero),
  }
}
