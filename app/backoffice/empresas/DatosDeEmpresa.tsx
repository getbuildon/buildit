"use client"

import { buscarDuenos } from "@/lib/api/backoffice"
import { X } from "lucide-react"
import { useState, type FormEvent } from "react"

import {
  createBackofficeCompany,
  updateBackofficeCompany,
  type BackofficeCompanyRow,
  type BackofficeOwnerCandidate,
} from "@/app/backoffice/empresas/actions"
import { AvisoDeParecidas } from "@/app/backoffice/empresas/AvisoDeParecidas"
import { BuscarPersona } from "@/app/backoffice/empresas/BuscarPersona"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Input } from "@/library/atoms/input/Input"
import { Field } from "@/library/molecules/field/Field"
import { conFormato } from "@/components/backoffice-shell/conFormato"
import { FormattedInput } from "@/library/molecules/formatted-input/FormattedInput"
import { Notice } from "@/library/molecules/notice/Notice"
import { errorDeIdentificacion, esArgentina } from "@/lib/backoffice/validaciones"
import { useInvalidateBackoffice } from "@/lib/backoffice/invalidateBackofficeQueries"

type Props = {
  /** Para que el botón de guardar, en el pie, mande este formulario. */
  id: string
  /** Sin empresa: alta. */
  empresa: BackofficeCompanyRow | null
  onGuardando: (guardando: boolean) => void
  onListo: () => void
}

/** Nombre, razón social, país y CUIT; al crear, también el dueño de la cuenta. */
export function DatosDeEmpresa({ id, empresa, onGuardando, onListo }: Props) {
  const invalidar = useInvalidateBackoffice()
  const [datos, setDatos] = useState({
    name: empresa?.name ?? "",
    legalName: empresa?.legalName ?? "",
    country: empresa?.country ?? "",
    taxId: empresa?.taxId ?? "",
  })
  const [owner, setOwner] = useState<BackofficeOwnerCandidate | null>(null)
  const [error, setError] = useState("")
  const [errorDeCuit, setErrorDeCuit] = useState<string>()
  const [errorDeNombre, setErrorDeNombre] = useState<string>()

  const campo = (clave: keyof typeof datos) => ({
    value: datos[clave],
    onChange: (e: { target: { value: string } }) => {
      setDatos((d) => ({ ...d, [clave]: e.target.value }))
      if (clave === "name") setErrorDeNombre(undefined)
      if (clave === "taxId" || clave === "country") setErrorDeCuit(undefined)
    },
  })

  const guardar = async (event: FormEvent) => {
    event.preventDefault()
    setError("")
    const sinNombre = datos.name.trim() ? undefined : "El nombre de la empresa es obligatorio."
    // Si no lo tocó, vale lo que ya estaba.
    const igualQueAntes = empresa && (empresa.taxId ?? "") === datos.taxId.trim() && (empresa.country ?? "") === datos.country.trim()
    const cuit = igualQueAntes ? undefined : errorDeIdentificacion(datos.taxId, datos.country)
    setErrorDeNombre(sinNombre)
    setErrorDeCuit(cuit)
    if (sinNombre || cuit) return
    onGuardando(true)
    const resultado = await (
      empresa ? updateBackofficeCompany(empresa.id, datos) : createBackofficeCompany({ ...datos, ownerUserId: owner?.id ?? null })
    ).catch(() => ({ ok: false as const, error: "No pudimos guardar la empresa. Probá de nuevo." }))
    onGuardando(false)
    if (!resultado.ok) return setError(resultado.error)
    void invalidar()
    onListo()
  }

  return (
    <form id={id} onSubmit={guardar} noValidate className="flex flex-col gap-group">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Field label="Nombre" required error={errorDeNombre}>
        <Input placeholder="Grupo Álamo" {...campo("name")} />
      </Field>
      <AvisoDeParecidas nombre={datos.name.trim() === (empresa?.name ?? "") ? "" : datos.name} excluir={empresa?.id} />
      <Field label="Razón social" optional>
        <Input placeholder="Grupo Álamo S.A." {...campo("legalName")} />
      </Field>
      <div className="grid gap-group sm:grid-cols-2">
        <Field label="País" optional>
          <Input placeholder="Argentina" {...campo("country")} />
        </Field>
        <Field label="CUIT o identificación fiscal" optional error={errorDeCuit}>
          {esArgentina(datos.country) ? <FormattedInput format="cuit" {...conFormato(campo("taxId"))} /> : <Input {...campo("taxId")} />}
        </Field>
      </div>
      {empresa ? null : (
        <section aria-label="Dueño de la cuenta" className="flex flex-col gap-compact">
          <h3 className="text-label">
            Dueño de la cuenta <span className="font-regular text-ink-muted">(opcional)</span>
          </h3>
          {owner ? (
            <div className="flex items-center justify-between gap-snug rounded-control border border-line p-snug">
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-label">{owner.name}</span>
                <span className="truncate text-meta text-ink-muted">{owner.email}</span>
              </span>
              <IconButton icon={X} label="Elegir otro dueño" size="compact" onClick={() => setOwner(null)} />
            </div>
          ) : (
            <BuscarPersona label="Buscar dueño de la cuenta" buscar={(texto) => buscarDuenos(texto)} onElegir={setOwner} />
          )}
        </section>
      )}
    </form>
  )
}
