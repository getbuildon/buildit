"use client"

import { useEffect, useState } from "react"
import { Plus, Trash2, UserPlus, Users } from "lucide-react"
import { Avatar } from "@/library/atoms/avatar/Avatar"
import { Badge } from "@/library/atoms/badge/Badge"
import { Button } from "@/library/atoms/button/Button"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { Input } from "@/library/atoms/input/Input"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Field } from "@/library/molecules/field/Field"
import { FormattedInput } from "@/library/molecules/formatted-input/FormattedInput"
import { errorDeMail, ordenarMail } from "@/lib/validaciones"
import { Select, SelectGroup, SelectItem } from "@/library/molecules/select/Select"
import { personasDeLaEmpresa } from "@/lib/api/obraNueva"
import {
  createTeamMemberDraft,
  getTeamRoleDisplay,
  teamMemberFullName,
  USER_TYPE_ROLES,
  type AvailableTeamMember,
  type CreateProjectDraft,
  type TeamMemberDraft,
} from "@/lib/projects/createProjectDraft"
import {
  decodeTeamRoleSelection,
  encodeTeamRoleSelection,
  getProjectUserTypeDisplayLabel,
  PROJECT_TEAM_SELECTABLE_USER_TYPES,
} from "@/lib/projects/projectUserTypeDisplay"

type CreateProjectTeamStepProps = {
  draft: CreateProjectDraft
  onChange: (patch: Partial<CreateProjectDraft>) => void
}

type MemberFormErrors = Partial<Record<"firstName" | "lastName" | "role" | "email", string>>


const ROLE_GROUPS = PROJECT_TEAM_SELECTABLE_USER_TYPES.map((userType) => ({
  userType,
  label: getProjectUserTypeDisplayLabel(userType) ?? userType,
  roles: USER_TYPE_ROLES[userType],
}))

/** Selector de rol agrupado por tipo de usuario. Los id y aria-* que pone el Field van al botón. */
function RoleSelect({
  value,
  onChange,
  ...aria
}: {
  value: string
  onChange: (value: string) => void
  id?: string
  "aria-describedby"?: string
  "aria-invalid"?: boolean | "true" | "false"
  "aria-required"?: boolean
}) {
  return (
    <Select
      {...aria}
      value={value || undefined}
      onValueChange={onChange}
      placeholder="Elegí un rol"
    >
      {ROLE_GROUPS.map((group) => (
        <SelectGroup key={group.userType} label={group.label}>
          {group.roles.map((role) => (
            <SelectItem key={role} value={encodeTeamRoleSelection(group.userType, role)}>
              {role}
            </SelectItem>
          ))}
        </SelectGroup>
      ))}
    </Select>
  )
}

const fullNameOf = (person: { firstName: string; lastName: string }) =>
  `${person.firstName} ${person.lastName}`.trim()

