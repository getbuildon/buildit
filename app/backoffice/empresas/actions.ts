"use server"

import { revalidatePath } from "next/cache"

import { requireBackofficeUser } from "@/lib/auth/backofficeAccess"
import { BACKOFFICE_EMPRESAS_PAGE_SIZE } from "@/lib/backoffice/empresasQuery"
import { ORDENES_DE_EMPRESAS, ordenParaLaBase, type OrdenDeLista } from "@/lib/backoffice/ordenDeLista"
import { COMPANY_ROLES, type CompanyRole } from "@/lib/company/formatCompanyRole"
import { createAdminClient } from "@/utils/supabase/admin"

export type BackofficeCompanyOwner = {
  userId: string
  name: string
  email: string
}

export type BackofficeCompanyRow = {
  id: string
  name: string
  legalName: string | null
  country: string | null
  taxId: string | null
  owner: BackofficeCompanyOwner | null
  memberCount: number
  projectCount: number
  debtUsd: number
  createdAt: string
}

export type BackofficeOwnerCandidate = {
  id: string
  name: string
  email: string
}

export type BackofficeCompanyActionResult = { ok: true } | { ok: false; error: string }

export type BackofficeCompanyRole = CompanyRole

export type BackofficeCompanyMember = {
  id: string
  userId: string
  name: string
  email: string
  role: BackofficeCompanyRole
}

export type BackofficeCompanyInput = {
  name: string
  legalName?: string
  country?: string
  taxId?: string
  ownerUserId?: string | null
}

export type GetBackofficeCompaniesParams = {
  page?: number
  pageSize?: number
  search?: string
  orden?: OrdenDeLista
  ids?: string[]
}

export type BackofficeCompaniesResult = {
  companies: BackofficeCompanyRow[]
  totalCount: number
  page: number
  pageSize: number
  totalPages: number
}

function parsePage(value: number | undefined): number {
  if (!value || !Number.isFinite(value)) return 1
  return Math.max(1, Math.floor(value))
}

function parsePageSize(value: number | undefined): number {
  if (!value || !Number.isFinite(value)) return BACKOFFICE_EMPRESAS_PAGE_SIZE
  return Math.min(100, Math.max(1, Math.floor(value)))
}

function normalizeCompanyInput(input: BackofficeCompanyInput) {
  const name = input.name.trim()

  if (!name) {
    return { ok: false as const, error: "El nombre de la empresa es obligatorio." }
  }

  return {
    ok: true as const,
    data: {
      name,
      legal_name: input.legalName?.trim() || null,
      country: input.country?.trim() || null,
      tax_id: input.taxId?.trim() || null,
    },
  }
}

function formatProfileName(
  firstName: string,
  lastName: string,
  email: string,
): string {
  const name = [firstName, lastName].filter(Boolean).join(" ").trim()
  return name || email
}

async function getOwnersByCompanyIds(
  admin: ReturnType<typeof createAdminClient>,
  companyIds: string[],
): Promise<Map<string, BackofficeCompanyOwner>> {
  if (companyIds.length === 0) return new Map()

  const { data: ownerMembers, error } = await admin
    .from("company_members")
    .select("company_id, user_id")
    .in("company_id", companyIds)
    .eq("role", "owner")
    .eq("status", "active")

  if (error) {
    throw new Error(error.message)
  }

  if (!ownerMembers?.length) return new Map()

  const userIds = [...new Set(ownerMembers.map((row) => row.user_id as string))]

  const { data: profiles, error: profilesError } = await admin
    .from("profiles")
    .select("id, first_name, last_name, email")
    .in("id", userIds)

  if (profilesError) {
    throw new Error(profilesError.message)
  }

  const profileById = new Map(
    (profiles ?? []).map((profile) => [profile.id as string, profile]),
  )

  const ownersByCompany = new Map<string, BackofficeCompanyOwner>()

  for (const row of ownerMembers) {
    const companyId = row.company_id as string
    if (ownersByCompany.has(companyId)) continue

    const profile = profileById.get(row.user_id as string)
    if (!profile) continue

    ownersByCompany.set(companyId, {
      userId: profile.id as string,
      name: formatProfileName(
        profile.first_name ?? "",
        profile.last_name ?? "",
        profile.email,
      ),
      email: profile.email,
    })
  }

  return ownersByCompany
}

