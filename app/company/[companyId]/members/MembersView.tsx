"use client"

import { useEffect, useState } from "react"
import { Clock, Users } from "lucide-react"

import { Badge } from "@/library/atoms/badge/Badge"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Notice } from "@/library/molecules/notice/Notice"

import { PantallaDeEmpresaCargando } from "@/components/company-shell/CompanyWorkspaceSkeleton"
import { formatArgentinaCalendarDate } from "@/lib/datetime/argentinaDateTime"
import type { CompanyMember } from "./actions"
import { miembrosDeLaEmpresa as getCompanyMembers } from "@/lib/api/empresa"

/**
 * Miembros de la empresa armados con la librería BuildOn: la lista de personas (y las
 * invitaciones pendientes) con su rol, y qué puede hacer cada rol. Solo lectura.
 */

type CompanyMemberRole = CompanyMember["role"]

const ROLE_LABELS: Record<CompanyMemberRole, string> = {
  owner: "Propietario",
  admin: "Administrador",
  billing: "Facturación",
  member: "Miembro",
}

const ROLE_DESCRIPTIONS: Array<{ label: string; description: string }> = [
  {
    label: "Propietario",
    description: "Accede a todas las obras. No va al equipo ni ocupa cupo.",
  },
  {
    label: "Administrador",
    description: "Accede a todas las obras. No va al equipo ni ocupa cupo. Gestiona usuarios y configuración.",
  },
  {
    label: "Facturación",
    description: "Acceso a la facturación y pagos.",
  },
  {
    label: "Miembro",
    description: "Acceso de lectura a los datos de la empresa.",
  },
]

const ENVOLTORIO = "mx-auto flex w-full max-w-reading flex-col gap-group py-compact sm:gap-block sm:py-block"

type MembersViewProps = {
  companyId: string
}

function fecha(valor: string | null) {
  return valor ? formatArgentinaCalendarDate(valor) : "N/A"
}

export function MembersView({ companyId }: MembersViewProps) {
  const [members, setMembers] = useState<CompanyMember[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadMembers = async () => {
      const result = await getCompanyMembers(companyId)
      if (result.ok) {
        setMembers(result.members)
      } else {
        setError(result.error)
      }
      setLoading(false)
    }
    void loadMembers()
  }, [companyId])

  if (loading) {
    return <PantallaDeEmpresaCargando etiqueta="Cargando los miembros…" forma="miembros" />
  }

  if (error) {
    return (
      <div className={ENVOLTORIO}>
        <Notice tone="danger">{error}</Notice>
      </div>
    )
  }

  return (
    <div className={ENVOLTORIO}>
      <div className="flex flex-col gap-compact">
        <h1 className="text-headline">Miembros</h1>
        <p className="text-body text-ink-muted">Usuarios de la empresa y sus roles</p>
      </div>

      <section aria-labelledby="miembros-de-la-empresa" className="rounded-surface border border-line bg-canvas-raised shadow-hint">
        <h2 id="miembros-de-la-empresa" className="sr-only">
          Miembros
        </h2>
        {members.length === 0 ? (
          <EmptyState icon={Users} title="Sin miembros" description="No hay miembros en esta empresa aún." size="compact" />
        ) : (
          <ul>
            {members.map((member) => {
              const isInvitation = member.user_id === null
              return (
                <li
                  key={member.id}
                  className="flex flex-col gap-snug border-b border-line p-group last:border-b-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-col gap-related">
                    <div className="flex flex-wrap items-center gap-compact">
                      <p className="truncate text-label font-semibold text-ink">{member.email}</p>
                      {isInvitation ? (
                        <Badge tone="caution" size="compact" icon={Clock}>
                          Pendiente
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-meta text-ink-muted">
                      {isInvitation ? `Invitado el ${fecha(member.joined_at)}` : `Se unió el ${fecha(member.joined_at)}`}
                    </p>
                  </div>
                  <Badge tone="action" className="self-start sm:self-auto">
                    {ROLE_LABELS[member.role]}
                  </Badge>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="roles-disponibles" className="flex flex-col gap-snug rounded-surface border border-line bg-canvas-sunken p-group">
        <h2 id="roles-disponibles" className="text-meta font-medium text-ink-muted">
          Roles disponibles
        </h2>
        <dl className="grid gap-snug sm:grid-cols-2">
          {ROLE_DESCRIPTIONS.map((role) => (
            <div key={role.label} className="flex flex-col gap-related">
              <dt className="text-label font-semibold text-ink">{role.label}</dt>
              <dd className="text-meta text-ink-muted">{role.description}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}