export function CreateProjectTeamStep({
  draft,
  onChange,
}: CreateProjectTeamStepProps) {
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [roleSelection, setRoleSelection] = useState("")
  const [email, setEmail] = useState("")
  const [formErrors, setFormErrors] = useState<MemberFormErrors>({})
  const [companyMembers, setCompanyMembers] = useState<AvailableTeamMember[]>([])

  useEffect(() => {
    if (!draft.companyId) return
    void personasDeLaEmpresa(draft.companyId).then(setCompanyMembers)
  }, [draft.companyId])

  const clearError = (field: keyof MemberFormErrors) => {
    setFormErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  const setTeamMembers = (teamMembers: TeamMemberDraft[]) => {
    onChange({ teamMembers })
  }

  const assignedEmails = new Set(
    draft.teamMembers.map((member) => member.email.toLowerCase()),
  )

  const addMember = () => {
    const trimmedFirst = firstName.trim()
    const trimmedLast = lastName.trim()
    const trimmedEmail = ordenarMail(email)
    const selectedRole = decodeTeamRoleSelection(roleSelection)

    // Se marcan todos los campos que faltan a la vez, cada uno con su mensaje debajo.
    const errors: MemberFormErrors = {}
    if (!trimmedFirst) errors.firstName = "Ingresá el nombre."
    if (!trimmedLast) errors.lastName = "Ingresá el apellido."
    if (!selectedRole) errors.role = "Elegí el rol."
    const emailError = errorDeMail(trimmedEmail)
    if (emailError) {
      errors.email = emailError
    } else if (assignedEmails.has(trimmedEmail)) {
      errors.email = "Ese mail ya está en el equipo."
    }

    setFormErrors(errors)
    if (Object.keys(errors).length > 0 || !selectedRole) return

    setTeamMembers([
      ...draft.teamMembers,
      createTeamMemberDraft(
        trimmedFirst,
        trimmedLast,
        trimmedEmail,
        selectedRole.userType,
        selectedRole.role,
      ),
    ])
    setFirstName("")
    setLastName("")
    setEmail("")
    setRoleSelection("")
  }

  const addAvailableMember = (memberId: string) => {
    const member = companyMembers.find((m) => m.id === memberId)
    if (!member || assignedEmails.has(member.email.toLowerCase())) return
    setTeamMembers([
      ...draft.teamMembers,
      createTeamMemberDraft(
        member.firstName,
        member.lastName,
        member.email,
        member.userType,
        member.role,
        member.avatarUrl,
      ),
    ])
  }

  const removeMember = (memberId: string) => {
    setTeamMembers(draft.teamMembers.filter((member) => member.id !== memberId))
  }

  const availableToAdd = companyMembers.filter(
    (member) => !assignedEmails.has(member.email.toLowerCase()),
  )

  return (
    <div className="flex flex-col gap-block">
      <p className="text-body text-ink-muted">
        Agregá a quienes van a trabajar en esta obra. Quien la crea entra como Owner.
      </p>

      <section aria-labelledby="equipo-nuevos" className="flex flex-col gap-snug">
        <div>
          <h3 id="equipo-nuevos" className="text-label">
            Nuevos miembros
          </h3>
          <p className="text-meta text-ink-muted">
            Para quienes no están en otras obras de la empresa.
          </p>
        </div>

        <div className="flex flex-col gap-snug rounded-control border border-line bg-canvas p-group">
          <div className="grid gap-snug sm:grid-cols-2 lg:grid-cols-3">
            <Field id="member-first-name" label="Nombre" required error={formErrors.firstName}>
              <Input
                value={firstName}
                autoComplete="off"
                onChange={(e) => {
                  setFirstName(e.target.value)
                  clearError("firstName")
                }}
              />
            </Field>
            <Field id="member-last-name" label="Apellido" required error={formErrors.lastName}>
              <Input
                value={lastName}
                autoComplete="off"
                onChange={(e) => {
                  setLastName(e.target.value)
                  clearError("lastName")
                }}
              />
            </Field>
            <Field id="member-role" label="Rol" required error={formErrors.role}>
              <RoleSelect
                value={roleSelection}
                onChange={(value) => {
                  setRoleSelection(value)
                  clearError("role")
                }}
              />
            </Field>
          </div>

          <div className="flex flex-col gap-snug sm:flex-row sm:items-start">
            <Field
              id="member-email"
              label="Mail"
              required
              error={formErrors.email}
              className="min-w-0 flex-1"
            >
              <FormattedInput
                format="email"
                value={email}
                onValueChange={(valor) => {
                  setEmail(valor)
                  clearError("email")
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    addMember()
                  }
                }}
              />
            </Field>
            <Button className="sm:mt-6.5" onClick={addMember}>
              <Icon icon={Plus} /> Agregar miembro
            </Button>
          </div>
        </div>
      </section>

      {availableToAdd.length > 0 ? (
        <section aria-labelledby="equipo-disponible" className="flex flex-col gap-snug">
          <div>
            <h3 id="equipo-disponible" className="text-label">
              Equipo disponible
            </h3>
            <p className="text-meta text-ink-muted">
              Ya trabajan en otras obras de la empresa.
            </p>
          </div>
          <ul className="grid gap-compact sm:grid-cols-2 lg:grid-cols-3">
            {availableToAdd.map((member) => {
              const name = fullNameOf(member)
              return (
                <li
                  key={member.id}
                  className="flex items-center gap-compact rounded-control border border-line bg-canvas-raised p-compact"
                >
                  <Avatar name={name || member.email} src={member.avatarUrl} size="sm" tone="naranja" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-label">{name}</span>
                    <span className="block truncate text-meta text-ink-muted">
                      {member.roleTitle}
                    </span>
                  </span>
                  <Button
                    size="compact"
                    variant="outline"
                    onClick={() => addAvailableMember(member.id)}
                  >
                    <Icon icon={UserPlus} size="xs" /> Agregar
                    <span className="sr-only"> a {name}</span>
                  </Button>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="equipo-asignado" className="flex flex-col gap-snug">
        <h3 id="equipo-asignado" className="text-label">
          Equipo asignado a esta obra
        </h3>

        {draft.teamMembers.length === 0 ? (
          <div className="rounded-control border border-dashed border-line">
            <EmptyState
              icon={Users}
              size="compact"
              title="Todavía no sumaste a nadie"
              description="Podés crear la obra igual y sumar al equipo después."
            />
          </div>
        ) : (
          <ul className="flex flex-col gap-compact">
            {draft.teamMembers.map((member) => {
              const roleDisplay = getTeamRoleDisplay(member.role)
              const userTypeLabel = getProjectUserTypeDisplayLabel(member.userType)
              const name = teamMemberFullName(member)
              return (
                <li
                  key={member.id}
                  className="flex items-center gap-snug rounded-control border border-line bg-action-soft p-snug"
                >
                  <Avatar name={name || member.email} src={member.avatarUrl} size="md" tone="naranja" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-label">{name}</span>
                    <span className="block truncate text-meta text-ink-muted">
                      {member.email}
                    </span>
                    <span className="mt-related flex flex-wrap items-center gap-related">
                      {userTypeLabel ? (
                        <Badge tone="action" size="compact">
                          {userTypeLabel}
                        </Badge>
                      ) : null}
                      <Badge tone="neutral" size="compact">
                        {roleDisplay.badge}
                      </Badge>
                      <span className="text-meta text-ink-muted">{roleDisplay.description}</span>
                    </span>
                  </span>
                  <IconButton
                    icon={Trash2}
                    label={`Quitar a ${name}`}
                    size="compact"
                    onClick={() => removeMember(member.id)}
                  />
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
