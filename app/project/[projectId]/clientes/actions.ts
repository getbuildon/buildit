"use server"

import { createClient } from "@/utils/supabase/server"
import { createAdminClient } from "@/utils/supabase/admin"
import { requireAuthenticatedUser } from "@/lib/authHelpers"
import { checkProjectPermission, checkProjectSectionAccess } from "@/lib/project/projectAccess"
import { revalidateProjectPath } from "@/lib/project/revalidateProjectPath"
import { assertCanAddClientAccess, loadClientSeatSummary } from "@/lib/company/projectSubscriptionLimits"
import type { ClientSeatSummary } from "@/lib/company/subscriptionTypes"
import { getUnitPillLabel } from "@/lib/projects/floorLabels"
import { loadProjectCatalogIds } from "@/lib/projects/projectCatalogServer"
import { PROJECT_ROLE_SLUG } from "@/lib/projects/catalogSlugs"
import { errorDeMail, errorDeTelefono } from "@/lib/validaciones"

/** Las mismas reglas que la pantalla: el primer problema de correo o teléfono, o null. */
function errorDeContacto(data: { email?: string; phone: string | null }): string | null {
  return (data.email !== undefined ? errorDeMail(data.email) : undefined) ?? errorDeTelefono(data.phone) ?? null
}
import {
  assertPendingInvitationInProject,
  buildInvitationInsertExtras,
  dispatchProjectInvitation,
  findActiveClientUserIdInProject,
  findPendingProjectInvitationByEmail,
} from "@/lib/invitations/projectInvitationService"

export type ProjectClientUnit = {
  id: string
  label: string
  pillLabel: string
}

export type ProjectClient = {
  userId: string
  firstName: string
  lastName: string
  email: string
  phone: string | null
  avatarUrl: string | null
  units: ProjectClientUnit[]
}

export type ProjectClientInvitation = {
  invitationId: string
  firstName: string
  lastName: string
  email: string
  phone: string | null
  units: ProjectClientUnit[]
}

export type ProjectUnitOption = {
  id: string
  label: string
  pillLabel: string
}

export type ProjectClientsData = {
  clients: ProjectClient[]
  pendingInvitations: ProjectClientInvitation[]
  unitOptions: ProjectUnitOption[]
  seatSummary: ClientSeatSummary | null
}

export async function getProjectClientSeatSummary(
  projectId: string,
): Promise<ClientSeatSummary | null> {
  await requireAuthenticatedUser()
  const section = await checkProjectSectionAccess(projectId, "clientes")
  if (!section.ok) return null
  const supabase = await createClient()
  return loadClientSeatSummary(supabase, projectId)
}

type RawUnit = {
  id: string
  floor_id: string
  code: string | null
  sort_order: number
}

type RawFloor = {
  id: string
  name: string
  identifier: string | null
  sort_order: number
}

function buildUnitOptions(
  floors: RawFloor[],
  units: RawUnit[],
): ProjectUnitOption[] {
  const floorOrder = new Map(
    [...floors]
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((floor, index) => [floor.id, index]),
  )
  const floorById = new Map(floors.map((floor) => [floor.id, floor]))

  const unitsSorted = [...units].sort((a, b) => {
    const floorDiff =
      (floorOrder.get(a.floor_id) ?? 0) - (floorOrder.get(b.floor_id) ?? 0)
    if (floorDiff !== 0) return floorDiff
    return (a.sort_order ?? 0) - (b.sort_order ?? 0)
  })

  const unitsByFloor = new Map<string, RawUnit[]>()
  for (const unit of unitsSorted) {
    const list = unitsByFloor.get(unit.floor_id) ?? []
    list.push(unit)
    unitsByFloor.set(unit.floor_id, list)
  }

  return unitsSorted.map((unit) => {
    const floor = floorById.get(unit.floor_id)
    const floorUnits = unitsByFloor.get(unit.floor_id) ?? []
    const unitIndex = floorUnits.findIndex((item) => item.id === unit.id) + 1
    const pillLabel = getUnitPillLabel(
      { name: floor?.name ?? "Nivel", identifier: floor?.identifier ?? null },
      { id: unit.id, code: unit.code },
      unitIndex,
    )

    return {
      id: unit.id,
      pillLabel,
      label: `Unidad ${pillLabel}`,
    }
  })
}

