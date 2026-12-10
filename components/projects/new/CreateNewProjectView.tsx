"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import NextLink from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { LogOut } from "lucide-react"

import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Logo } from "@/library/atoms/logo/Logo"
import { WizardLayout } from "@/library/layouts/wizard/WizardLayout"
import { Topbar } from "@/library/organisms/topbar/Topbar"
import { Stepper, WizardFooter } from "@/library/organisms/wizard/Wizard"
import { cn } from "@/library/lib/cn"
import { ConfirmDialog } from "@/library/molecules/confirm-dialog/ConfirmDialog"
import { Notice } from "@/library/molecules/notice/Notice"
import { useAppRouteNavigation } from "@/components/navigation/AppRouteLoadingProvider"
import { getAppRouteLoadingType } from "@/lib/navigation/appRouteLoading"
import { crearObra, guardarBorrador, leerBorrador, superficieDelPlan } from "@/lib/api/obraNueva"
import { CreateProjectSuccessPanel } from "@/components/projects/new/CreateProjectSuccessPanel"
import { CreateProjectBasicInfoStep } from "@/components/projects/new/steps/CreateProjectBasicInfoStep"
import { CreateProjectStructureStep } from "@/components/projects/new/steps/CreateProjectStructureStep"
import { CreateProjectTasksStep } from "@/components/projects/new/steps/CreateProjectTasksStep"
import { CreateProjectTeamStep } from "@/components/projects/new/steps/CreateProjectTeamStep"
import { CreateProjectWorkStatusStep } from "@/components/projects/new/steps/CreateProjectWorkStatusStep"
import { CreateProjectReviewStep } from "@/components/projects/new/steps/CreateProjectReviewStep"
import { InterruptorDeDiseno } from "@/components/disenio-anterior/InterruptorDeDiseno"
import {
  getCreateProjectStepConfig,
  getCreateProjectStepperSteps,
  getDraftSaveConfirmMessage,
  getNextCreateProjectStepId,
  getPreviousCreateProjectStepId,
  type CreateProjectStepId,
} from "@/lib/projects/createProjectSteps"
import {
  createEmptyProjectDraft,
  type CreateProjectDraft,
} from "@/lib/projects/createProjectDraft"
import {
  revokeProjectCoverPreview,
  uploadProjectCoverPhoto,
  type ProjectCoverImageDraft,
} from "@/lib/projects/projectCoverPhoto.client"
import { uploadUnitAssetsFromDraft } from "@/lib/projects/unitPlanPhoto.client"
import {
  getBasicInfoFieldErrors,
  type BasicInfoFieldErrors,
} from "@/lib/projects/createProjectBasicValidation"
import {
  getStructureStepFieldErrors,
  getFirstStructureFieldErrorTarget,
  hasStructureStepFieldErrors,
  type StructureStepFieldErrors,
} from "@/lib/projects/createProjectStructureValidation"
import {
  getProjectPlanSurfaceLimitErrorFromDraft,
  isTotalSurfaceOverPlanLimit,
  scrollToStructureSurfaceLimitBanner,
} from "@/lib/projects/structureSurfaceLimits"
import { CreateProjectDraftSavedModal } from "@/components/projects/new/CreateProjectDraftSavedModal"
import { CreateProjectLoadingScreen } from "@/components/projects/new/CreateProjectLoadingScreen"

type CreatedProject = {
  id: string
  name: string
}

const HOME_HREF = "/home"

/** «Salir» al inicio, con la misma pantalla de carga que el resto de la navegación. */
function SalirAlInicio() {
  const { navigate } = useAppRouteNavigation()
  const usesRouteLoading = getAppRouteLoadingType(HOME_HREF) !== null

  return (
    <Button variant="ghost" size="compact" asChild>
      <NextLink
        href={HOME_HREF}
        onClick={
          usesRouteLoading
            ? (event) => {
                event.preventDefault()
                navigate(HOME_HREF)
              }
            : undefined
        }
      >
        <Icon icon={LogOut} /> Salir
      </NextLink>
    </Button>
  )
}