async function validateUserCanBeCompanyOwner(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  exceptCompanyId?: string,
): Promise<BackofficeCompanyActionResult | { ok: true }> {
  let query = admin
    .from("company_members")
    .select("company_id")
    .eq("user_id", userId)
    .eq("role", "owner")
    .eq("status", "active")
    .limit(1)

  if (exceptCompanyId) {
    query = query.neq("company_id", exceptCompanyId)
  }

  const { data, error } = await query

  if (error) {
    return { ok: false, error: error.message }
  }

  if (data && data.length > 0) {
    return {
      ok: false,
      error: "Este usuario ya es owner de otra empresa.",
    }
  }

  return { ok: true }
}

async function assignCompanyOwner(
  admin: ReturnType<typeof createAdminClient>,
  companyId: string,
  userId: string,
): Promise<BackofficeCompanyActionResult> {
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle()

  if (profileError) {
    return { ok: false, error: profileError.message }
  }

  if (!profile) {
    return { ok: false, error: "No encontramos ese usuario." }
  }

  const ownerValidation = await validateUserCanBeCompanyOwner(
    admin,
    userId,
    companyId,
  )
  if (!ownerValidation.ok) {
    return ownerValidation
  }

  const { error: demoteError } = await admin
    .from("company_members")
    .update({ role: "admin" })
    .eq("company_id", companyId)
    .eq("role", "owner")
    .eq("status", "active")

  if (demoteError) {
    return { ok: false, error: demoteError.message }
  }

  const { data: existingMember, error: existingError } = await admin
    .from("company_members")
    .select("id")
    .eq("company_id", companyId)
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle()

  if (existingError) {
    return { ok: false, error: existingError.message }
  }

  if (existingMember) {
    const { error } = await admin
      .from("company_members")
      .update({ role: "owner" })
      .eq("id", existingMember.id)

    if (error) {
      return { ok: false, error: error.message }
    }
  } else {
    const { error } = await admin.from("company_members").insert({
      company_id: companyId,
      user_id: userId,
      role: "owner",
      status: "active",
    })

    if (error) {
      return { ok: false, error: error.message }
    }
  }

  return { ok: true }
}

/** Busca, ordena y pagina en la base (función backoffice_empresas). */
export async function getBackofficeCompanies(
  params: GetBackofficeCompaniesParams = {},
): Promise<BackofficeCompaniesResult> {
  await requireBackofficeUser()
  const pageSize = parsePageSize(params.pageSize)

  const leer = async (page: number) => {
    const { data, error } = await createAdminClient().rpc("backoffice_empresas", {
      p_busqueda: params.search?.trim() ?? "",
      ...ordenParaLaBase(params.orden, ORDENES_DE_EMPRESAS),
      p_desde: (page - 1) * pageSize,
      p_cantidad: pageSize,
      p_ids: params.ids ?? null,
    })
    if (error) throw new Error(error.message)
    return data as { total: number; filas: BackofficeCompanyRow[] }
  }

  let page = parsePage(params.page)
  let datos = await leer(page)
  const totalPages = Math.max(1, Math.ceil(datos.total / pageSize))
  if (page > totalPages) {
    page = totalPages
    datos = await leer(page)
  }

  return { companies: datos.filas, totalCount: datos.total, page, pageSize, totalPages }
}

export async function createBackofficeCompany(
  input: BackofficeCompanyInput,
): Promise<BackofficeCompanyActionResult> {
  await requireBackofficeUser()
  const admin = createAdminClient()

  const normalized = normalizeCompanyInput(input)
  if (!normalized.ok) return normalized

  const { data: created, error } = await admin
    .from("companies")
    .insert(normalized.data)
    .select("id")
    .single()

  if (error || !created) {
    return { ok: false, error: error?.message ?? "No pudimos crear la empresa." }
  }

  if (input.ownerUserId) {
    const ownerResult = await assignCompanyOwner(admin, created.id, input.ownerUserId)
    if (!ownerResult.ok) {
      await admin.from("companies").delete().eq("id", created.id)
      return ownerResult
    }
  }

  revalidatePath("/backoffice/empresas")
  return { ok: true }
}