function mapUnitsById(
  unitIds: string[],
  unitOptionById: Map<string, ProjectUnitOption>,
): ProjectClientUnit[] {
  return unitIds
    .map((unitId) => {
      const option = unitOptionById.get(unitId)
      if (!option) return null
      return {
        id: option.id,
        label: option.label,
        pillLabel: option.pillLabel,
      }
    })
    .filter((unit): unit is ProjectClientUnit => unit !== null)
}

async function validateUnitAssignment(
  admin: ReturnType<typeof createAdminClient>,
  projectId: string,
  unitIds: string[],
  excludeUserId?: string,
  excludeInvitationId?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (unitIds.length === 0) {
    return { ok: false, error: "Seleccioná al menos una unidad." }
  }

  const { data: projectUnits, error: unitsError } = await admin
    .from("project_units")
    .select("id")
    .eq("project_id", projectId)
    .in("id", unitIds)

  if (unitsError) return { ok: false, error: unitsError.message }
  if ((projectUnits ?? []).length !== unitIds.length) {
    return { ok: false, error: "Una o más unidades no son válidas." }
  }

  let activeQuery = admin
    .from("unit_clients")
    .select("unit_id, user_id")
    .in("unit_id", unitIds)
    .eq("status", "active")

  if (excludeUserId) {
    activeQuery = activeQuery.neq("user_id", excludeUserId)
  }

  const { data: activeAssignments, error: activeError } = await activeQuery
  if (activeError) return { ok: false, error: activeError.message }
  if ((activeAssignments ?? []).length > 0) {
    return { ok: false, error: "Una o más unidades ya están asignadas a otro cliente." }
  }

  let invitationQuery = admin
    .from("client_invitation_units")
    .select("unit_id, invitation_id")
    .in("unit_id", unitIds)

  if (excludeInvitationId) {
    invitationQuery = invitationQuery.neq("invitation_id", excludeInvitationId)
  }

  const { data: invitationAssignments, error: invitationError } =
    await invitationQuery

  if (invitationError) {
    if (invitationError.code === "42P01") return { ok: true }
    return { ok: false, error: invitationError.message }
  }

  const invitationIds = [
    ...new Set((invitationAssignments ?? []).map((row) => row.invitation_id)),
  ]

  if (invitationIds.length > 0) {
    const { data: pendingInvitations, error: pendingError } = await admin
      .from("project_invitations")
      .select("id")
      .in("id", invitationIds)
      .eq("project_id", projectId)
      .eq("status", "pending")

    if (pendingError) return { ok: false, error: pendingError.message }
    if ((pendingInvitations ?? []).length > 0) {
      return {
        ok: false,
        error: "Una o más unidades ya están reservadas en otra invitación pendiente.",
      }
    }
  }

  return { ok: true }
}

async function replaceInvitationUnits(
  admin: ReturnType<typeof createAdminClient>,
  invitationId: string,
  unitIds: string[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error: deleteError } = await admin
    .from("client_invitation_units")
    .delete()
    .eq("invitation_id", invitationId)

  if (deleteError) {
    if (deleteError.code === "42P01") return { ok: true }
    return { ok: false, error: deleteError.message }
  }

  if (unitIds.length === 0) return { ok: true }

  const { error: insertError } = await admin.from("client_invitation_units").insert(
    unitIds.map((unitId) => ({
      invitation_id: invitationId,
      unit_id: unitId,
    })),
  )

  if (insertError) {
    if (insertError.code === "42P01") return { ok: true }
    return { ok: false, error: insertError.message }
  }

  return { ok: true }
}

