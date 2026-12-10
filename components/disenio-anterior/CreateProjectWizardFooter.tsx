"use client"

// Diseño anterior, guardado mientras el cliente valida la propuesta. No se mantiene: se borra
// cuando se elija un diseño (ver components/disenio-anterior/InterruptorDeDiseno.tsx).

import { ArrowLeft, ArrowRight, Check } from "lucide-react"

import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"

type CreateProjectWizardFooterProps = {
  canGoBack: boolean
  isLastStep: boolean
  isSubmitting?: boolean
  isSavingDraft?: boolean
  disableContinue?: boolean
  onBack: () => void
  onSaveDraft: () => void
  onNext: () => void
}

/**
 * Los botones del asistente: Anterior a la izquierda; Guardar borrador y Siguiente (o
 * Crear obra en el último paso) a la derecha. En el celular se apilan, con la acción
 * principal arriba.
 */
export function CreateProjectWizardFooter({
  canGoBack,
  isLastStep,
  isSubmitting = false,
  isSavingDraft = false,
  disableContinue = false,
  onBack,
  onSaveDraft,
  onNext,
}: CreateProjectWizardFooterProps) {
  const isBusy = isSubmitting || isSavingDraft

  return (
    <footer className="flex flex-col-reverse gap-snug sm:flex-row sm:items-center sm:justify-between">
      <Button
        variant="outline"
        size="large"
        disabled={!canGoBack || isBusy}
        onClick={onBack}
      >
        <Icon icon={ArrowLeft} /> Anterior
      </Button>

      <div className="flex flex-col-reverse gap-snug sm:flex-row sm:gap-block">
        <Button
          variant="ghost"
          size="large"
          disabled={(isBusy && !isSavingDraft) || disableContinue}
          loading={isSavingDraft}
          loadingLabel="Guardando el borrador"
          onClick={onSaveDraft}
        >
          {isSavingDraft ? "Guardando…" : "Guardar borrador"}
        </Button>

        <Button
          size="large"
          disabled={(isBusy && !isSubmitting) || disableContinue}
          loading={isSubmitting}
          loadingLabel="Creando la obra"
          onClick={onNext}
        >
          {isSubmitting ? "Creando…" : isLastStep ? "Crear obra" : "Siguiente"}
          {isSubmitting ? null : <Icon icon={isLastStep ? Check : ArrowRight} />}
        </Button>
      </div>
    </footer>
  )
}
