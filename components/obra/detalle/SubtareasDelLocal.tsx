"use client"

import { useQuery } from "@tanstack/react-query"
import { CheckCircle2, CloudOff } from "lucide-react"
import { useMemo, type ReactNode } from "react"

import { Button } from "@/library/atoms/button/Button"
import { Checkbox } from "@/library/atoms/checkbox/Checkbox"
import { Icon } from "@/library/atoms/icon/Icon"
import { Progress } from "@/library/atoms/progress/Progress"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { cn } from "@/library/lib/cn"

import { getSubtareasDelLocal } from "@/app/project/[projectId]/trabajo-diario/subtareas"
import { useAuth } from "@/context/AuthContextSupabase"
import { claves, FRESCO_MS } from "@/lib/api/claves"
import { type AvanceEnCola, type SubtareasEnCola } from "@/lib/api/cola"
import { apiDisponible } from "@/lib/api/navegador"
import { useColaDeObra } from "@/lib/api/useColaDeObra"
import { useLectura } from "@/lib/api/useLectura"
import { subtareasConEstado, type SubtareasDelLocal as Datos, type TildeDeSubtarea } from "@/lib/projects/subtareas"

export type SubtareaConEstado = { id: string; name: string; hecha: boolean }

/**
 * Las subtareas de una tarea en un local, con cuáles están hechas. Lo que todavía está en la
 * cola del dispositivo (un cambio de estado sin enviar) cuenta como lo último.
 * Se marcan dentro de «Editar Estado», junto con el cambio (docs/plan-etapa-2/subtareas.md).
 */
export function useSubtareasDelLocal({ projectId, unitId, taskId }: { projectId: string; unitId: string; taskId: string | null }) {
  const { user } = useAuth()
  const userId = user?.id ?? ""
  const conApi = apiDisponible()
  const tarea = taskId ?? ""

  const api = useLectura<Datos>({
    clave: claves.subtareasDelLocal(userId, projectId, unitId, tarea),
    ruta: `/obras/${projectId}/locales/${unitId}/tareas/${tarea}/subtareas`,
    userId,
    frescoMs: FRESCO_MS.subtareasDelLocal,
    habilitada: conApi && Boolean(taskId),
  })
  const viejo = useQuery({
    queryKey: ["trabajo-diario", projectId, "subtareas", unitId, tarea],
    queryFn: () => getSubtareasDelLocal(projectId, unitId, tarea),
    enabled: !conApi && Boolean(taskId),
  })
  const datos = conApi ? api.data : (viejo.data ?? undefined)
  const cargando = Boolean(taskId) && (conApi ? api.isPending : viejo.isPending)

  const cola = useColaDeObra(userId, projectId)
  const enCola = useMemo<TildeDeSubtarea[]>(
    () =>
      cola.flatMap((item) => {
        if (item.error) return []
        if (item.tipo === "subtareas") {
          return (item as SubtareasEnCola).tildes.filter((t) => t.unidadId === unitId && t.tareaId === tarea)
        }
        if (item.tipo === "avance") {
          return (item as AvanceEnCola).tareas
            .filter((t) => t.tareaId === tarea)
            .flatMap((t) => t.unidades.filter((u) => u.unidadId === unitId).flatMap((u) => u.subtareas ?? []))
            .map((s) => ({ ...s, unidadId: unitId, tareaId: tarea }))
        }
        if (item.tipo !== "cambio") return []
        const t = (item as AvanceEnCola).tareas[0]
        if (!t || t.tareaId !== tarea || t.unidades[0]?.unidadId !== unitId) return []
        return (t.subtareas ?? []).map((s) => ({ id: s.id, unidadId: unitId, tareaId: tarea, subtareaId: s.subtareaId, hecha: s.hecha }))
      }),
    [cola, unitId, tarea],
  )

  const subtareas: SubtareaConEstado[] = subtareasConEstado(datos, enCola)
  return { subtareas, cargando, sinEnviar: enCola.length > 0, releer: () => void (conApi ? api.refetch() : viejo.refetch()) }
}

/**
 * La lista de chequeo de una tarea en un local. Sin `alCambiar` es de solo lectura (al abrir
 * el detalle); con `alCambiar`, se tilda (en «Editar Estado»).
 */