export function CreateNewProjectView() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const searchParams = useSearchParams()
  const initialProjectId = searchParams.get("projectId")

  const [draftProjectId, setDraftProjectId] = useState<string | null>(initialProjectId)
  // El id que va a tener la obra si todavía no está guardada: repetir el pedido no la duplica.
  const [nuevoId] = useState(() => crypto.randomUUID())
  const [activeStepId, setActiveStepId] = useState<CreateProjectStepId>("basic")
  const [draft, setDraft] = useState<CreateProjectDraft>(createEmptyProjectDraft)
  const [coverImage, setCoverImage] = useState<ProjectCoverImageDraft | null>(null)
  const [existingCoverUrl, setExistingCoverUrl] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSavingDraft, setIsSavingDraft] = useState(false)
  const [isLoadingDraft, setIsLoadingDraft] = useState(Boolean(initialProjectId))
  const [createdProject, setCreatedProject] = useState<CreatedProject | null>(null)
  const [basicFieldErrors, setBasicFieldErrors] = useState<BasicInfoFieldErrors>({})
  const [structureFieldErrors, setStructureFieldErrors] = useState<StructureStepFieldErrors>({})
  const [saveDraftDialogOpen, setSaveDraftDialogOpen] = useState(false)
  const [showDraftSavedModal, setShowDraftSavedModal] = useState(false)
  // El límite de superficie del plan queda atado a la obra para la que se pidió: sin
  // borrador guardado (o mientras llega el de otra obra) no hay límite.
  const [planSurfaceLimit, setPlanSurfaceLimit] = useState<{
    projectId: string
    maxM2: number | null
  } | null>(null)
  const planSurfaceMaxM2 =
    draftProjectId && planSurfaceLimit?.projectId === draftProjectId
      ? planSurfaceLimit.maxM2
      : null

  const isSuccess = createdProject !== null

  const activeStep = getCreateProjectStepConfig(activeStepId)
  const pasos = getCreateProjectStepperSteps(draft.workStage)
  const pasoActual = Math.max(0, pasos.findIndex((paso) => paso.id === activeStepId))
  const draftSaveConfirmMessage = useMemo(
    () => getDraftSaveConfirmMessage(activeStepId),
    [activeStepId],
  )
  const planSurfaceLimitError = useMemo(
    () => getProjectPlanSurfaceLimitErrorFromDraft(draft, planSurfaceMaxM2),
    [draft, planSurfaceMaxM2],
  )
  const planSurfaceLimitTargetStep = useMemo((): CreateProjectStepId => {
    if (isTotalSurfaceOverPlanLimit(draft.totalSurface, planSurfaceMaxM2)) {
      return "basic"
    }
    return "structure"
  }, [draft.totalSurface, planSurfaceMaxM2])
  const pendingSurfaceBannerScroll = useRef(false)
  const wasOverSurfaceLimit = useRef(false)
  const stepHeadingRef = useRef<HTMLHeadingElement>(null)
  const hasShownStep = useRef(false)

  // Al cambiar de paso, el foco va al título del paso nuevo: el lector de pantalla lo
  // anuncia y el teclado sigue desde ahí (no se queda en el botón Siguiente).
  useEffect(() => {
    if (!hasShownStep.current) {
      hasShownStep.current = true
      return
    }
    stepHeadingRef.current?.focus()
  }, [activeStepId])

  const focusPlanSurfaceLimit = useCallback(() => {
    pendingSurfaceBannerScroll.current = true
    if (activeStepId !== planSurfaceLimitTargetStep) {
      setActiveStepId(planSurfaceLimitTargetStep)
      return
    }
    scrollToStructureSurfaceLimitBanner()
    pendingSurfaceBannerScroll.current = false
  }, [activeStepId, planSurfaceLimitTargetStep])

  useEffect(() => {
    if (!pendingSurfaceBannerScroll.current) return
    if (activeStepId !== planSurfaceLimitTargetStep) return
    scrollToStructureSurfaceLimitBanner({ delayMs: 100 })
    pendingSurfaceBannerScroll.current = false
  }, [activeStepId, planSurfaceLimitTargetStep, planSurfaceLimitError])

  useEffect(() => {
    if (!planSurfaceLimitError) {
      wasOverSurfaceLimit.current = false
      return
    }
    if (wasOverSurfaceLimit.current) return
    wasOverSurfaceLimit.current = true
    if (activeStepId !== planSurfaceLimitTargetStep) {
      // Al cuadro siguiente: cambiar de paso no se hace en el cuerpo del efecto.
      requestAnimationFrame(() => focusPlanSurfaceLimit())
    }
  }, [planSurfaceLimitError, activeStepId, planSurfaceLimitTargetStep, focusPlanSurfaceLimit])

  useEffect(() => {
    if (!draftProjectId) return

    let cancelled = false

    void superficieDelPlan(draftProjectId).then((limit) => {
      if (!cancelled) {
        setPlanSurfaceLimit({ projectId: draftProjectId, maxM2: limit })
      }
    })

    return () => {
      cancelled = true
    }
  }, [draftProjectId])

  const updateDraft = useCallback((patch: Partial<CreateProjectDraft>) => {
    setDraft((current) => ({ ...current, ...patch }))
    setSubmitError(null)
    setBasicFieldErrors((current) => {
      if (Object.keys(current).length === 0) return current
      const next = { ...current }
      if ("projectName" in patch) delete next.projectName
      if ("totalSurface" in patch) delete next.totalSurface
      if ("startDate" in patch) delete next.startDate
      if ("endDate" in patch) delete next.endDate
      return next
    })
    if ("floors" in patch) {
      setStructureFieldErrors({})
    }
  }, [])

  useEffect(() => {
    return () => revokeProjectCoverPreview(coverImage)
  }, [coverImage])

  useEffect(() => {
    if (!initialProjectId) return

    let cancelled = false

    void leerBorrador(initialProjectId).then((result) => {
      if (cancelled) return

      if (!result.ok) {
        setSubmitError(result.error)
        setIsLoadingDraft(false)
        return
      }

      setDraftProjectId(result.projectId)
      setDraft(result.draft)
      setActiveStepId("basic")
      setExistingCoverUrl(result.coverUrl)
      setIsLoadingDraft(false)
    })

    return () => {
      cancelled = true
    }
  }, [initialProjectId])

  const syncDraftProjectUrl = useCallback(
    (projectId: string) => {
      setDraftProjectId(projectId)
      router.replace(`/projects/new?projectId=${projectId}`, { scroll: false })
    },
    [router],
  )

  // La obra nueva (o el borrador) tiene que aparecer en el inicio: se vuelve a leer el arranque.
  const refrescarInicio = () =>
    void queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === "api" && queryKey[2] === "arranque" })

  const handleSaveDraft = async (): Promise<boolean> => {
    if (planSurfaceLimitError) {
      setSubmitError(planSurfaceLimitError)
      focusPlanSurfaceLimit()
      return false
    }

    setIsSavingDraft(true)
    setSubmitError(null)

    try {
      const result = await guardarBorrador({
        nuevoId,
        draft,
        phase: "wizard",
        activeStepId,
        projectId: draftProjectId,
      })

      if (!result.ok) {
        setSubmitError(result.error)
        return false
      }
      refrescarInicio()

      if (draftProjectId !== result.projectId) {
        syncDraftProjectUrl(result.projectId)
      }

      if (result.companyId !== draft.companyId) {
        updateDraft({ companyId: result.companyId })
      }

      if (coverImage) {
        const uploadResult = await uploadProjectCoverPhoto(result.projectId, coverImage.file)
        if (!uploadResult.ok) {
          setSubmitError(uploadResult.error)
          return false
        }
        setExistingCoverUrl(uploadResult.publicUrl)
      }

      setShowDraftSavedModal(true)
      return true
    } finally {
      setIsSavingDraft(false)
    }
  }

  const handleConfirmSaveDraft = async () => {
    const saved = await handleSaveDraft()
    // Si no se guardó, el diálogo queda abierto (ConfirmDialog no se cierra si falla).
    if (!saved) throw new Error("No se guardó el borrador")
  }

  const handleSubmit = async () => {
    const basicErrors = getBasicInfoFieldErrors(draft)
    if (Object.keys(basicErrors).length > 0) {
      setBasicFieldErrors(basicErrors)
      setActiveStepId("basic")
      setSubmitError(null)
      return
    }
    setBasicFieldErrors({})

    if (planSurfaceLimitError) {
      setSubmitError(planSurfaceLimitError)
      focusPlanSurfaceLimit()
      return
    }

    setIsSubmitting(true)
    setSubmitError(null)

    try {
      const result = await crearObra(draft, draftProjectId, nuevoId)

      if (!result.ok) {
        setSubmitError(result.error)
        return
      }
      refrescarInicio()

      if (coverImage) {
        const uploadResult = await uploadProjectCoverPhoto(result.projectId, coverImage.file)
        if (!uploadResult.ok) {
          setSubmitError(uploadResult.error)
          return
        }
        setExistingCoverUrl(uploadResult.publicUrl)
      }

      const unitAssets = draft.floors.flatMap((floor) => floor.units)
      const unitAssetResult = await uploadUnitAssetsFromDraft(
        result.projectId,
        result.unitIdByDraftId,
        unitAssets,
      )
      if (!unitAssetResult.ok) {
        setSubmitError(unitAssetResult.error)
        return
      }

      setCreatedProject({
        id: result.projectId,
        name: draft.projectName.trim() || "Nueva obra",
      })
      window.scrollTo({ top: 0, behavior: "smooth" })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleNext = () => {
    if (activeStepId === "basic") {
      const errors = getBasicInfoFieldErrors(draft)
      if (Object.keys(errors).length > 0) {
        setBasicFieldErrors(errors)
        setSubmitError(null)
        return
      }
      setBasicFieldErrors({})
    }

    if (activeStepId === "structure") {
      const errors = getStructureStepFieldErrors(draft)
      if (hasStructureStepFieldErrors(errors)) {
        setStructureFieldErrors(errors)
        setSubmitError(null)
        const target = getFirstStructureFieldErrorTarget(errors)
        if (target) {
          requestAnimationFrame(() => {
            const selector = target.unitId
              ? `[data-structure-unit-id="${target.unitId}"]`
              : `[data-structure-floor-id="${target.floorId}"]`
            document.querySelector(selector)?.scrollIntoView({ behavior: "smooth", block: "center" })
          })
        }
        return
      }
      setStructureFieldErrors({})
    }

    if (planSurfaceLimitError) {
      setSubmitError(planSurfaceLimitError)
      focusPlanSurfaceLimit()
      return
    }

    if (activeStepId === "review") {
      void handleSubmit()
      return
    }

    const nextStepId = getNextCreateProjectStepId(activeStepId, draft.workStage)
    if (nextStepId) {
      setActiveStepId(nextStepId)
    }
  }

  const handleBack = () => {
    const previousStepId = getPreviousCreateProjectStepId(activeStepId, draft.workStage)
    if (previousStepId) {
      setActiveStepId(previousStepId)
    }
  }

  const renderStepContent = () => {
    switch (activeStepId) {
      case "basic":
        return (
          <CreateProjectBasicInfoStep
            draft={draft}
            onChange={updateDraft}
            coverImage={coverImage}
            onCoverImageChange={setCoverImage}
            existingCoverUrl={existingCoverUrl}
            onExistingCoverRemove={() => setExistingCoverUrl(null)}
            fieldErrors={basicFieldErrors}
            projectId={draftProjectId}
            planSurfaceMaxM2={planSurfaceMaxM2}
          />
        )
      case "structure":
        return (
          <CreateProjectStructureStep
            draft={draft}
            onChange={updateDraft}
            fieldErrors={structureFieldErrors}
            projectId={draftProjectId}
            planSurfaceMaxM2={planSurfaceMaxM2}
          />
        )
      case "tasks":
        return <CreateProjectTasksStep draft={draft} onChange={updateDraft} />
      case "work-status":
        return <CreateProjectWorkStatusStep draft={draft} onChange={updateDraft} />
      case "team":
        return <CreateProjectTeamStep draft={draft} onChange={updateDraft} />
      case "review":
        return <CreateProjectReviewStep draft={draft} onEdit={setActiveStepId} />
      default:
        return null
    }
  }

  if (isLoadingDraft) {
    return <CreateProjectLoadingScreen />
  }

  return (
    <WizardLayout
      topbar={
        <Topbar
          start={<Logo size="sm" />}
          title="Nueva obra"
          end={<SalirAlInicio />}
        />
      }
      steps={
        <div className="flex flex-col gap-block">
          <Stepper
            steps={pasos.map((paso) => ({ id: paso.id, label: paso.label, description: paso.description }))}
            current={pasoActual}
            onStepClick={(indice) => setActiveStepId(pasos[indice].id)}
          />
          {/* Temporal, mientras el cliente valida la propuesta. */}
          <InterruptorDeDiseno className="hidden self-start md:block" />
        </div>
      }
      footer={
        !isSuccess ? (
          <WizardFooter
            current={pasoActual}
            total={pasos.length}
            finishLabel="Crear obra"
            loading={isSubmitting}
            onBack={handleBack}
            onNext={handleNext}
            secondary={
              <Button
                variant="ghost"
                loading={isSavingDraft}
                loadingLabel="Guardando"
                disabled={isSubmitting}
                onClick={() => setSaveDraftDialogOpen(true)}
              >
                Guardar borrador
              </Button>
            }
          />
        ) : null
      }
    >
      <div
        aria-hidden={isSuccess || undefined}
        className={cn("flex flex-col gap-block", (isSuccess || showDraftSavedModal) && "pointer-events-none opacity-40")}
      >
        <div className="flex flex-col gap-related">
          <h1 ref={stepHeadingRef} tabIndex={-1} className="text-title outline-none">
            {activeStep.sectionTitle}
          </h1>
          <p className="text-body text-ink-muted">{activeStep.description}</p>
        </div>

        {renderStepContent()}

        {submitError ? <Notice tone="danger">{submitError}</Notice> : null}
      </div>

      {createdProject ? (
        <CreateProjectSuccessPanel projectId={createdProject.id} projectName={createdProject.name} />
      ) : null}

      <ConfirmDialog
        open={saveDraftDialogOpen}
        onOpenChange={setSaveDraftDialogOpen}
        title="¿Guardar el borrador?"
        description={draftSaveConfirmMessage}
        confirmLabel="Guardar borrador"
        cancelLabel="Seguir editando"
        onConfirm={handleConfirmSaveDraft}
      />

      <CreateProjectDraftSavedModal open={showDraftSavedModal} />
    </WizardLayout>
  )
}
