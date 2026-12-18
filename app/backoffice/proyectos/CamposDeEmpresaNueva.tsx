"use client"

import { buscarDuenos } from "@/lib/api/backoffice"
import { X } from "lucide-react"

import type { EmpresaNueva } from "@/app/backoffice/altas"
import { type BackofficeOwnerCandidate } from "@/app/backoffice/empresas/actions"
import { AvisoDeParecidas } from "@/app/backoffice/empresas/AvisoDeParecidas"
import { BuscarPersona } from "@/app/backoffice/empresas/BuscarPersona"
import { Button } from "@/library/atoms/button/Button"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Input } from "@/library/atoms/input/Input"
import { Field } from "@/library/molecules/field/Field"
import { conFormato } from "@/components/backoffice-shell/conFormato"
import { FormattedInput } from "@/library/molecules/formatted-input/FormattedInput"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { errorDeIdentificacion, errorDeMail, errorDeTelefono, esArgentina } from "@/lib/backoffice/validaciones"

export type ValorDeEmpresaNueva = {
  name: string
  legalName: string
  country: string
  taxId: string
  quien: "existente" | "nueva"
  persona: BackofficeOwnerCandidate | null
  firstName: string
  lastName: string
  email: string
  phone: string
}
export type ErroresDeEmpresaNueva = { name?: string; persona?: string; firstName?: string; email?: string; phone?: string; taxId?: string }

export function empresaNuevaVacia(name: string): ValorDeEmpresaNueva {
  return { name, legalName: "", country: "", taxId: "", quien: "existente", persona: null, firstName: "", lastName: "", email: "", phone: "" }
}

export function erroresDeEmpresaNueva(v: ValorDeEmpresaNueva): ErroresDeEmpresaNueva {
  const nueva = v.quien === "nueva"
  return {
    name: v.name.trim() ? undefined : "El nombre de la empresa es obligatorio.",
    persona: !nueva && !v.persona ? "Elegí quién es responsable de la empresa." : undefined,
    firstName: nueva && !v.firstName.trim() ? "El nombre es requerido." : undefined,
    email: nueva ? errorDeMail(v.email) : undefined,
    phone: nueva ? errorDeTelefono(v.phone) : undefined,
    taxId: errorDeIdentificacion(v.taxId, v.country),
  }
}

export function aEmpresaNueva(v: ValorDeEmpresaNueva): EmpresaNueva {
  return {
    name: v.name,
    legalName: v.legalName,
    country: v.country,
    taxId: v.taxId,
    responsable:
      v.quien === "nueva"
        ? { nueva: { firstName: v.firstName, lastName: v.lastName, email: v.email, phone: v.phone } }
        : { userId: v.persona!.id },
  }
}

type Props = {
  valor: ValorDeEmpresaNueva
  errores: ErroresDeEmpresaNueva
  onCambiar: (valor: ValorDeEmpresaNueva) => void
  /** Volver a elegir una que ya existe (o esa, si se tocó una parecida). */
  onElegirExistente: (empresa?: { id: string; name: string }) => void
}

/** Los datos de una empresa nueva y su responsable, dentro del alta de una obra. */
export function CamposDeEmpresaNueva({ valor, errores, onCambiar, onElegirExistente }: Props) {
  const cambiar = (parte: Partial<ValorDeEmpresaNueva>) => onCambiar({ ...valor, ...parte })
  const campo = (clave: "name" | "legalName" | "country" | "taxId" | "firstName" | "lastName" | "email" | "phone") => ({
    value: valor[clave],
    autoComplete: "off",
    onChange: (e: { target: { value: string } }) => cambiar({ [clave]: e.target.value }),
  })

  return (
    <section aria-label="Empresa nueva" className="flex flex-col gap-group rounded-control border border-line p-group">
      <div className="flex flex-wrap items-center justify-between gap-compact">
        <h3 className="text-label">Empresa nueva</h3>
        <Button variant="ghost" size="compact" onClick={() => onElegirExistente()}>
          Elegir una existente
        </Button>
      </div>
      <Field label="Nombre de la empresa" required error={errores.name}>
        <Input placeholder="Grupo Álamo" {...campo("name")} />
      </Field>
      <AvisoDeParecidas nombre={valor.name} onElegir={onElegirExistente} />
      <Field label="Razón social" optional>
        <Input placeholder="Grupo Álamo S.A." {...campo("legalName")} />
      </Field>
      <div className="grid gap-group sm:grid-cols-2">
        <Field label="País" optional>
          <Input placeholder="Argentina" {...campo("country")} />
        </Field>
        <Field label="CUIT o identificación fiscal" optional error={errores.taxId}>
          {esArgentina(valor.country) ? <FormattedInput format="cuit" {...conFormato(campo("taxId"))} /> : <Input {...campo("taxId")} />}
        </Field>
      </div>
      <div className="flex flex-col gap-compact">
        <p className="text-label">
          Responsable{" "}
          <span className="text-fn-danger" aria-hidden>
            *
          </span>
        </p>
        <p className="text-meta text-ink-muted">Queda como dueño de la cuenta de la empresa.</p>
        <Segmented
          label="Quién es el responsable"
          value={valor.quien}
          onValueChange={(quien) => cambiar({ quien: quien as ValorDeEmpresaNueva["quien"] })}
          className="self-start"
          options={[
            { value: "existente", label: "Ya tiene cuenta" },
            { value: "nueva", label: "Persona nueva" },
          ]}
        />
      </div>
      {valor.quien === "nueva" ? (
        <>
          <div className="grid gap-group sm:grid-cols-2">
            <Field label="Nombre" required error={errores.firstName}>
              <Input {...campo("firstName")} />
            </Field>
            <Field label="Apellido" optional>
              <Input {...campo("lastName")} />
            </Field>
            <Field label="Correo electrónico" required error={errores.email} description="Le llega un correo para confirmar su cuenta.">
              <FormattedInput format="email" {...conFormato(campo("email"))} />
            </Field>
            <Field label="Teléfono" optional error={errores.phone}>
              <FormattedInput format="phone" {...conFormato(campo("phone"))} />
            </Field>
          </div>
        </>
      ) : valor.persona ? (
        <div className="flex items-center justify-between gap-snug rounded-control border border-line p-snug">
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-label">{valor.persona.name}</span>
            <span className="truncate text-meta text-ink-muted">{valor.persona.email}</span>
          </span>
          <IconButton icon={X} label="Elegir otro responsable" size="compact" onClick={() => cambiar({ persona: null })} />
        </div>
      ) : (
        <>
          <BuscarPersona
            label="Buscar responsable"
            buscar={(texto) => buscarDuenos(texto)}
            onElegir={(persona) => cambiar({ persona })}
          />
          {errores.persona ? <p className="text-meta text-fn-danger">{errores.persona}</p> : null}
        </>
      )}
    </section>
  )
}
