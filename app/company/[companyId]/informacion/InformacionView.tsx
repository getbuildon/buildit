"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { Building2, Camera, Save } from "lucide-react"

import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Input } from "@/library/atoms/input/Input"
import { Spinner } from "@/library/atoms/spinner/Spinner"
import { cn } from "@/library/lib/cn"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Field } from "@/library/molecules/field/Field"
import { Notice } from "@/library/molecules/notice/Notice"

import { PantallaDeEmpresaCargando } from "@/components/company-shell/CompanyWorkspaceSkeleton"
import { LogoDeLaEmpresa } from "@/components/empresa/LogoDeLaEmpresa"
import { AVISO_SIN_SENAL_PARA_CAMBIOS, useEnLinea } from "@/lib/api/useEnLinea"
import {
  compressCompanyLogo,
  revokeCompanyLogoPreview,
  uploadCompanyLogo,
  type CompanyLogoDraft,
} from "@/lib/company/companyLogo.client"
import type { CompanyInfo } from "../settings/actions"
import { guardarInformacionDeLaEmpresa as updateCompanyInfo, informacionDeLaEmpresa as getCompanyInfo } from "@/lib/api/empresa"

/**
 * Información de la empresa armada con la librería BuildOn: logo (se comprime antes de
 * subirlo), nombre, razón social y país. Guardar necesita señal.
 */

type Feedback = { type: "success" | "error"; message: string } | null

const NOMBRE_OBLIGATORIO = "El nombre de la empresa es obligatorio."
const ENVOLTORIO = "mx-auto flex w-full max-w-reading flex-col gap-group py-compact sm:gap-block sm:py-block"

type InformacionViewProps = {
  companyId: string
}