async function syncClientUnits(
  admin: ReturnType<typeof createAdminClient>,
  projectId: string,
  userId: string,
  unitIds: string[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  // Solo las unidades de ESTA obra: un cliente puede tener unidades en otras obras y no
  // se tocan (antes se desactivaban todas las que no estaban en la lista).
  const { data: currentRows, error: currentError } = await admin
    .from("unit_clients")
    .select("unit_id, status, unit:project_units!inner ( project_id )")
    .eq("user_id", userId)
    .eq("status", "active")
    .eq("unit.project_id", projectId)

  if (currentError) return { ok: false, error: currentError.message }

  const currentIds = new Set((currentRows ?? []).map((row) => row.unit_id))
  const nextIds = new Set(unitIds)

  const toDisable = [...currentIds].filter((unitId) => !nextIds.has(unitId))
  const toEnable = [...nextIds].filter((unitId) => !currentIds.has(unitId))

  if (toDisable.length > 0) {
    const { error } = await admin
      .from("unit_clients")
      .update({ status: "disabled", revoked_at: new Date().toISOString() })
      .eq("user_id", userId)
      .in("unit_id", toDisable)
      .eq("status", "active")

    if (error) return { ok: false, error: error.message }
  }

  for (const unitId of toEnable) {
    const { data: existing } = await admin
      .from("unit_clients")
      .select("id, status")
      .eq("user_id", userId)
      .eq("unit_id", unitId)
      .maybeSingle()

    if (existing?.status === "disabled") {
      const { error } = await admin
        .from("unit_clients")
        .update({ status: "active", revoked_at: null })
        .eq("id", existing.id)

      if (error) return { ok: false, error: error.message }
    } else if (!existing) {
      const { error } = await admin.from("unit_clients").insert({
        unit_id: unitId,
        user_id: userId,
        status: "active",
      })

      if (error) return { ok: false, error: error.message }
    }
  }

  return { ok: true }
}

export async function getProjectClientsData(
  projectId: string,
): Promise<ProjectClientsData> {
  await requireAuthenticatedUser()
  const section = await checkProjectSectionAccess(projectId, "clientes")
  if (!section.ok) {
    throw new Error(section.error)
  }
  const admin = createAdminClient()
  const supabase = await createClient()

  const [floorsRes, unitsRes, invitationsRes, rolesRes] = await Promise.all([
    admin
      .from("project_floors")
      .select("id, name, identifier, sort_order")
      .eq("project_id", projectId)
      .order("sort_order", { ascending: true }),
    admin
      .from("project_units")
      .select("id, floor_id, code, sort_order")
      .eq("project_id", projectId)
      .order("sort_order", { ascending: true }),
    supabase
      .from("project_invitations")
      .select("id, email, first_name, last_name, phone, role_id")
      .eq("project_id", projectId)
      .eq("status", "pending"),
    admin.from("project_roles").select("id, slug"),
  ])

  const floors = (floorsRes.data ?? []) as RawFloor[]
  const units = (unitsRes.data ?? []) as RawUnit[]
  const invitations = invitationsRes.data ?? []
  const roles = rolesRes.data ?? []

  const unitOptions = buildUnitOptions(floors, units)
  const unitOptionById = new Map(unitOptions.map((unit) => [unit.id, unit]))
  const unitIds = units.map((unit) => unit.id)

  const invitationIds = invitations.map((invitation) => invitation.id)
  const invitationUnitsRes =
    invitationIds.length > 0
      ? await admin
          .from("client_invitation_units")
          .select("invitation_id, unit_id")
          .in("invitation_id", invitationIds)
      : { data: [] }

  const invitationUnitsMap = new Map<string, string[]>()
  for (const row of invitationUnitsRes.data ?? []) {
    const list = invitationUnitsMap.get(row.invitation_id) ?? []
    list.push(row.unit_id)
    invitationUnitsMap.set(row.invitation_id, list)
  }

  const unitClientsData =
    unitIds.length > 0
      ? await admin
          .from("unit_clients")
          .select("unit_id, user_id")
          .in("unit_id", unitIds)
          .eq("status", "active")
      : { data: [] }

  const unitClientRows = unitClientsData.data ?? []
  const clientUserIds = [...new Set(unitClientRows.map((uc) => uc.user_id))]

  const profilesRes =
    clientUserIds.length > 0
      ? await admin
          .from("profiles")
          .select("id, email, avatar_url")
          .in("id", clientUserIds)
      : { data: [] as { id: string; email: string; avatar_url: string | null }[] }
  const membersRes =
    clientUserIds.length > 0
      ? await admin
          .from("project_members")
          .select("user_id, first_name, last_name, phone")
          .eq("project_id", projectId)
          .eq("is_active", true)
          .in("user_id", clientUserIds)
      : {
          data: [] as {
            user_id: string
            first_name: string
            last_name: string
            phone: string | null
          }[],
        }

  const profileById = new Map((profilesRes.data ?? []).map((p) => [p.id, p]))
  const memberFichaByUserId = new Map(
    (membersRes.data ?? []).map((member) => [member.user_id, member]),
  )

  const clientUnitsMap = new Map<string, string[]>()
  for (const uc of unitClientRows) {
    const list = clientUnitsMap.get(uc.user_id) ?? []
    list.push(uc.unit_id)
    clientUnitsMap.set(uc.user_id, list)
  }

  const clients: ProjectClient[] = clientUserIds
    .map((userId) => {
      const profile = profileById.get(userId)
      const ficha = memberFichaByUserId.get(userId)
      if (!profile && !ficha) return null
      return {
        userId,
        firstName: ficha?.first_name || "",
        lastName: ficha?.last_name || "",
        email: profile?.email ?? "",
        phone: ficha?.phone ?? null,
        avatarUrl: profile?.avatar_url ?? null,
        units: mapUnitsById(clientUnitsMap.get(userId) ?? [], unitOptionById),
      }
    })
    .filter((c): c is ProjectClient => c !== null)

  const clienteSlug = PROJECT_ROLE_SLUG.Cliente
  const roleById = new Map(roles.map((role) => [role.id, role.slug]))
  const pendingInvitations: ProjectClientInvitation[] = invitations
    .filter((invitation) => roleById.get(invitation.role_id) === clienteSlug)
    .map((invitation) => ({
      invitationId: invitation.id,
      firstName: invitation.first_name,
      lastName: invitation.last_name,
      email: invitation.email,
      phone: invitation.phone ?? null,
      units: mapUnitsById(
        invitationUnitsMap.get(invitation.id) ?? [],
        unitOptionById,
      ),
    }))

  const seatSummary = await loadClientSeatSummary(supabase, projectId)

  return { clients, pendingInvitations, unitOptions, seatSummary }
}

export async function addProjectClientInvitation(
  projectId: string,
  data: {
    firstName: string
    lastName: string
    email: string
    phone: string | null
    unitIds: string[]
  },
): Promise<
  | { ok: true; kind: "invitation"; invitation: ProjectClientInvitation }
  | { ok: false; error: string }
> {
  const permission = await checkProjectPermission(projectId, "manageClients")
  if (!permission.ok) return permission

  const problemaDeContacto = errorDeContacto(data)
  if (problemaDeContacto) return { ok: false, error: problemaDeContacto }

  const user = await requireAuthenticatedUser()
  const supabase = await createClient()
  const admin = createAdminClient()

  const normalizedEmail = data.email.trim().toLowerCase()

  const existingClientUserId = await findActiveClientUserIdInProject(
    admin,
    projectId,
    normalizedEmail,
  )
  if (existingClientUserId) {
    return { ok: false, error: "Ese correo ya está registrado como cliente." }
  }

  const pendingInvitation = await findPendingProjectInvitationByEmail(
    admin,
    projectId,
    normalizedEmail,
  )

  const unitValidation = await validateUnitAssignment(
    admin,
    projectId,
    data.unitIds,
    undefined,
    pendingInvitation?.id,
  )
  if (!unitValidation.ok) return unitValidation

  let catalog
  try {
    catalog = await loadProjectCatalogIds(supabase)
  } catch {
    return { ok: false, error: "No se pudo cargar la configuración del proyecto." }
  }

  try {
    const seatCheck = await assertCanAddClientAccess(supabase, projectId)
    if (!seatCheck.ok) return seatCheck
  } catch {
    return { ok: false, error: "No se pudo validar los límites del plan." }
  }

  const roleId = catalog.roleIds.Cliente
  const userTypeId = catalog.userTypeIds.Cliente

  if (pendingInvitation) {
    const { error: updateError } = await admin
      .from("project_invitations")
      .update({
        first_name: data.firstName.trim(),
        last_name: data.lastName.trim(),
        phone: data.phone?.trim() || null,
        user_type_id: userTypeId,
        role_id: roleId,
        invited_by: user.id,
      })
      .eq("id", pendingInvitation.id)
      .eq("project_id", projectId)
      .eq("status", "pending")

    if (updateError) return { ok: false, error: updateError.message }

    const unitsResult = await replaceInvitationUnits(
      admin,
      pendingInvitation.id,
      data.unitIds,
    )
    if (!unitsResult.ok) return unitsResult

    const emailResult = await dispatchProjectInvitation(admin, {
      invitationId: pendingInvitation.id,
    })
    if (!emailResult.ok) return emailResult

    const refreshed = await getProjectClientsData(projectId)
    const created = refreshed.pendingInvitations.find(
      (item) => item.invitationId === pendingInvitation.id,
    )
    if (!created) {
      return { ok: false, error: "No se pudo cargar la invitación." }
    }

    revalidateProjectPath(projectId, "clientes")
    return { ok: true, kind: "invitation", invitation: created }
  }

  const { data: projectRow } = await admin
    .from("projects")
    .select("company_id")
    .eq("id", projectId)
    .single()

  const invitationExtras = buildInvitationInsertExtras()

  const { data: invitation, error } = await supabase
    .from("project_invitations")
    .insert({
      project_id: projectId,
      company_id: projectRow?.company_id ?? null,
      email: normalizedEmail,
      first_name: data.firstName.trim(),
      last_name: data.lastName.trim(),
      phone: data.phone?.trim() || null,
      user_type_id: userTypeId,
      role_id: roleId,
      status: "pending",
      invited_by: user.id,
      expires_at: invitationExtras.expires_at,
      token_hash: invitationExtras.token_hash,
    })
    .select("id, email, first_name, last_name, phone")
    .single()

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "Ya existe una invitación pendiente para ese correo." }
    }
    return { ok: false, error: error.message }
  }

  const unitsResult = await replaceInvitationUnits(
    admin,
    invitation.id,
    data.unitIds,
  )
  if (!unitsResult.ok) {
    await admin.from("project_invitations").update({ status: "revoked" }).eq("id", invitation.id)
    return unitsResult
  }

  const emailResult = await dispatchProjectInvitation(admin, {
    invitationId: invitation.id,
  })

  if (!emailResult.ok) {
    await admin
      .from("project_invitations")
      .update({ status: "revoked" })
      .eq("id", invitation.id)
    await admin.from("client_invitation_units").delete().eq("invitation_id", invitation.id)
    return emailResult
  }

  const refreshed = await getProjectClientsData(projectId)
  const created =
    refreshed.pendingInvitations.find(
      (item) => item.invitationId === invitation.id,
    ) ??
    ({
      invitationId: invitation.id,
      firstName: invitation.first_name,
      lastName: invitation.last_name,
      email: invitation.email,
      phone: invitation.phone ?? null,
      units: mapUnitsById(
        data.unitIds,
        new Map(refreshed.unitOptions.map((unit) => [unit.id, unit])),
      ),
    } satisfies ProjectClientInvitation)

  revalidateProjectPath(projectId, "clientes")
  return { ok: true, kind: "invitation", invitation: created }
}

