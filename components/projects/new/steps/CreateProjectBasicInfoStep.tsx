"use client"

import { useEffect, useMemo, useRef } from "react"
import { Input } from "@/library/atoms/input/Input"
import { DatePicker } from "@/library/molecules/date-picker/DatePicker"
import { Field } from "@/library/molecules/field/Field"
import { InputGroup } from "@/library/molecules/input-group/InputGroup"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { CampoDeDireccion } from "@/components/CampoDeDireccion"
import { CreateProjectImageUpload } from "@/components/projects/new/CreateProjectImageUpload"
import { PlanSurfaceLimitNotice } from "@/components/projects/new/PlanSurfaceLimitNotice"
import type { BasicInfoFieldErrors } from "@/lib/projects/createProjectBasicValidation"
import { addDaysToDraftDate } from "@/lib/projects/createProjectBasicValidation"
import {
  formatDraftDateString,
  parseDraftDateString,
  type CreateProjectDraft,
  type ProjectWorkStage,
} from "@/lib/projects/createProjectDraft"
import type { ProjectCoverImageDraft } from "@/lib/projects/projectCoverPhoto.client"
import {
  isTotalSurfaceOverPlanLimit,
  parseTotalSurfaceM2,
  scrollToStructureSurfaceLimitBanner,
} from "@/lib/projects/structureSurfaceLimits"
import {
  finalizeTotalSurfaceInput,
  normalizeTotalSurfaceInput,
} from "@/lib/projects/totalSurfaceInput"
import { misEmpresas } from "@/lib/api/obraNueva"

type Props = {
  draft: CreateProjectDraft
  onChange: (patch: Partial<CreateProjectDraft>) => void
  coverImage: ProjectCoverImageDraft | null
  onCoverImageChange: (value: ProjectCoverImageDraft | null) => void
  existingCoverUrl?: string | null
  onExistingCoverRemove?: () => void
  fieldErrors?: BasicInfoFieldErrors
  projectId?: string | null
  planSurfaceMaxM2?: number | null
}

