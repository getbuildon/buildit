import {
  type CreateProjectDraft,
  type ProjectTeamRole,
  type ProjectUserType,
  type ProjectWorkStage,
  type TeamMemberDraft,
} from "@/lib/projects/createProjectDraft"
import { PROJECT_ROLE_SLUG, USER_TYPE_SLUG } from "@/lib/projects/catalogSlugs"
import { formatTotalSurfaceFromNumber } from "@/lib/projects/totalSurfaceInput"
import { buildConfigDraftFromProjectData } from "@/lib/projects/unitTaskAssignments"

/**
 * Arma el borrador de una obra con lo que hay en la base. Lo usan la server action y la
 * lectura del servidor de datos (lib/api/obraNueva.ts): la regla está una sola vez.
 */

export type ProjectBasicsRow = {
  name: string | null
  location: string | null
  start_date: string | null
  end_date: string | null
  total_surface_m2: number | null
  company_id: string | null
  building_type: string | null
  companyName: string | null
}

type UnaOVarias<T> = T | T[] | null
export type FilaDeInvitacionPendiente = {
  email: string
  first_name: string | null
  last_name: string | null
  project_roles: UnaOVarias<{ slug: string; label: string }>
  user_types: UnaOVarias<{ slug: string }>
}

type Estructura = Parameters<typeof buildConfigDraftFromProjectData>[0]

function parseWorkStage(buildingType: string | null): ProjectWorkStage {
  return buildingType === "in_execution" ? "in_execution" : "not_started"
}

export function equipoDesdeInvitaciones(filas: FilaDeInvitacionPendiente[]): TeamMemberDraft[] {
  const roleBySlug = new Map<string, ProjectTeamRole>(
    Object.entries(PROJECT_ROLE_SLUG).map(([label, slug]) => [slug, label as ProjectTeamRole]),
  )
  const userTypeBySlug = new Map<string, ProjectUserType>(
    Object.entries(USER_TYPE_SLUG).map(([label, slug]) => [slug, label as ProjectUserType]),
  )

  return filas.map((row, index) => {
    const roleRaw = row.project_roles
    const userTypeRaw = row.user_types

    const roleRow = roleRaw
      ? Array.isArray(roleRaw)
        ? roleRaw[0]
        : roleRaw
      : null
    const userTypeRow = userTypeRaw
      ? Array.isArray(userTypeRaw)
        ? userTypeRaw[0]
        : userTypeRaw
      : null

    const role = roleBySlug.get(roleRow?.slug ?? "") ?? "Residente"
    const userType = userTypeBySlug.get(userTypeRow?.slug ?? "") ?? "Operador"

    return {
      id: `invite-${index}-${row.email}`,
      firstName: row.first_name ?? "",
      lastName: row.last_name ?? "",
      email: row.email,
      roleTitle: roleRow?.label ?? role,
      userType,
      role,
    }
  })
}

export function armarBorradorDeObra(
  basicsRow: ProjectBasicsRow,
  estructura: Pick<Estructura, "floors" | "units" | "groups" | "assignmentsByUnit">,
  teamMembers: TeamMemberDraft[],
): { draft: CreateProjectDraft; hasDbFloors: boolean; hasDbRubros: boolean; hasDbTeam: boolean } {
  const configDraft = buildConfigDraftFromProjectData({
    projectName: basicsRow.name ?? "",
    location: basicsRow.location ?? "",
    ...estructura,
  })

  return {
    draft: {
      ...configDraft,
      companyId: basicsRow.company_id,
      companyName: basicsRow.companyName ?? "",
      totalSurface: formatTotalSurfaceFromNumber(basicsRow.total_surface_m2),
      startDate: basicsRow.start_date ?? "",
      endDate: basicsRow.end_date ?? "",
      workStage: parseWorkStage(basicsRow.building_type),
      teamMembers,
    },
    hasDbFloors: estructura.floors.length > 0,
    hasDbRubros: estructura.groups.length > 0,
    hasDbTeam: teamMembers.length > 0,
  }
}
