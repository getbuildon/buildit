"use client"

import Link from "next/link"
import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, Building2, Save } from "lucide-react"

import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Input } from "@/library/atoms/input/Input"
import { Field } from "@/library/molecules/field/Field"
import { Notice } from "@/library/molecules/notice/Notice"

import { useAppRouteNavigation } from "@/components/navigation/AppRouteLoadingProvider"
import { AVISO_SIN_SENAL_PARA_CAMBIOS, useEnLinea } from "@/lib/api/useEnLinea"
import { crearEmpresa as createCompany } from "@/lib/api/empresa"

/**
 * Nueva empresa armada con la librería BuildOn: nombre (obligatorio), razón social y país.
 * Al crearla avisa y vuelve al inicio. Crear necesita señal.
 */

type Feedback = { type: "success" | "error" | "repetida"; message: string } | null

const NOMBRE_OBLIGATORIO = "El nombre de la empresa es obligatorio."
const VOLVER_A = "/home"

/** «Volver» al inicio, con la misma carga de ruta que el resto de la app. */
function Volver() {
  const { navigate } = useAppRouteNavigation()
  return (
    <Button asChild variant="ghost" size="compact" className="self-start">
      <Link
        href={VOLVER_A}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return
          event.preventDefault()
          navigate(VOLVER_A)
        }}
      >
        <Icon icon={ArrowLeft} size="xs" /> Volver
      </Link>
    </Button>
  )
}

export default function NewCompanyPage() {
  const router = useRouter()
  const enLinea = useEnLinea()
  const sinSenal = !enLinea
  const [name, setName] = useState("")
  const [legalName, setLegalName] = useState("")
  const [country, setCountry] = useState("")
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<Feedback>(null)

  const handleSubmit = async (e?: FormEvent, confirmar = false) => {
    e?.preventDefault()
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
    const result = await createCompany({
      name,
      legal_name: legalName,
      country,
      confirmar,
    })
    setSaving(false)

    if (result.ok) {
      setFeedback({ type: "success", message: "Empresa creada exitosamente." })
      setTimeout(() => {
        router.push("/home")
        router.refresh()
      }, 1000)
    } else {
      setFeedback({ type: result.repetida ? "repetida" : "error", message: result.error })
    }
  }

  // El error de «nombre obligatorio» va debajo del campo; los demás, en el aviso del final.
  const errorDelNombre = feedback?.type === "error" && feedback.message === NOMBRE_OBLIGATORIO ? NOMBRE_OBLIGATORIO : undefined
  const aviso = feedback && !errorDelNombre ? feedback : null
  const creada = feedback?.type === "success"

  return (
    <div className="min-h-dvh bg-canvas px-(--layout-margin) py-block text-ink">
      <main className="mx-auto flex w-full max-w-reading flex-col gap-group sm:gap-block">
        <Volver />

        <div className="flex flex-col gap-compact">
          <h1 className="flex items-center gap-snug text-headline">
            <Icon icon={Building2} size="lg" className="text-action" />
            Nueva Empresa
          </h1>
          <p className="text-body text-ink-muted">Creá una empresa para comenzar a gestionar tus proyectos</p>
        </div>

        {sinSenal ? <Notice tone="caution">{AVISO_SIN_SENAL_PARA_CAMBIOS}</Notice> : null}

        <form
          noValidate
          aria-busy={saving || undefined}
          onSubmit={(event) => void handleSubmit(event)}
          className="flex flex-col gap-group rounded-surface border border-line bg-canvas-raised p-group shadow-hint sm:p-block"
        >
          <Field label="Nombre de la Empresa" required error={errorDelNombre}>
            <Input
              value={name}
              autoComplete="organization"
              onChange={(e) => {
                setName(e.target.value)
                setFeedback(null)
              }}
              disabled={saving}
              placeholder="Ej: Mi Empresa"
            />
          </Field>

          <Field label="Razón Social">
            <Input
              value={legalName}
              onChange={(e) => {
                setLegalName(e.target.value)
                setFeedback(null)
              }}
              disabled={saving}
              placeholder="Ej: Mi Empresa S.L."
            />
          </Field>

          <Field label="País">
            <Input
              value={country}
              autoComplete="country-name"
              onChange={(e) => {
                setCountry(e.target.value)
                setFeedback(null)
              }}
              disabled={saving}
              placeholder="Ej: Argentina"
            />
          </Field>

          {aviso ? (
            <Notice
              tone={aviso.type === "success" ? "ok" : aviso.type === "repetida" ? "caution" : "danger"}
              action={
                aviso.type === "repetida" ? (
                  <Button variant="outline" size="compact" disabled={saving} onClick={() => void handleSubmit(undefined, true)}>
                    Crear igual
                  </Button>
                ) : undefined
              }
            >
              {aviso.message}
            </Notice>
          ) : null}

          <Button
            type="submit"
            size="large"
            className="w-full sm:w-fit"
            loading={saving}
            loadingLabel="Creando…"
            disabled={sinSenal || creada}
          >
            <Icon icon={Save} /> {saving ? "Creando..." : "Crear Empresa"}
          </Button>
        </form>
      </main>
    </div>
  )
}