export async function updateProjectClientInvitation(
  projectId: string,
  invitationId: string,
  data: {
    firstName: string
    lastName: string
    email: string
    phone: string | null
    unitIds: string[]
  },
): Promise<
  | { ok: true; invitation: ProjectClientInvitation }
  | { ok: false; error: string }
> {
  const permission = await checkProjectPermission(projectId, "manageClients")
  if (!permission.ok) return permission

  const problemaDeContacto = errorDeContacto(data)
  if (problemaDeContacto) return { ok: false, error: problemaDeContacto }

  await requireAuthenticatedUser()
  const supabase = await createClient()
  const admin = createAdminClient()

  const unitValidation = await validateUnitAssignment(
    admin,
    projectId,
    data.unitIds,
    undefined,
    invitationId,
  )
  if (!unitValidation.ok) return unitValidation

  const { data: invitation, error } = await supabase
    .from("project_invitations")
    .update({
      email: data.email.trim().toLowerCase(),
      first_name: data.firstName.trim(),
      last_name: data.lastName.trim(),
      phone: data.phone?.trim() || null,
    })
    .eq("id", invitationId)
    .eq("project_id", projectId)
    .eq("status", "pending")
    .select("id, email, first_name, last_name, phone")
    .single()

  if (error || !invitation) {
    return { ok: false, error: error?.message ?? "Invitación no encontrada." }
  }

  const unitsResult = await replaceInvitationUnits(
    admin,
    invitationId,
    data.unitIds,
  )
  if (!unitsResult.ok) return unitsResult

  const refreshed = await getProjectClientsData(projectId)
  const updated = refreshed.pendingInvitations.find(
    (item) => item.invitationId === invitationId,
  )

  if (!updated) {
    return { ok: false, error: "No se pudo cargar la invitación actualizada." }
  }

  revalidateProjectPath(projectId, "clientes")
  return { ok: true, invitation: updated }
}