export async function searchBackofficeOwnerCandidates(
  search: string,
  options?: { exceptCompanyId?: string },
): Promise<BackofficeOwnerCandidate[]> {
  await requireBackofficeUser()
  const { data, error } = await createAdminClient().rpc("backoffice_buscar_personas", {
    p_busqueda: search,
    p_empresa: options?.exceptCompanyId ?? null,
    p_rol: "owner",
    p_sin_otros_duenos: true,
  })
  if (error) throw new Error(error.message)
  return (data ?? []) as BackofficeOwnerCandidate[]
}

export async function updateBackofficeCompany(
  companyId: string,
  input: BackofficeCompanyInput,
): Promise<BackofficeCompanyActionResult> {
  await requireBackofficeUser()
  const admin = createAdminClient()

  const normalized = normalizeCompanyInput(input)
  if (!normalized.ok) return normalized

  const { data: existing, error: existingError } = await admin
    .from("companies")
    .select("id")
    .eq("id", companyId)
    .maybeSingle()

  if (existingError) {
    return { ok: false, error: existingError.message }
  }

  if (!existing) {
    return { ok: false, error: "No encontramos esa empresa." }
  }

  const { error } = await admin
    .from("companies")
    .update(normalized.data)
    .eq("id", companyId)

  if (error) {
    return { ok: false, error: error.message }
  }

  if (input.ownerUserId) {
    const ownersByCompany = await getOwnersByCompanyIds(admin, [companyId])
    const currentOwner = ownersByCompany.get(companyId)

    if (currentOwner?.userId !== input.ownerUserId) {
      const ownerResult = await assignCompanyOwner(admin, companyId, input.ownerUserId)
      if (!ownerResult.ok) {
        return ownerResult
      }
    }
  }

  revalidatePath("/backoffice/empresas")
  return { ok: true }
}

function isCompanyRole(value: string): value is BackofficeCompanyRole {
  return (COMPANY_ROLES as readonly string[]).includes(value)
}

export async function getBackofficeCompanyMembers(
  companyId: string,
): Promise<BackofficeCompanyMember[]> {
  await requireBackofficeUser()
  const admin = createAdminClient()

  const { data: members, error } = await admin
    .from("company_members")
    .select("id, user_id, role")
    .eq("company_id", companyId)
    .eq("status", "active")
    .order("created_at", { ascending: true })

  if (error) {
    throw new Error(error.message)
  }

  const userIds = [...new Set((members ?? []).map((row) => row.user_id as string))]
  if (userIds.length === 0) return []

  const { data: profiles, error: profilesError } = await admin
    .from("profiles")
    .select("id, first_name, last_name, email")
    .in("id", userIds)

  if (profilesError) {
    throw new Error(profilesError.message)
  }

  const profileById = new Map(
    (profiles ?? []).map((profile) => [profile.id as string, profile]),
  )

  return (members ?? [])
    .map((row) => {
      const profile = profileById.get(row.user_id as string)
      if (!profile || !isCompanyRole(row.role)) return null

      return {
        id: row.id as string,
        userId: profile.id as string,
        name: formatProfileName(
          profile.first_name ?? "",
          profile.last_name ?? "",
          profile.email,
        ),
        email: profile.email,
        role: row.role,
      }
    })
    .filter((member): member is BackofficeCompanyMember => member !== null)
}

export async function searchBackofficeMemberCandidates(
  search: string,
  options?: { companyId?: string; role?: BackofficeCompanyRole },
): Promise<BackofficeOwnerCandidate[]> {
  await requireBackofficeUser()
  const { data, error } = await createAdminClient().rpc("backoffice_buscar_personas", {
    p_busqueda: search,
    p_empresa: options?.companyId ?? null,
    p_rol: options?.role ?? null,
    p_sin_otros_duenos: options?.role === "owner",
  })
  if (error) throw new Error(error.message)
  return (data ?? []) as BackofficeOwnerCandidate[]
}

