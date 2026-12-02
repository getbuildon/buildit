"use client"

import { useMemo, useState } from "react"
import { ChevronDown, ChevronRight, ListChecks } from "lucide-react"
import { Icon } from "@/library/atoms/icon/Icon"
import { cn } from "@/library/lib/cn"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import {
  InitialWorkStatusLegend,
  InitialWorkStatusPicker,
} from "@/components/projects/new/InitialWorkStatusPicker"
import {
  applyRubroInitialStatus,
  deriveRubroInitialStatus,
  getTaskInitialStatus,
  type InitialWorkTaskStatus,
} from "@/lib/projects/initialWorkStatus"
import {
  getGroupDisplayStats,
  type CreateProjectDraft,
  type RubroGroupDraft,
  type RubroItemDraft,
} from "@/lib/projects/createProjectDraft"

type CreateProjectWorkStatusStepProps = {
  draft: CreateProjectDraft
  onChange: (patch: Partial<CreateProjectDraft>) => void
}

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`

function ExpandIcon({ expanded }: { expanded: boolean }) {
  return (
    <Icon
      icon={expanded ? ChevronDown : ChevronRight}
      size="sm"
      className="shrink-0 text-ink-muted"
    />
  )
}

function WorkStatusTaskRow({
  taskNumber,
  taskName,
  status,
  onChangeStatus,
}: {
  taskNumber: string
  taskName: string
  status: InitialWorkTaskStatus
  onChangeStatus: (status: InitialWorkTaskStatus) => void
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-compact text-body">
      <span className="flex min-w-0 flex-1 items-baseline gap-compact">
        <span className="shrink-0 text-meta text-ink-muted tabular-nums">{taskNumber}</span>
        <span className="min-w-0 truncate text-ink-muted">{taskName}</span>
      </span>
      <InitialWorkStatusPicker
        size="sm"
        value={status}
        onChange={onChangeStatus}
        ariaLabel={`Estado de ${taskName}`}
      />
    </li>
  )
}

function WorkStatusRubroSection({
  rubro,
  rubroNumber,
  statuses,
  onChangeStatuses,
}: {
  rubro: RubroItemDraft
  rubroNumber: string
  statuses: Record<string, InitialWorkTaskStatus>
  onChangeStatuses: (statuses: Record<string, InitialWorkTaskStatus>) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const namedTasks = rubro.tasks.filter((task) => task.name.trim())
  const rubroStatus = deriveRubroInitialStatus(rubro, statuses)
  const rubroName = rubro.name.trim()

  if (namedTasks.length === 0) return null

  return (
    <li className="flex flex-col gap-compact px-group py-snug">
      <div className="flex flex-wrap items-center justify-between gap-compact">
        <button
          type="button"
          onClick={() => setExpanded((current) => !current)}
          aria-expanded={expanded}
          className="focus-ring flex min-w-0 flex-1 cursor-pointer items-center gap-compact rounded-box text-left"
        >
          <ExpandIcon expanded={expanded} />
          <span className="min-w-0">
            <span className="text-label">
              {rubroNumber} {rubroName}
            </span>{" "}
            <span className="text-meta text-ink-muted">
              ({plural(namedTasks.length, "tarea", "tareas")})
            </span>
          </span>
        </button>
        <InitialWorkStatusPicker
          value={rubroStatus}
          onChange={(status) =>
            onChangeStatuses(applyRubroInitialStatus(rubro, status, statuses))
          }
          ariaLabel={`Estado de ${rubroName}`}
        />
      </div>

      {expanded ? (
        <ul className="flex flex-col gap-related pl-block">
          {namedTasks.map((task, taskIndex) => (
            <WorkStatusTaskRow
              key={task.id}
              taskNumber={`${rubroNumber}.${taskIndex + 1}`}
              taskName={task.name.trim()}
              status={getTaskInitialStatus(task.id, statuses)}
              onChangeStatus={(status) =>
                onChangeStatuses({ ...statuses, [task.id]: status })
              }
            />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

function WorkStatusGroupSection({
  group,
  groupNumber,
  statuses,
  onChangeStatuses,
}: {
  group: RubroGroupDraft
  groupNumber: number
  statuses: Record<string, InitialWorkTaskStatus>
  onChangeStatuses: (statuses: Record<string, InitialWorkTaskStatus>) => void
}) {
  const [expanded, setExpanded] = useState(groupNumber === 1)
  const stats = getGroupDisplayStats(group)
  const visibleRubros = group.rubros.filter((rubro) =>
    rubro.tasks.some((task) => task.name.trim()),
  )

  if (visibleRubros.length === 0) return null

  return (
    <li className="overflow-hidden rounded-control border border-line">
      <button
        type="button"
        onClick={() => setExpanded((current) => !current)}
        aria-expanded={expanded}
        className={cn(
          "focus-ring flex w-full cursor-pointer items-center gap-snug bg-action-soft px-group py-compact text-left",
          expanded && "border-b border-line",
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-label">
            {groupNumber}. {group.name.trim() || "Grupo sin nombre"}
          </span>
          <span className="block text-meta text-ink-muted">
            {plural(stats.rubros, "rubro", "rubros")} · {plural(stats.tareas, "tarea", "tareas")}
          </span>
        </span>
        <ExpandIcon expanded={expanded} />
      </button>

      {expanded ? (
        <ul className="divide-y divide-line bg-canvas-raised">
          {visibleRubros.map((rubro, rubroIndex) => (
            <WorkStatusRubroSection
              key={rubro.id}
              rubro={rubro}
              rubroNumber={`${groupNumber}.${rubroIndex + 1}`}
              statuses={statuses}
              onChangeStatuses={onChangeStatuses}
            />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

export function CreateProjectWorkStatusStep({
  draft,
  onChange,
}: CreateProjectWorkStatusStepProps) {
  const statuses = draft.taskInitialStatuses

  const visibleGroups = useMemo(
    () =>
      draft.groups.filter((group) =>
        group.rubros.some((rubro) => rubro.tasks.some((task) => task.name.trim())),
      ),
    [draft.groups],
  )

  const setStatuses = (taskInitialStatuses: Record<string, InitialWorkTaskStatus>) => {
    onChange({ taskInitialStatuses })
  }

  return (
    <div className="flex flex-col gap-group">
      <p className="text-body text-ink-muted">
        Indicá el estado actual de los rubros para empezar el seguimiento desde la situación
        real de la obra. Todo arranca como «Sin iniciar»: marcá solo lo que ya está
        completado o en proceso.
      </p>

      <InitialWorkStatusLegend />

      {visibleGroups.length === 0 ? (
        <div className="rounded-control border border-dashed border-line">
          <EmptyState
            icon={ListChecks}
            size="compact"
            title="Todavía no hay rubros con tareas"
            description="Volvé al paso anterior para agregarlos."
          />
        </div>
      ) : (
        <ol className="flex flex-col gap-snug">
          {visibleGroups.map((group, groupIndex) => (
            <WorkStatusGroupSection
              key={group.id}
              group={group}
              groupNumber={groupIndex + 1}
              statuses={statuses}
              onChangeStatuses={setStatuses}
            />
          ))}
        </ol>
      )}
    </div>
  )
}