export async function updateProjectClient(
  projectId: string,
  userId: string,
  data: {
    firstName: string
    lastName: string
    phone: string | null
    unitIds: string[]
  },
): Promise<{ ok: true; client: ProjectClient } | { ok: false; error: string }> {
  const permission = await checkProjectPermission(projectId, "manageClients")
  if (!permission.ok) return permission

  const problemaDeContacto = errorDeContacto(data)
  if (problemaDeContacto) return { ok: false, error: problemaDeContacto }

  await requireAuthenticatedUser()
  const admin = createAdminClient()

  const unitValidation = await validateUnitAssignment(
    admin,
    projectId,
    data.unitIds,
    userId,
  )
  if (!unitValidation.ok) return unitValidation

  const { error: fichaError } = await admin
    .from("project_members")
    .update({
      first_name: data.firstName.trim(),
      last_name: data.lastName.trim(),
      phone: data.phone?.trim() || null,
    })
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .eq("is_active", true)

  if (fichaError) return { ok: false, error: fichaError.message }

  const unitsResult = await syncClientUnits(admin, projectId, userId, data.unitIds)
  if (!unitsResult.ok) return unitsResult

  const refreshed = await getProjectClientsData(projectId)
  const updated = refreshed.clients.find((client) => client.userId === userId)

  if (!updated) {
    return { ok: false, error: "No se pudo cargar el cliente actualizado." }
  }

  revalidateProjectPath(projectId, "clientes")
  return { ok: true, client: updated }
}