export function InformacionView({ companyId }: InformacionViewProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const enLinea = useEnLinea()
  const sinSenal = !enLinea
  const [company, setCompany] = useState<CompanyInfo | null>(null)
  const [name, setName] = useState("")
  const [legalName, setLegalName] = useState("")
  const [country, setCountry] = useState("")
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [logoDraft, setLogoDraft] = useState<CompanyLogoDraft | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [logoProcessing, setLogoProcessing] = useState(false)
  const [feedback, setFeedback] = useState<Feedback>(null)
  const previewLogoUrl = logoDraft?.previewUrl ?? logoUrl
  const logoBloqueado = saving || logoProcessing || sinSenal

  useEffect(() => {
    void getCompanyInfo(companyId).then((data) => {
      if (data) {
        setCompany(data)
        setName(data.name)
        setLegalName(data.legal_name || "")
        setCountry(data.country || "")
        setLogoUrl(data.logo_url)
      }
      setLoading(false)
    })
  }, [companyId])

  const handleLogoSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    event.target.value = ""
    if (!file) return

    if (!file.type.startsWith("image/")) {
      setFeedback({ type: "error", message: "Seleccioná una imagen válida." })
      return
    }

    setFeedback(null)
    setLogoProcessing(true)

    try {
      const compressed = await compressCompanyLogo(file)
      revokeCompanyLogoPreview(logoDraft)
      setLogoDraft({
        file: compressed,
        previewUrl: URL.createObjectURL(compressed),
      })
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "No se pudo procesar el logo."
      setFeedback({ type: "error", message })
    } finally {
      setLogoProcessing(false)
    }
  }

  const handleSave = async (event: FormEvent) => {
    event.preventDefault()
    setFeedback(null)

    if (sinSenal) {
      setFeedback({ type: "error", message: AVISO_SIN_SENAL_PARA_CAMBIOS })
      return
    }

    if (!name.trim()) {
      setFeedback({ type: "error", message: NOMBRE_OBLIGATORIO })
      return
    }

    setSaving(true)

    let nextLogoUrl: string | undefined
    if (logoDraft) {
      const upload = await uploadCompanyLogo(companyId, logoDraft.file)
      if (!upload.ok) {
        setSaving(false)
        setFeedback({ type: "error", message: upload.error })
        return
      }
      nextLogoUrl = upload.publicUrl
    }

    const result = await updateCompanyInfo({
      companyId,
      name,
      legal_name: legalName,
      country,
      ...(nextLogoUrl !== undefined ? { logo_url: nextLogoUrl } : {}),
    })

    if (result.ok) {
      if (nextLogoUrl !== undefined) {
        revokeCompanyLogoPreview(logoDraft)
        setLogoDraft(null)
        setLogoUrl(nextLogoUrl)
      }
      // Refresca el marco: el nombre y el logo del menú se actualizan (con el servidor de
      // datos, el marco se arma en el navegador con la lectura de la empresa y el inicio).
      router.refresh()
      void queryClient.invalidateQueries({
        predicate: ({ queryKey }) =>
          queryKey[0] === "api" && ((queryKey[2] === "empresas" && queryKey[3] === companyId) || queryKey[2] === "arranque"),
      })
    }

    setSaving(false)
    setFeedback(
      result.ok
        ? { type: "success", message: "Cambios guardados correctamente." }
        : { type: "error", message: result.error },
    )
  }

  if (loading) {
    return <PantallaDeEmpresaCargando etiqueta="Cargando la información de la empresa…" forma="informacion" />
  }

  if (!company) {
    return (
      <div className={ENVOLTORIO}>
        <EmptyState icon={Building2} title="Empresa no encontrada." className="min-h-[40vh] justify-center" />
      </div>
    )
  }

  // El error de «nombre obligatorio» va debajo del campo; los demás, en el aviso del final.
  const errorDelNombre = feedback?.type === "error" && feedback.message === NOMBRE_OBLIGATORIO ? NOMBRE_OBLIGATORIO : undefined
  const aviso = feedback && !errorDelNombre ? feedback : null

  return (
    <div className={ENVOLTORIO}>
      <div className="flex flex-col gap-compact">
        <h1 className="text-headline">Información</h1>
        <p className="text-body text-ink-muted">Administrá los datos de tu empresa</p>
      </div>

      {sinSenal ? <Notice tone="caution">{AVISO_SIN_SENAL_PARA_CAMBIOS}</Notice> : null}

      <form
        noValidate
        aria-busy={saving || undefined}
        onSubmit={(event) => void handleSave(event)}
        className="flex flex-col gap-group rounded-surface border border-line bg-canvas-raised p-group shadow-hint sm:p-block"
      >
        <div className="flex flex-col gap-compact">
          <p className="text-label text-ink">Logo de la empresa</p>
          {/* Se cambia tocando el logo o el texto; el input real queda oculto pero accesible. */}
          <label
            className={cn(
              "group flex items-center gap-group rounded-control p-compact has-[input:focus-visible]:[box-shadow:var(--focus-ring)]",
              logoBloqueado ? "cursor-not-allowed opacity-(--state-disabled-opacity)" : "state-veil cursor-pointer",
            )}
          >
            <span className="relative shrink-0">
              <LogoDeLaEmpresa logoUrl={previewLogoUrl} tamano="lg" />
              {logoProcessing ? (
                <span className="absolute inset-0 grid place-items-center rounded-control bg-canvas-inverse/60 text-ink-inverse">
                  <Spinner label="Procesando el logo" />
                </span>
              ) : null}
              <span
                aria-hidden
                className="absolute -right-1 -bottom-1 grid size-7 place-items-center rounded-pill border-2 border-canvas-raised bg-canvas-inverse text-ink-inverse"
              >
                <Icon icon={Camera} size="xs" />
              </span>
            </span>
            <span className="flex min-w-0 flex-col gap-related">
              <span className="text-label font-semibold text-ink">{previewLogoUrl ? "Cambiar logo" : "Subir logo"}</span>
              <span className="text-meta text-ink-muted">Se muestra en el menú y en las obras. JPG, PNG o WebP, hasta 10 MB.</span>
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-label={previewLogoUrl ? "Cambiar logo de la empresa" : "Subir logo de la empresa"}
              disabled={logoBloqueado}
              onChange={(event) => void handleLogoSelect(event)}
            />
          </label>
        </div>

        <Field label="Nombre de la Empresa" required error={errorDelNombre}>
          <Input
            value={name}
            autoComplete="organization"
            onChange={(event) => {
              setName(event.target.value)
              setFeedback(null)
            }}
            disabled={saving}
          />
        </Field>

        <Field label="Razón Social">
          <Input
            value={legalName}
            onChange={(event) => {
              setLegalName(event.target.value)
              setFeedback(null)
            }}
            disabled={saving}
          />
        </Field>

        <Field label="País">
          <Input
            value={country}
            autoComplete="country-name"
            onChange={(event) => {
              setCountry(event.target.value)
              setFeedback(null)
            }}
            disabled={saving}
          />
        </Field>

        {aviso ? <Notice tone={aviso.type === "success" ? "ok" : "danger"}>{aviso.message}</Notice> : null}

        <Button
          type="submit"
          size="large"
          className="w-full sm:w-fit"
          loading={saving}
          loadingLabel="Guardando…"
          disabled={logoProcessing || sinSenal}
        >
          <Icon icon={Save} /> {saving ? "Guardando..." : "Guardar Cambios"}
        </Button>
      </form>
    </div>
  )
}