export function SubtareasDelLocal({
  subtareas,
  cargando,
  sinEnviar,
  alCambiar,
  deshabilitada,
  aviso,
  sugerencia,
}: {
  subtareas: SubtareaConEstado[]
  cargando: boolean
  sinEnviar?: boolean
  /** Editable: marcar o desmarcar una subtarea (todavía sin guardar). */
  alCambiar?: (subtareaId: string, hecha: boolean) => void
  /** Editable, pero bloqueada por el estado elegido. */
  deshabilitada?: boolean
  /** Una línea debajo de la lista (por qué está bloqueada, qué falta). */
  aviso?: ReactNode
  /** Con todas hechas: el atajo para completar la tarea. */
  sugerencia?: { texto: string; accion?: { etiqueta: string; alHacer: () => void } }
}) {
  if (cargando) {
    return (
      // La misma forma que la lista: título con barra y cantidad, y las filas (con casilla si se pueden tildar).
      <div role="status" aria-busy className="flex flex-col gap-snug">
        <span className="sr-only">Cargando las subtareas…</span>
        <div className="flex items-center gap-snug">
          <Skeleton shape="text" className="h-[1lh] w-20 text-label" />
          <Skeleton className="h-1.5 max-w-32 flex-1" />
          <Skeleton shape="text" className="w-10" />
        </div>
        {alCambiar ? (
          <div className="flex flex-col overflow-hidden rounded-control border border-line">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex min-h-11 items-center gap-snug border-b border-line px-group py-related last:border-b-0">
                <Skeleton className="size-4 rounded-compact" />
                <Skeleton shape="text" className={i === 1 ? "w-2/5" : "w-3/5"} />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-related">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-compact">
                <Skeleton shape="circle" className="size-5" />
                <Skeleton shape="text" className={i === 1 ? "w-2/5" : "w-3/5"} />
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }
  if (subtareas.length === 0) return null

  const hechas = subtareas.filter((sub) => sub.hecha).length
  const editable = Boolean(alCambiar) && !deshabilitada
  const todasHechas = hechas === subtareas.length

  return (
    <section aria-labelledby="subtareas-del-local" className="flex flex-col gap-snug">
      <div className="flex items-center gap-snug">
        <h3 id="subtareas-del-local" className={alCambiar ? "text-label" : "text-meta text-ink-muted"}>
          Subtareas
        </h3>
        <Progress
          value={(hechas / subtareas.length) * 100}
          label="Subtareas hechas"
          tone="ok"
          size="thin"
          className="max-w-32 flex-1"
        />
        <span className="text-meta tabular-nums text-ink-muted">
          {hechas} de {subtareas.length}
        </span>
        {sinEnviar ? (
          <span className="ml-auto inline-flex items-center gap-related text-meta text-ink-muted">
            <Icon icon={CloudOff} size="xs" /> Sin enviar
          </span>
        ) : null}
      </div>

      {alCambiar ? (
        <ul className="flex flex-col overflow-hidden rounded-control border border-line">
          {subtareas.map((sub) => (
            <li key={sub.id} className="border-b border-line last:border-b-0">
              <label
                className={cn(
                  "flex min-h-11 items-center gap-snug px-group py-related",
                  editable ? "cursor-pointer hover:bg-canvas-sunken" : "cursor-default",
                )}
              >
                <Checkbox checked={sub.hecha} disabled={!editable} onCheckedChange={(valor) => alCambiar(sub.id, valor === true)} />
                <span className={cn("text-body", sub.hecha ? "text-ink-muted line-through decoration-ink-subtle" : "text-ink")}>
                  {sub.name}
                </span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        // Solo lectura: qué está hecho y qué falta, sin casillas para tocar.
        <ul className="flex flex-col gap-related">
          {subtareas.map((sub) => (
            <li key={sub.id} className="flex items-center gap-compact text-body">
              <Icon
                icon={CheckCircle2}
                size="sm"
                className={sub.hecha ? "text-fn-ok" : "text-ink-disabled"}
                label={sub.hecha ? "Hecha" : "Pendiente"}
              />
              <span className={sub.hecha ? "text-ink" : "text-ink-muted"}>{sub.name}</span>
            </li>
          ))}
        </ul>
      )}

      {aviso ? <p className="inline-flex items-center gap-related text-meta text-ink-muted">{aviso}</p> : null}

      {todasHechas && sugerencia ? (
        <div className="flex flex-wrap items-center gap-snug rounded-control bg-fn-ok-canvas px-group py-snug">
          <Icon icon={CheckCircle2} className="text-fn-ok" />
          <p className="min-w-0 flex-1 text-body">{sugerencia.texto}</p>
          {sugerencia.accion ? (
            <Button size="compact" variant="outline" onClick={sugerencia.accion.alHacer}>
              {sugerencia.accion.etiqueta}
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