export async function copyClientInvitationLink(
  invitationId: string,
  projectId: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const permission = await checkProjectPermission(projectId, "manageClients")
  if (!permission.ok) return permission

  await requireAuthenticatedUser()
  const admin = createAdminClient()
  const pending = await assertPendingInvitationInProject(admin, invitationId, projectId)
  if (!pending.ok) return pending

  return dispatchProjectInvitation(admin, {
    invitationId,
    sendEmail: false,
  })
}

export async function resendClientInvitation(
  invitationId: string,
  projectId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const permission = await checkProjectPermission(projectId, "manageClients")
  if (!permission.ok) return permission

  await requireAuthenticatedUser()
  const admin = createAdminClient()
  const pending = await assertPendingInvitationInProject(admin, invitationId, projectId)
  if (!pending.ok) return pending

  const result = await dispatchProjectInvitation(admin, { invitationId })
  if (!result.ok) return result
  return { ok: true }
}

export async function revokeClientInvitation(
  invitationId: string,
  projectId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const permission = await checkProjectPermission(projectId, "manageClients")
  if (!permission.ok) return permission

  await requireAuthenticatedUser()
  const supabase = await createClient()
  const admin = createAdminClient()

  const { error } = await supabase
    .from("project_invitations")
    .update({ status: "revoked" })
    .eq("id", invitationId)
    .eq("project_id", projectId)

  if (error) return { ok: false, error: error.message }

  await admin.from("client_invitation_units").delete().eq("invitation_id", invitationId)

  revalidateProjectPath(projectId, "clientes")
  return { ok: true }
}

export async function removeProjectClient(
  projectId: string,
  userId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const permission = await checkProjectPermission(projectId, "manageClients")
  if (!permission.ok) return permission

  await requireAuthenticatedUser()
  const supabase = await createClient()

  const { data: units } = await supabase
    .from("project_units")
    .select("id")
    .eq("project_id", projectId)

  const unitIds = (units ?? []).map((unit) => unit.id)

  if (unitIds.length > 0) {
    const { error } = await supabase
      .from("unit_clients")
      .update({ status: "disabled", revoked_at: new Date().toISOString() })
      .in("unit_id", unitIds)
      .eq("user_id", userId)

    if (error) return { ok: false, error: error.message }
  }

  revalidateProjectPath(projectId, "clientes")
  return { ok: true }
}
