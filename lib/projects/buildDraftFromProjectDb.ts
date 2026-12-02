import {
  getProjectStructure,
  getProjectUnits,
  getProjectRubroGroups,
  getUnitTaskAssignments,
} from "@/app/project/[projectId]/configuracion/actions"
import {
  armarBorradorDeObra,
  equipoDesdeInvitaciones,
  type FilaDeInvitacionPendiente,
  type ProjectBasicsRow,
} from "@/lib/projects/armarBorradorDeObra"
import type { TeamMemberDraft } from "@/lib/projects/createProjectDraft"
import { createClient } from "@/utils/supabase/server"

async function loadPendingTeamInvitations(projectId: string): Promise<TeamMemberDraft[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("project_invitations")
    .select(
      `
      email,
      first_name,
      last_name,
      project_roles ( slug, label ),
      user_types ( slug )
    `,
    )
    .eq("project_id", projectId)
    .eq("status", "pending")

  if (error || !data) return []
  return equipoDesdeInvitaciones(data as FilaDeInvitacionPendiente[])
}

export async function buildDraftFromProjectDb(projectId: string, basicsRow: ProjectBasicsRow) {
  const id = projectId.trim()

  const [floors, units, groups, assignments, teamMembers] = await Promise.all([
    getProjectStructure(id),
    getProjectUnits(id),
    getProjectRubroGroups(id),
    getUnitTaskAssignments(id),
    loadPendingTeamInvitations(id),
  ])

  return armarBorradorDeObra(
    basicsRow,
    { floors, units, groups, assignmentsByUnit: assignments.byUnit },
    teamMembers,
  )
}
