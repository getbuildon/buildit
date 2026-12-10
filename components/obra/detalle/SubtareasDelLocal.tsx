"use client"

import { useQuery } from "@tanstack/react-query"
import { CheckCircle2, CloudOff } from "lucide-react"
import { useMemo, useState } from "react"

import { Button } from "@/library/atoms/button/Button"
import { Checkbox } from "@/library/atoms/checkbox/Checkbox"
import { Icon } from "@/library/atoms/icon/Icon"
import { Progress } from "@/library/atoms/progress/Progress"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { cn } from "@/library/lib/cn"

import { getSubtareasDelLocal, saveSubtareasDelLocal } from "@/app/project/[projectId]/trabajo-diario/subtareas"
import { useAuth } from "@/context/AuthContextSupabase"
import { claves, FRESCO_MS } from "@/lib/api/claves"
import { descartarDeLaCola, encolarSubtareas, type SubtareasEnCola } from "@/lib/api/cola"
import { apiDisponible } from "@/lib/api/navegador"
import { useColaDeObra } from "@/lib/api/useColaDeObra"
import { useLectura } from "@/lib/api/useLectura"
import { subtareasConEstado, type SubtareasDelLocal as Datos, type TildeDeSubtarea } from "@/lib/projects/subtareas"

/**
 * La lista de chequeo de una tarea en un local, dentro del detalle del trabajo. Cada tilde se
 * guarda al instante (con el servidor de datos, por la cola: anda sin señal). Al quedar todas
 * hechas y la tarea sin completar, sugiere marcarla completa; no lo hace sola.
 * No cuentan para el avance ni se certifican (etapa 1 de docs/plan-etapa-2/subtareas.md).
 */
export function SubtareasDelLocal({
  projectId,
  unitId,
  taskId,
  puedeTildar,
  tareaCompleta,
  onCompletarTarea,
}: {
  projectId: string
  unitId: string
  taskId: string
  puedeTildar: boolean
  /** Completada o certificada: no hace falta sugerir nada. */
  tareaCompleta: boolean
  /** Abre el cambio de estado con «Completado» elegido. Sin esto no se sugiere. */
  onCompletarTarea?: () => void
}) {
  const { user } = useAuth()
  const userId = user?.id ?? ""
  const conApi = apiDisponible()

  const api = useLectura<Datos>({
    clave: claves.subtareasDelLocal(userId, projectId, unitId, taskId),
    ruta: `/obras/${projectId}/locales/${unitId}/tareas/${taskId}/subtareas`,
    userId,
    frescoMs: FRESCO_MS.subtareasDelLocal,
    habilitada: conApi,
  })
  const viejo = useQuery({
    queryKey: ["trabajo-diario", projectId, "subtareas", unitId, taskId],
    queryFn: () => getSubtareasDelLocal(projectId, unitId, taskId),
    enabled: !conApi,
  })
  const datos = conApi ? api.data : (viejo.data ?? undefined)
  const cargando = conApi ? api.isPending : viejo.isPending

  // Lo que todavía no llegó al servidor (sin señal o saliendo) manda sobre lo leído.
  const cola = useColaDeObra(userId, projectId)
  const enCola = useMemo(
    () =>
      cola
        .filter((item): item is SubtareasEnCola => item.tipo === "subtareas")
        .flatMap((item) => item.tildes.filter((t) => t.unidadId === unitId && t.tareaId === taskId)),
    [cola, unitId, taskId],
  )
  // Sin servidor de datos: lo tildado se ve al toque mientras se guarda.
  const [locales, setLocales] = useState<TildeDeSubtarea[]>([])
  const [error, setError] = useState<string | null>(null)

  const subtareas = subtareasConEstado(datos, [...enCola, ...locales])
  const hechas = subtareas.filter((sub) => sub.hecha).length
  const sinEnviar = enCola.length > 0

  if (cargando) {
    return (
      <div role="status" aria-busy className="flex flex-col gap-compact">
        <span className="sr-only">Cargando las subtareas…</span>
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-9" />
      </div>
    )
  }
  if (subtareas.length === 0) return null

  const tildar = async (subtareaId: string, hecha: boolean) => {
    if (!puedeTildar || !user) return
    setError(null)
    const tilde: TildeDeSubtarea = { id: crypto.randomUUID(), unidadId: unitId, tareaId: taskId, subtareaId, hecha }
    if (conApi) {
      const envioId = crypto.randomUUID()
      const resultado = await encolarSubtareas({ id: envioId, userId: user.id, obraId: projectId, hechoEn: new Date().toISOString(), tildes: [tilde] })
      if (resultado.estado === "rechazado") {
        await descartarDeLaCola(envioId)
        setError(resultado.error)
      }
      return
    }
    setLocales((actuales) => [...actuales, tilde])
    const resultado = await saveSubtareasDelLocal(projectId, [tilde])
    if (!resultado.ok) setError(resultado.error)
    await viejo.refetch()
    setLocales((actuales) => actuales.filter((t) => t.id !== tilde.id))
  }

  const todasHechas = hechas === subtareas.length

  return (
    <section aria-labelledby="subtareas-del-local" className="flex flex-col gap-snug">
      <div className="flex items-center gap-snug">
        <h3 id="subtareas-del-local" className="text-meta text-ink-muted">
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

      <ul className="flex flex-col overflow-hidden rounded-control border border-line">
        {subtareas.map((sub) => (
          <li key={sub.id} className="border-b border-line last:border-b-0">
            <label
              className={cn(
                "flex min-h-11 items-center gap-snug px-group py-related",
                puedeTildar ? "cursor-pointer hover:bg-canvas-sunken" : "cursor-default",
              )}
            >
              <Checkbox
                checked={sub.hecha}
                disabled={!puedeTildar}
                onCheckedChange={(valor) => void tildar(sub.id, valor === true)}
              />
              <span className={cn("text-body", sub.hecha ? "text-ink-muted line-through decoration-ink-subtle" : "text-ink")}>
                {sub.name}
              </span>
            </label>
          </li>
        ))}
      </ul>

      {error ? (
        <p role="alert" className="text-meta text-fn-danger">
          {error}
        </p>
      ) : null}

      {todasHechas && !tareaCompleta && onCompletarTarea ? (
        <div className="flex flex-wrap items-center gap-snug rounded-control bg-fn-ok-canvas px-group py-snug">
          <Icon icon={CheckCircle2} className="text-fn-ok" />
          <p className="min-w-0 flex-1 text-body">Están todas hechas. ¿Marcás la tarea como completada?</p>
          <Button size="compact" variant="outline" onClick={onCompletarTarea}>
            Marcar completada
          </Button>
        </div>
      ) : null}
    </section>
  )
}
