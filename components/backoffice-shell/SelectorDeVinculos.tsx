"use client"

import { useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Search } from "lucide-react"

import { BuscarEmpresa, type EmpresaElegida } from "@/app/backoffice/proyectos/BuscarEmpresa"
import { getBackofficeProjects } from "@/app/backoffice/proyectos/actions"
import { Checkbox } from "@/library/atoms/checkbox/Checkbox"
import { Label } from "@/library/atoms/label/Label"
import { Field } from "@/library/molecules/field/Field"
import { InputGroup } from "@/library/molecules/input-group/InputGroup"
import { Select, SelectItem } from "@/library/molecules/select/Select"
import { backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { entraATodas, rolesDeTipo, TIPOS_PARA_VINCULAR, type TipoParaVincular, type Vinculos } from "@/lib/backoffice/vinculos"
import { COMPANY_ROLES, formatCompanyRole, type CompanyRole } from "@/lib/company/formatCompanyRole"
import type { ProjectTeamRole } from "@/lib/projects/createProjectDraft"

/** Lo que se está eligiendo: empresa y rol, y obras con su tipo y cargo. */
export type ValorDeVinculos = {
  empresa: EmpresaElegida | null
  rolDeEmpresa: CompanyRole
  obras: { id: string; name: string }[]
  tipo: TipoParaVincular
  rol: ProjectTeamRole
}

export function vinculosVacios(empresa: EmpresaElegida | null = null): ValorDeVinculos {
  return { empresa, rolDeEmpresa: "member", obras: [], tipo: "Operador", rol: rolesDeTipo("Operador")[0] }
}

export function aVinculos(v: ValorDeVinculos): Vinculos {
  return {
    empresa: v.empresa ? { id: v.empresa.id, rol: v.rolDeEmpresa } : null,
    obras: v.obras.length > 0 ? { ids: v.obras.map((o) => o.id), tipo: v.tipo, rol: v.rol } : null,
  }
}

type Props = {
  valor: ValorDeVinculos
  onCambiar: (valor: ValorDeVinculos) => void
  /** La empresa ya está definida (se suma desde su ficha): solo se eligen las obras. */
  empresaFija?: boolean
}

/** Elegir la empresa, el rol y las obras de una persona. */
export function SelectorDeVinculos({ valor, onCambiar, empresaFija = false }: Props) {
  const cambiar = (parte: Partial<ValorDeVinculos>) => onCambiar({ ...valor, ...parte })
  const accedeATodas = valor.empresa !== null && entraATodas(valor.rolDeEmpresa)

  return (
    <div className="flex flex-col gap-group">
      {empresaFija ? null : (
        <>
          <BuscarEmpresa opcional valor={valor.empresa} onElegir={(empresa) => cambiar({ empresa, obras: [] })} />
          {valor.empresa ? (
            <Field
              label="Rol en la empresa"
              required
              description={
                valor.rolDeEmpresa === "owner"
                  ? "Entra a todas las obras. Quien es dueño hoy pasa a ser administrador."
                  : accedeATodas
                    ? "Entra a todas las obras de la empresa."
                    : "No entra a ninguna obra por este rol: elegí abajo a cuáles."
              }
            >
              <Select
                value={valor.rolDeEmpresa}
                onValueChange={(rol) =>
                  cambiar({ rolDeEmpresa: rol as CompanyRole, obras: entraATodas(rol as CompanyRole) ? [] : valor.obras })
                }
              >
                {COMPANY_ROLES.map((rol) => (
                  <SelectItem key={rol} value={rol}>
                    {formatCompanyRole(rol)}
                  </SelectItem>
                ))}
              </Select>
            </Field>
          ) : null}
        </>
      )}
      {accedeATodas ? null : (
        <>
          <ElegirObras empresa={valor.empresa} elegidas={valor.obras} onCambiar={(obras) => cambiar({ obras })} />
          {valor.obras.length > 0 ? (
            <div className="grid gap-group sm:grid-cols-2">
              <Field label="Tipo de usuario" required description="Define los permisos en la obra.">
                <Select
                  value={valor.tipo}
                  onValueChange={(t) => cambiar({ tipo: t as TipoParaVincular, rol: rolesDeTipo(t as TipoParaVincular)[0] })}
                >
                  {TIPOS_PARA_VINCULAR.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </Select>
              </Field>
              <Field label="Rol en la obra" required description={valor.obras.length > 1 ? "El mismo en todas las elegidas." : undefined}>
                <Select value={valor.rol} onValueChange={(rol) => cambiar({ rol: rol as ProjectTeamRole })}>
                  {rolesDeTipo(valor.tipo).map((rol) => (
                    <SelectItem key={rol} value={rol}>
                      {rol}
                    </SelectItem>
                  ))}
                </Select>
              </Field>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}

function ElegirObras({
  empresa,
  elegidas,
  onCambiar,
}: {
  empresa: EmpresaElegida | null
  elegidas: { id: string; name: string }[]
  onCambiar: (obras: { id: string; name: string }[]) => void
}) {
  const [texto, setTexto] = useState("")
  const buscar = texto.trim()
  // Con empresa se listan sus obras; sin empresa hay que buscar.
  const habilitada = empresa !== null || buscar.length >= 2
  const query = useQuery({
    queryKey: [...backofficeQueryKeys.all, "obras-para-elegir", empresa?.id ?? null, buscar],
    queryFn: () => getBackofficeProjects({ companyId: empresa?.id, search: buscar, pageSize: 30, orden: { key: "nombre", direction: "asc" } }),
    enabled: habilitada,
    placeholderData: keepPreviousData,
  })
  const ids = new Set(elegidas.map((o) => o.id))
  // Las elegidas se ven siempre, aunque la búsqueda ya no las traiga.
  const filas = [
    ...elegidas.map((o) => ({ ...o, empresa: null as string | null })),
    ...(habilitada ? (query.data?.projects ?? []) : [])
      .filter((o) => !ids.has(o.id))
      .map((o) => ({ id: o.id, name: o.name, empresa: empresa ? null : (o.company?.name ?? null) })),
  ]

  return (
    <fieldset className="flex flex-col gap-compact">
      <legend className="pb-compact text-label">
        Obras <span className="font-regular text-ink-muted">{elegidas.length > 0 ? `(${elegidas.length} elegidas)` : "(opcional)"}</span>
      </legend>
      <InputGroup
        type="search"
        aria-label="Buscar obras"
        placeholder={empresa ? `Buscar en ${empresa.name}` : "Buscar obra"}
        start={<Search />}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        // Enter acá busca: no manda el formulario que lo contiene.
        onKeyDown={(e) => (e.key === "Enter" ? e.preventDefault() : undefined)}
        onClear={() => setTexto("")}
      />
      {filas.length > 0 ? (
        <ul className="flex max-h-48 flex-col overflow-y-auto rounded-control border border-line p-related">
          {filas.map((o) => (
            <li key={o.id} className="flex items-center gap-compact px-compact py-related">
              <Checkbox
                id={`obra-${o.id}`}
                checked={ids.has(o.id)}
                onCheckedChange={(si) => onCambiar(si ? [...elegidas, { id: o.id, name: o.name }] : elegidas.filter((x) => x.id !== o.id))}
              />
              <Label htmlFor={`obra-${o.id}`} variant="option" className="min-w-0 flex-1">
                {o.name} {o.empresa ? <span className="text-meta text-ink-muted">{o.empresa}</span> : null}
              </Label>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-meta text-ink-muted" aria-live="polite">
        {!habilitada
          ? "Escribí al menos 2 letras para buscar."
          : query.isError
            ? "No pudimos buscar las obras. Probá de nuevo."
            : query.isPending
              ? "Buscando…"
              : query.data.totalCount === 0
                ? empresa && !buscar
                  ? "La empresa todavía no tiene obras."
                  : "No encontramos obras con esa búsqueda."
                : query.data.totalCount > query.data.projects.length
                  ? `Hay ${query.data.totalCount}: buscá por nombre para ver las demás.`
                  : ""}
      </p>
    </fieldset>
  )
}
