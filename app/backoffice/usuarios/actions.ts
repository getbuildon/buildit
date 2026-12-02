"use server"

import { revalidatePath } from "next/cache"

import { isBackofficeEmail, requireBackofficeUser } from "@/lib/auth/backofficeAccess"
import { buildRegisterConfirmCallbackUrl } from "@/lib/auth/registerConfirmPath"
import { BACKOFFICE_USERS_PAGE_SIZE } from "@/lib/backoffice/usuariosQuery"
import { ORDENES_DE_USUARIOS, ordenParaLaBase, type OrdenDeLista } from "@/lib/backoffice/ordenDeLista"
import { formatCompanyRole } from "@/lib/company/formatCompanyRole"
import { getSiteOrigin } from "@/lib/invitations/siteOrigin"
import { createAdminClient } from "@/utils/supabase/admin"

import type { BackofficeUsersStatusKind } from "@/lib/backoffice/usuariosQuery"
import { resolveBackofficeUsersStatusFilter } from "@/lib/backoffice/usuariosQuery"

export type BackofficeUserMembership = {
  companyId: string
  companyName: string
  role: string
  roleSlug: string
  status: string
}

export type BackofficeUserRow = {
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string | null
  avatarUrl: string | null
  createdAt: string
  memberships: BackofficeUserMembership[]
  isActive: boolean
  collaborationProjectCount: number
}

export type BackofficeUserActionResult = { ok: true } | { ok: false; error: string }

export type CreateBackofficeUserInput = {
  firstName: string
  lastName: string
  email: string
  phone?: string
}

export type GetBackofficeUsersParams = {
  page?: number
  pageSize?: number
  search?: string
  statuses?: BackofficeUsersStatusKind[]
  orden?: OrdenDeLista
  ids?: string[]
}

export type BackofficeUsersResult = {
  users: BackofficeUserRow[]
  totalCount: number
  page: number
  pageSize: number
  totalPages: number
  conteo: { all: number; active: number; inactive: number }
}

function parsePage(value: number | undefined): number {
  if (!value || !Number.isFinite(value)) return 1
  return Math.max(1, Math.floor(value))
}

function parsePageSize(value: number | undefined): number {
  if (!value || !Number.isFinite(value)) return BACKOFFICE_USERS_PAGE_SIZE
  return Math.min(100, Math.max(1, Math.floor(value)))
}

export async function confirmBackofficeUser(
  userId: string,
): Promise<BackofficeUserActionResult> {
  const currentUser = await requireBackofficeUser()
  const admin = createAdminClient()

  if (userId === currentUser.id) {
    return { ok: false, error: "No podés confirmar tu propia cuenta desde acá." }
  }

  const { data: authUser, error: authError } =
    await admin.auth.admin.getUserById(userId)

  if (authError || !authUser.user) {
    return { ok: false, error: "No encontramos ese usuario." }
  }

  if (authUser.user.email_confirmed_at) {
    return { ok: false, error: "Ese usuario ya confirmó su email." }
  }

  const { error } = await admin.auth.admin.updateUserById(userId, {
    email_confirm: true,
  })

  if (error) {
    return { ok: false, error: error.message }
  }

  revalidatePath("/backoffice/usuarios")
  return { ok: true }
}

export async function deleteBackofficeUser(
  userId: string,
): Promise<BackofficeUserActionResult> {
  const currentUser = await requireBackofficeUser()
  const admin = createAdminClient()

  if (userId === currentUser.id) {
    return { ok: false, error: "No podés eliminar tu propia cuenta." }
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("email")
    .eq("id", userId)
    .maybeSingle()

  if (profileError) {
    return { ok: false, error: profileError.message }
  }

  if (!profile) {
    return { ok: false, error: "No encontramos ese usuario." }
  }

  if (isBackofficeEmail(profile.email)) {
    return { ok: false, error: "No podés eliminar un usuario con acceso al backoffice." }
  }

  const { error } = await admin.auth.admin.deleteUser(userId)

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
          "No se puede eliminar este usuario porque tiene actividad registrada en la plataforma.",
      }
    }

    return { ok: false, error: error.message }
  }

  revalidatePath("/backoffice/usuarios")
  return { ok: true }
}

function isDuplicateAuthEmailError(message: string): boolean {
  const normalized = message.toLowerCase()
  return (
    normalized.includes("already been registered") ||
    normalized.includes("already registered") ||
    normalized.includes("duplicate")
  )
}

export async function createBackofficeUser(
  input: CreateBackofficeUserInput,
): Promise<BackofficeUserActionResult> {
  await requireBackofficeUser()
  const admin = createAdminClient()

  const firstName = input.firstName.trim()
  const lastName = input.lastName.trim()
  const email = input.email.trim().toLowerCase()
  const phone = input.phone?.trim() || null
  const siteOrigin = getSiteOrigin()
  const redirectTo = buildRegisterConfirmCallbackUrl(siteOrigin)

  if (!firstName) {
    return { ok: false, error: "El nombre es requerido." }
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Ingresá un correo electrónico válido." }
  }

  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo,
    data: {
      first_name: firstName,
      last_name: lastName,
      password_setup_required: true,
    },
  })

  if (error) {
    if (isDuplicateAuthEmailError(error.message)) {
      return { ok: false, error: "Ya existe una cuenta con ese correo." }
    }

    return { ok: false, error: error.message }
  }

  const userId = data.user?.id

  if (!userId) {
    return { ok: false, error: "No pudimos crear el usuario." }
  }

  const { error: profileError } = await admin
    .from("profiles")
    .update({
      first_name: firstName,
      last_name: lastName,
      phone,
    })
    .eq("id", userId)

  if (profileError) {
    return { ok: false, error: profileError.message }
  }

  revalidatePath("/backoffice/usuarios")
  return { ok: true }
}

/** Busca, filtra, ordena y pagina en la base (función backoffice_usuarios). */
export async function getBackofficeUsers(
  params: GetBackofficeUsersParams = {},
): Promise<BackofficeUsersResult> {
  await requireBackofficeUser()
  const pageSize = parsePageSize(params.pageSize)

  const leer = async (page: number) => {
    const { data, error } = await createAdminClient().rpc("backoffice_usuarios", {
      p_busqueda: params.search?.trim() ?? "",
      p_estado: resolveBackofficeUsersStatusFilter(params.statuses ?? []),
      ...ordenParaLaBase(params.orden, ORDENES_DE_USUARIOS),
      p_desde: (page - 1) * pageSize,
      p_cantidad: pageSize,
      p_ids: params.ids ?? null,
    })
    if (error) throw new Error(error.message)
    return data as { total: number; conteo: BackofficeUsersResult["conteo"]; filas: BackofficeUserRow[] }
  }

  let page = parsePage(params.page)
  let datos = await leer(page)
  const totalPages = Math.max(1, Math.ceil(datos.total / pageSize))
  // Se pidió una página que ya no existe (se borraron registros): la última.
  if (page > totalPages) {
    page = totalPages
    datos = await leer(page)
  }

  return {
    users: datos.filas.map((u) => ({
      ...u,
      memberships: u.memberships.map((m) => ({ ...m, roleSlug: m.role, role: formatCompanyRole(m.role) })),
    })),
    totalCount: datos.total,
    page,
    pageSize,
    totalPages,
    conteo: datos.conteo,
  }
}
