"use client"

import { AlertCircle } from "lucide-react"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { formatDate } from "@/library/foundations/format/format"
import type { CreateProjectStepId } from "@/lib/projects/createProjectSteps"
import { parseDraftDateString, type CreateProjectDraft } from "@/lib/projects/createProjectDraft"

type Props = {
  draft: CreateProjectDraft
  /** Volver al paso donde se carga cada cosa. */
  onEdit: (step: CreateProjectStepId) => void
}

const cantidad = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/** Último paso: todo lo cargado de un vistazo, con «Cambiar» para volver a cada parte. */
export function CreateProjectReviewStep({ draft, onEdit }: Props) {
  const enEjecucion = draft.workStage === "in_execution"
  const unidades = draft.floors.reduce((total, floor) => total + floor.units.length, 0)
  const rubros = draft.groups.reduce((total, group) => total + group.rubros.length, 0)
  const tareas = draft.groups.reduce((total, group) => total + group.rubros.reduce((n, rubro) => n + rubro.tasks.length, 0), 0)
  const marcadas = Object.values(draft.taskInitialStatuses).filter((estado) => estado !== "pending").length
  const inicio = parseDraftDateString(draft.startDate)
  const fin = parseDraftDateString(draft.endDate)

  const filas: { termino: string; valor: string; paso: CreateProjectStepId }[] = [
    {
      termino: "Obra",
      valor: [draft.projectName.trim() || "Sin nombre", draft.location.trim(), draft.totalSurface ? `${draft.totalSurface} m²` : ""]
        .filter(Boolean)
        .join(" · "),
      paso: "basic",
    },
    { termino: "Fechas", valor: inicio && fin ? `${formatDate(inicio)} → ${formatDate(fin)}` : "Sin fechas", paso: "basic" },
    {
      termino: "Etapa",
      valor: enEjecucion ? `En ejecución · ${cantidad(marcadas, "tarea ya marcada", "tareas ya marcadas")}` : "Todavía no empezó",
      paso: enEjecucion ? "work-status" : "basic",
    },
    {
      termino: "Estructura",
      valor: `${cantidad(draft.floors.length, "nivel", "niveles")} · ${cantidad(unidades, "local", "locales")}`,
      paso: "structure",
    },
    {
      termino: "Rubros",
      valor: `${cantidad(draft.groups.length, "grupo", "grupos")} · ${cantidad(rubros, "rubro", "rubros")} · ${cantidad(tareas, "tarea", "tareas")}`,
      paso: "tasks",
    },
    {
      termino: "Equipo",
      valor: draft.teamMembers.length > 0 ? cantidad(draft.teamMembers.length, "persona", "personas") : "Nadie más por ahora",
      paso: "team",
    },
  ]

  return (
    <div className="grid gap-snug">
      <ul className="grid gap-snug">
        {filas.map((fila) => (
          <li key={fila.termino} className="flex items-start justify-between gap-snug rounded-control border border-line p-group">
            <dl className="min-w-0">
              <dt className="text-meta text-ink-muted">{fila.termino}</dt>
              <dd className="text-body break-words">{fila.valor}</dd>
            </dl>
            <Button variant="ghost" size="compact" onClick={() => onEdit(fila.paso)}>
              Cambiar<span className="sr-only"> {fila.termino.toLowerCase()}</span>
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-body text-ink-muted">
        Todas las tareas se aplican a todos los locales. Las que no correspondan se quitan después en Configuración → Rubros por local.
      </p>
      {enEjecucion ? (
        <p className="flex items-center gap-compact text-body text-ink-muted">
          <Icon icon={AlertCircle} size="xs" /> El avance arranca desde lo que marcaste como hecho.
        </p>
      ) : null}
    </div>
  )
}