export async function addBackofficeCompanyMember(
  companyId: string,
  userId: string,
  role: BackofficeCompanyRole,
): Promise<BackofficeCompanyActionResult> {
  await requireBackofficeUser()
  const admin = createAdminClient()

  const { data: company, error: companyError } = await admin
    .from("companies")
    .select("id")
    .eq("id", companyId)
    .maybeSingle()

  if (companyError) return { ok: false, error: companyError.message }
  if (!company) return { ok: false, error: "No encontramos esa empresa." }

  if (role === "owner") {
    const result = await assignCompanyOwner(admin, companyId, userId)
    if (result.ok) revalidatePath("/backoffice/empresas")
    return result
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle()

  if (profileError) return { ok: false, error: profileError.message }
  if (!profile) return { ok: false, error: "No encontramos ese usuario." }

  const { data: existingMember, error: existingError } = await admin
    .from("company_members")
    .select("id, role, status")
    .eq("company_id", companyId)
    .eq("user_id", userId)
    .maybeSingle()

  if (existingError) return { ok: false, error: existingError.message }

  if (existingMember?.status === "active" && existingMember.role === "owner") {
    const { data: owners, error: ownersError } = await admin
      .from("company_members")
      .select("id")
      .eq("company_id", companyId)
      .eq("role", "owner")
      .eq("status", "active")

    if (ownersError) return { ok: false, error: ownersError.message }
    if ((owners ?? []).length === 1) {
      return { ok: false, error: "La empresa debe tener al menos un owner." }
    }
  }

  if (existingMember) {
    const { error } = await admin
      .from("company_members")
      .update({ role, status: "active", disabled_at: null })
      .eq("id", existingMember.id)

    if (error) return { ok: false, error: error.message }
  } else {
    const { error } = await admin.from("company_members").insert({
      company_id: companyId,
      user_id: userId,
      role,
      status: "active",
    })

    if (error) return { ok: false, error: error.message }
  }

  revalidatePath("/backoffice/empresas")
  return { ok: true }
}

export async function removeBackofficeCompanyMember(
  companyId: string,
  memberId: string,
): Promise<BackofficeCompanyActionResult> {
  await requireBackofficeUser()
  const admin = createAdminClient()

  const { data: targetMember, error: targetError } = await admin
    .from("company_members")
    .select("id, role")
    .eq("id", memberId)
    .eq("company_id", companyId)
    .eq("status", "active")
    .maybeSingle()

  if (targetError) return { ok: false, error: targetError.message }
  if (!targetMember) return { ok: false, error: "No encontramos ese miembro." }

  if (targetMember.role === "owner") {
    const { data: owners, error: ownersError } = await admin
      .from("company_members")
      .select("id")
      .eq("company_id", companyId)
      .eq("role", "owner")
      .eq("status", "active")

    if (ownersError) return { ok: false, error: ownersError.message }
    if ((owners ?? []).length === 1) {
      return { ok: false, error: "La empresa debe tener al menos un owner." }
    }
  }

  const { error } = await admin
    .from("company_members")
    .update({ status: "disabled", disabled_at: new Date().toISOString() })
    .eq("id", memberId)

  if (error) return { ok: false, error: error.message }

  revalidatePath("/backoffice/empresas")
  return { ok: true }
}

export async function deleteBackofficeCompany(
  companyId: string,
): Promise<BackofficeCompanyActionResult> {
  await requireBackofficeUser()
  const admin = createAdminClient()

  const { data: existing, error: existingError } = await admin
    .from("companies")
    .select("id, name")
    .eq("id", companyId)
    .maybeSingle()

  if (existingError) {
    return { ok: false, error: existingError.message }
  }

  if (!existing) {
    return { ok: false, error: "No encontramos esa empresa." }
  }

  const { error } = await admin.from("companies").delete().eq("id", companyId)

  if (error) {
    const message = error.message.toLowerCase()

    if (
      message.includes("foreign key") ||
      message.includes("violates") ||
      message.includes("restrict")
    ) {
      return {
        ok: false,
        error:
          "No se puede eliminar esta empresa porque tiene proyectos o datos asociados.",
      }
    }

    return { ok: false, error: error.message }
  }

  revalidatePath("/backoffice/empresas")
  return { ok: true }
}