export function CreateProjectBasicInfoStep({
  draft,
  onChange,
  coverImage,
  onCoverImageChange,
  existingCoverUrl = null,
  onExistingCoverRemove,
  fieldErrors = {},
  projectId = null,
  planSurfaceMaxM2 = null,
}: Props) {
  useEffect(() => {
    let cancelled = false

    void misEmpresas().then((data) => {
      if (cancelled || data.length === 0 || draft.companyId) return
      onChange({ companyId: data[0].id, companyName: data[0].name })
    })

    return () => {
      cancelled = true
    }
  }, [draft.companyId, onChange])

  // Memorizadas por texto: el selector de fecha compara por referencia.
  const startDate = useMemo(() => parseDraftDateString(draft.startDate), [draft.startDate])
  const endDate = useMemo(() => parseDraftDateString(draft.endDate), [draft.endDate])
  const minEndDate = useMemo(
    () => (startDate ? addDaysToDraftDate(startDate, 1) : undefined),
    [startDate],
  )
  const maxStartDate = useMemo(
    () => (endDate ? addDaysToDraftDate(endDate, -1) : undefined),
    [endDate],
  )
  const totalSurfaceOverPlan = useMemo(
    () => isTotalSurfaceOverPlanLimit(draft.totalSurface, planSurfaceMaxM2),
    [draft.totalSurface, planSurfaceMaxM2],
  )
  const wasOverPlanLimit = useRef(false)

  useEffect(() => {
    if (totalSurfaceOverPlan && !wasOverPlanLimit.current) {
      scrollToStructureSurfaceLimitBanner()
    }
    wasOverPlanLimit.current = totalSurfaceOverPlan
  }, [totalSurfaceOverPlan])

  return (
    <div className="flex flex-col gap-group">
      {totalSurfaceOverPlan && planSurfaceMaxM2 != null ? (
        <PlanSurfaceLimitNotice
          planSurfaceMaxM2={planSurfaceMaxM2}
          projectId={projectId}
          reportedSurfaceM2={parseTotalSurfaceM2(draft.totalSurface) ?? 0}
        />
      ) : null}

      <Field id="project-name" label="Nombre de la obra" required error={fieldErrors.projectName}>
        <Input
          name="project-name"
          placeholder="Ej. Edificio Las Palmas"
          value={draft.projectName}
          onChange={(e) => onChange({ projectName: e.target.value })}
        />
      </Field>

      <Field
        id="project-location"
        label="Dirección"
        optional
        description="Se usa también para el clima del portal de clientes."
      >
        <CampoDeDireccion
          name="project-location"
          placeholder="Calle, número y ciudad"
          value={draft.location}
          onChange={(location, ubicacion) => onChange({ location, ubicacion })}
        />
      </Field>

      <div className="grid gap-group sm:grid-cols-2">
        <Field id="project-start" label="Inicio" required error={fieldErrors.startDate}>
          <DatePicker
            value={startDate}
            max={maxStartDate}
            onChange={(date) => onChange({ startDate: formatDraftDateString(date) })}
          />
        </Field>

        <Field
          id="project-end"
          label="Fin estimado"
          required
          error={fieldErrors.endDate}
          description={fieldErrors.endDate ? undefined : duracionDeObra(startDate, endDate)}
        >
          <DatePicker
            value={endDate}
            min={minEndDate}
            onChange={(date) => onChange({ endDate: formatDraftDateString(date) })}
          />
        </Field>
      </div>

      <Field id="project-total-surface" label="Superficie total" required error={fieldErrors.totalSurface}>
        <InputGroup
          name="project-total-surface"
          inputMode="decimal"
          placeholder="Ej. 2.000,50"
          end="m²"
          value={draft.totalSurface}
          invalid={totalSurfaceOverPlan}
          onChange={(e) => onChange({ totalSurface: normalizeTotalSurfaceInput(e.target.value) })}
          onBlur={() => onChange({ totalSurface: finalizeTotalSurfaceInput(draft.totalSurface) })}
        />
      </Field>

      {/* La etapa es una pregunta más del formulario, en vez de una pantalla aparte antes de empezar. */}
      <div className="flex flex-col gap-compact">
        <p className="text-label">¿En qué etapa está?</p>
        <Segmented
          label="Etapa de la obra"
          value={draft.workStage}
          onValueChange={(valor) => onChange({ workStage: valor as ProjectWorkStage })}
          options={[
            { value: "not_started", label: "Todavía no empezó" },
            { value: "in_execution", label: "Ya está en ejecución" },
          ]}
          className="relative max-w-full self-start overflow-x-auto"
        />
        <p className="text-meta text-ink-muted">
          {draft.workStage === "in_execution" ? "Después vas a marcar qué rubros ya están hechos." : "Todo arranca sin iniciar."}
        </p>
      </div>

      <CreateProjectImageUpload
        value={coverImage}
        onChange={onCoverImageChange}
        existingCoverUrl={existingCoverUrl}
        onExistingCoverRemove={onExistingCoverRemove}
      />
    </div>
  )
}

/** «10 meses de obra.» entre inicio y fin; nada si falta alguna fecha. */
function duracionDeObra(inicio: Date | undefined, fin: Date | undefined): string | undefined {
  if (!inicio || !fin || fin <= inicio) return undefined
  const meses = (fin.getFullYear() - inicio.getFullYear()) * 12 + (fin.getMonth() - inicio.getMonth()) - (fin.getDate() < inicio.getDate() ? 1 : 0)
  if (meses >= 1) return `${meses} ${meses === 1 ? "mes" : "meses"} de obra.`
  const dias = Math.round((fin.getTime() - inicio.getTime()) / 86_400_000)
  return `${dias} ${dias === 1 ? "día" : "días"} de obra.`
}
