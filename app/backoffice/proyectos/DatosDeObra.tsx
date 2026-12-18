"use client"

import type { ReactNode } from "react"

import type { BackofficeProjectRow } from "@/app/backoffice/proyectos/actions"
import { BuscarEmpresa, type EmpresaElegida } from "@/app/backoffice/proyectos/BuscarEmpresa"
import { CampoDeDireccion } from "@/components/CampoDeDireccion"
import { Input } from "@/library/atoms/input/Input"
import type { UbicacionElegida } from "@/lib/projects/ubicacion"
import { Field } from "@/library/molecules/field/Field"
import { FormattedInput } from "@/library/molecules/formatted-input/FormattedInput"
import { errorDeNumero, escribirNumero } from "@/lib/backoffice/validaciones"
import { Select, SelectItem } from "@/library/molecules/select/Select"

export const ESTADOS_DE_LA_OBRA = [
  { value: "active", label: "Activa" },
  { value: "draft", label: "Borrador" },
  { value: "paused", label: "Pausada" },
  { value: "completed", label: "Completada" },
  { value: "archived", label: "Archivada" },
] as const

export const estadoDeLaObra = (valor: string) => ESTADOS_DE_LA_OBRA.find((e) => e.value === valor)?.label ?? valor

export type ValorDeObra = {
  name: string
  company: EmpresaElegida | null
  location: string
  /** Sin tocar la dirección: undefined (no se cambia la ubicación guardada). */
  ubicacion?: UbicacionElegida | null
  status: string
  totalSurfaceM2: string
}
export type ErroresDeObra = { name?: string; company?: string; totalSurfaceM2?: string }

export function valorDeObra(obra: BackofficeProjectRow | null): ValorDeObra {
  return {
    name: obra?.name ?? "",
    company: obra?.company ?? null,
    location: obra?.location ?? "",
    status: obra?.status ?? "draft",
    totalSurfaceM2: escribirNumero(obra?.totalSurfaceM2),
  }
}

export function erroresDeObra(v: ValorDeObra): ErroresDeObra {
  return {
    name: v.name.trim() ? undefined : "El nombre de la obra es obligatorio.",
    company: v.company ? undefined : "Elegí la empresa.",
    totalSurfaceM2: errorDeNumero(v.totalSurfaceM2, { mayorACero: true, maximo: 10_000_000 }),
  }
}

type Props = {
  valor: ValorDeObra
  errores: ErroresDeObra
  editando: boolean
  onCambiar: (valor: ValorDeObra) => void
  /** Ofrece crear la empresa ahí mismo. */
  onCrearEmpresa?: (nombre: string) => void
  /** En lugar del buscador de empresa, los datos de la nueva. */
  empresaNueva?: ReactNode
}

export function DatosDeObra({ valor, errores, editando, onCambiar, onCrearEmpresa, empresaNueva }: Props) {
  const cambiar = (parte: Partial<ValorDeObra>) => onCambiar({ ...valor, ...parte })
  return (
    <div className="flex flex-col gap-group">
      <Field label="Nombre" required error={errores.name}>
        <Input placeholder="Edificio Las Palmas" value={valor.name} onChange={(e) => cambiar({ name: e.target.value })} />
      </Field>
      {empresaNueva ?? (
        <BuscarEmpresa valor={valor.company} onElegir={(company) => cambiar({ company })} error={errores.company} onCrear={onCrearEmpresa} />
      )}
      <Field label="Ubicación" optional>
        <CampoDeDireccion placeholder="Av. Libertador 1234, localidad" value={valor.location} onChange={(location, ubicacion) => cambiar({ location, ubicacion })} />
      </Field>
      <div className="grid gap-group sm:grid-cols-2">
        <Field label="Superficie (m²)" optional error={errores.totalSurfaceM2}>
          <FormattedInput format="number" placeholder="2.500" value={valor.totalSurfaceM2} onValueChange={(v) => cambiar({ totalSurfaceM2: v })} />
        </Field>
        {editando ? (
          <Field label="Estado de la obra">
            <Select value={valor.status} onValueChange={(status) => cambiar({ status })}>
              {ESTADOS_DE_LA_OBRA.map((e) => (
                <SelectItem key={e.value} value={e.value}>
                  {e.label}
                </SelectItem>
              ))}
            </Select>
          </Field>
        ) : null}
      </div>
      {editando ? null : (
        <p className="text-meta text-ink-muted">La obra se crea en borrador hasta que el cliente complete la configuración inicial.</p>
      )}
    </div>
  )
}
