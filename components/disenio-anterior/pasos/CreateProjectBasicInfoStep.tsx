"use client"

// Diseño anterior, guardado mientras el cliente valida la propuesta. No se mantiene: se borra
// cuando se elija un diseño (ver components/disenio-anterior/InterruptorDeDiseno.tsx).

import { useEffect, useMemo, useRef } from "react"
import { MapPin } from "lucide-react"
import { Icon } from "@/library/atoms/icon/Icon"
import { Input } from "@/library/atoms/input/Input"
import { DatePicker } from "@/library/molecules/date-picker/DatePicker"
import { Field } from "@/library/molecules/field/Field"
import { InputGroup } from "@/library/molecules/input-group/InputGroup"
import { CreateProjectImageUpload } from "@/components/projects/new/CreateProjectImageUpload"
import { PlanSurfaceLimitNotice } from "@/components/projects/new/PlanSurfaceLimitNotice"
import type { BasicInfoFieldErrors } from "@/lib/projects/createProjectBasicValidation"
import { addDaysToDraftDate } from "@/lib/projects/createProjectBasicValidation"
import {
  formatDraftDateString,
  parseDraftDateString,
  type CreateProjectDraft,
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

      <div className="grid gap-group sm:grid-cols-2">
        <Field
          id="project-name"
          label="Nombre del proyecto"
          required
          error={fieldErrors.projectName}
        >
          <Input
            name="project-name"
            placeholder="Ej. Edificio Las Palmas"
            value={draft.projectName}
            onChange={(e) => onChange({ projectName: e.target.value })}
          />
        </Field>

        <Field
          id="project-total-surface"
          label="Superficie total"
          required
          error={fieldErrors.totalSurface}
        >
          <InputGroup
            name="project-total-surface"
            inputMode="decimal"
            placeholder="Ej. 2.000,50"
            end="m²"
            value={draft.totalSurface}
            invalid={totalSurfaceOverPlan}
            onChange={(e) => onChange({ totalSurface: normalizeTotalSurfaceInput(e.target.value) })}
            onBlur={() =>
              onChange({ totalSurface: finalizeTotalSurfaceInput(draft.totalSurface) })
            }
          />
        </Field>
      </div>

      <Field id="project-location" label="Ubicación" optional>
        <InputGroup
          name="project-location"
          start={<Icon icon={MapPin} size="xs" />}
          placeholder="Dirección completa"
          value={draft.location}
          onChange={(e) => onChange({ location: e.target.value })}
        />
      </Field>

      <div className="grid gap-group sm:grid-cols-2">
        <Field
          id="project-start"
          label="Fecha de inicio"
          required
          error={fieldErrors.startDate}
        >
          <DatePicker
            value={startDate}
            max={maxStartDate}
            onChange={(date) => onChange({ startDate: formatDraftDateString(date) })}
          />
        </Field>

        <Field
          id="project-end"
          label="Fecha de finalización estimada"
          required
          error={fieldErrors.endDate}
        >
          <DatePicker
            value={endDate}
            min={minEndDate}
            onChange={(date) => onChange({ endDate: formatDraftDateString(date) })}
          />
        </Field>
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
