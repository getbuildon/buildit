"use server"

import { createAdminClient } from "@/utils/supabase/admin"
import { createClient } from "@/utils/supabase/server"
import { setLoginAudience } from "@/lib/auth/loginAudienceActions"
import { projectHref } from "@/lib/project/routes"
import { getPasswordStrengthError, mapPasswordPolicyError } from "@/lib/auth/passwordValidation"
import {
  acceptProjectInvitation,
  buildInvitationAcceptPath,
  findProfileByEmail,
  loadInvitationUnitLabels,
  loadPendingInvitationForAccept,
} from "@/lib/invitations/projectInvitationService"
import { PROJECT_ROLE_SLUG } from "@/lib/projects/catalogSlugs"

export type InvitationSetupData = {
  invitationId: string
  token: string
  firstName: string
  lastName: string
  email: string
  projectId: string
  projectName: string
  organizationName: string
  inviterName: string
  roleLabel: string
  userTypeLabel: string
}

export type InvitationAcceptContext =
  | { status: "invalid" }
  | { status: "wrong_account"; email: string }
  | { status: "login_required"; nextPath: string }
  | { status: "ready"; mode: "setup" | "confirm"; data: InvitationSetupData }

export type AcceptInvitationResult = { ok: true; redirectTo: string } | { ok: false; error: string }

/** Deja a la persona en el portal que le toca según con qué rol la invitaron. */
async function entrarALaObra(
  result: Awaited<ReturnType<typeof acceptProjectInvitation>>,
): Promise<AcceptInvitationResult> {
  if (!result.ok) return result
  await setLoginAudience(result.isClient ? "cliente" : "equipo")
  return { ok: true, redirectTo: projectHref(result.projectId, result.isClient ? "mi-unidad" : undefined) }
}

function formatPersonName(firstName: string, lastName: string, fallback: string) {
  const name = [firstName, lastName].filter(Boolean).join(" ").trim()
  return name || fallback
}

export async function getInvitationAcceptContext(
  invitationId: string,
  token: string,
): Promise<InvitationAcceptContext> {
  const admin = createAdminClient()
  const invitation = await loadPendingInvitationForAccept(admin, invitationId, token)
  if (!invitation) return { status: "invalid" }

  const { data: inviterProfile } = await admin
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", invitation.invited_by)
    .maybeSingle()

  const data: InvitationSetupData = {
    invitationId: invitation.id,
    token: token.trim(),
    firstName: invitation.first_name,
    lastName: invitation.last_name,
    email: invitation.email,
    projectId: invitation.project_id,
    projectName: invitation.projectName,
    organizationName: invitation.organizationName,
    inviterName: formatPersonName(
      inviterProfile?.first_name ?? "",
      inviterProfile?.last_name ?? "",
      "Un miembro del equipo",
    ),
    roleLabel: invitation.roleLabel,
    userTypeLabel: invitation.userTypeLabel,
  }

  const existingProfile = await findProfileByEmail(admin, invitation.email)
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const sessionEmail = user?.email?.trim().toLowerCase() ?? null
  const inviteEmail = invitation.email.trim().toLowerCase()

  if (sessionEmail && sessionEmail !== inviteEmail) {
    return { status: "wrong_account", email: invitation.email }
  }

  if (existingProfile) {
    if (!user) {
      return {
        status: "login_required",
        nextPath: buildInvitationAcceptPath(invitation.id, token.trim()),
      }
    }
    return { status: "ready", mode: "confirm", data }
  }

  if (user && sessionEmail === inviteEmail) {
    return { status: "ready", mode: "confirm", data }
  }

  return { status: "ready", mode: "setup", data }
}

export async function completeInvitationSetup(
  invitationId: string,
  token: string,
  password: string,
): Promise<AcceptInvitationResult> {
  const trimmed = password.trim()
  const strengthError = getPasswordStrengthError(trimmed)
  if (strengthError) {
    return { ok: false, error: strengthError }
  }

  const admin = createAdminClient()
  const invitation = await loadPendingInvitationForAccept(admin, invitationId, token)
  if (!invitation) {
    return { ok: false, error: "La invitación no es válida o expiró." }
  }

  const existingProfile = await findProfileByEmail(admin, invitation.email)
  if (existingProfile) {
    return {
      ok: false,
      error: "Este correo ya tiene una cuenta. Iniciá sesión para aceptar la invitación.",
    }
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: invitation.email.trim().toLowerCase(),
    password: trimmed,
    email_confirm: true,
    user_metadata: {
      first_name: invitation.first_name,
      last_name: invitation.last_name,
    },
  })

  if (createError || !created.user) {
    const alreadyExists =
      createError?.message?.toLowerCase().includes("already") ||
      createError?.message?.toLowerCase().includes("registered") ||
      createError?.message?.toLowerCase().includes("exists")
    return {
      ok: false,
      error: alreadyExists
        ? "Este correo ya tiene una cuenta. Iniciá sesión para aceptar la invitación."
        : mapPasswordPolicyError(createError?.message ?? "") ??
          "No pudimos crear tu cuenta. Intentá de nuevo.",
    }
  }

  const supabase = await createClient()
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: invitation.email.trim().toLowerCase(),
    password: trimmed,
  })
  if (signInError) {
    return {
      ok: false,
      error:
        "Tu cuenta se creó, pero no pudimos iniciar sesión. Entrá con tu correo y contraseña para aceptar la invitación.",
    }
  }

  return entrarALaObra(await acceptProjectInvitation(admin, invitation.id, created.user.id, invitation.email))
}

export async function confirmInvitationAcceptance(
  invitationId: string,
  token: string,
): Promise<AcceptInvitationResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email) {
    return { ok: false, error: "Tenés que iniciar sesión para aceptar esta invitación." }
  }

  const admin = createAdminClient()
  const invitation = await loadPendingInvitationForAccept(admin, invitationId, token)
  if (!invitation) {
    return { ok: false, error: "La invitación no es válida o expiró." }
  }

  return entrarALaObra(await acceptProjectInvitation(admin, invitation.id, user.id, user.email))
}

/* ------------------------------------------------------------------
 * Invitaciones pendientes dentro de la app (sin el link del mail).
 * La sesión prueba quién es la persona: solo se ven y se aceptan las
 * invitaciones a su propio correo. Requiere el registro libre cerrado
 * (disable_signup): si cualquiera pudiera crear una cuenta con un mail
 * ajeno, podría quedarse con invitaciones que no son suyas.
 * ------------------------------------------------------------------ */

export type MiInvitacionPendiente = {
  id: string
  projectName: string
  organizationName: string
  inviterName: string
  roleLabel: string
  userTypeLabel: string
  esCliente: boolean
  unidades: string[]
}

async function correoDeLaSesion(): Promise<{ id: string; email: string } | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email || !user.email_confirmed_at) return null
  return { id: user.id, email: user.email.trim().toLowerCase() }
}

function primero<T>(valor: T | T[] | null | undefined): T | null {
  if (!valor) return null
  return Array.isArray(valor) ? (valor[0] ?? null) : valor
}

export async function getMisInvitacionesPendientes(): Promise<MiInvitacionPendiente[]> {
  const sesion = await correoDeLaSesion()
  if (!sesion) return []

  const admin = createAdminClient()
  const { data, error } = await admin
    .from("project_invitations")
    .select(
      `
      id,
      expires_at,
      invited_by,
      created_at,
      role:project_roles ( slug, label ),
      user_type:user_types ( label ),
      project:projects ( name, company:companies ( name ) )
    `,
    )
    .eq("email", sesion.email)
    .eq("status", "pending")
    .order("created_at", { ascending: false })

  if (error || !data) return []

  const ahora = Date.now()
  const vigentes = data.filter((fila) => !fila.expires_at || new Date(fila.expires_at).getTime() > ahora)
  if (vigentes.length === 0) return []

  const idsQueInvitan = [...new Set(vigentes.map((fila) => fila.invited_by).filter(Boolean))] as string[]
  const { data: perfiles } = idsQueInvitan.length
    ? await admin.from("profiles").select("id, first_name, last_name").in("id", idsQueInvitan)
    : { data: [] as { id: string; first_name: string | null; last_name: string | null }[] }
  const nombres = new Map(
    (perfiles ?? []).map((p) => [p.id, formatPersonName(p.first_name ?? "", p.last_name ?? "", "Un miembro del equipo")]),
  )

  return Promise.all(
    vigentes.map(async (fila) => {
      const rol = primero(fila.role as { slug?: string; label?: string } | { slug?: string; label?: string }[] | null)
      const tipo = primero(fila.user_type as { label?: string } | { label?: string }[] | null)
      const obra = primero(
        fila.project as
          | { name?: string; company?: { name?: string } | { name?: string }[] | null }
          | { name?: string; company?: { name?: string } | { name?: string }[] | null }[]
          | null,
      )
      const empresa = primero(obra?.company)
      const esCliente = rol?.slug === PROJECT_ROLE_SLUG.Cliente
      return {
        id: fila.id,
        projectName: obra?.name?.trim() || "una obra",
        organizationName: empresa?.name?.trim() || "",
        inviterName: nombres.get(fila.invited_by as string) ?? "Un miembro del equipo",
        roleLabel: rol?.label?.trim() || "miembro del equipo",
        userTypeLabel: tipo?.label?.trim() || "colaborador",
        esCliente,
        unidades: esCliente ? await loadInvitationUnitLabels(admin, fila.id) : [],
      }
    }),
  )
}

export async function aceptarMiInvitacion(invitationId: string): Promise<AcceptInvitationResult> {
  const sesion = await correoDeLaSesion()
  if (!sesion) return { ok: false, error: "Tenés que iniciar sesión para aceptar esta invitación." }
  // acceptProjectInvitation vuelve a revisar que esté pendiente, vigente y que sea para este correo.
  return entrarALaObra(await acceptProjectInvitation(createAdminClient(), invitationId.trim(), sesion.id, sesion.email))
}

export async function rechazarMiInvitacion(
  invitationId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const sesion = await correoDeLaSesion()
  if (!sesion) return { ok: false, error: "Tenés que iniciar sesión." }

  const admin = createAdminClient()
  const { data, error } = await admin
    .from("project_invitations")
    .update({ status: "revoked" })
    .eq("id", invitationId.trim())
    .eq("email", sesion.email)
    .eq("status", "pending")
    .select("id")

  if (error) return { ok: false, error: "No pudimos rechazar la invitación. Probá de nuevo." }
  if (!data?.length) return { ok: false, error: "Esta invitación ya no está pendiente." }
  return { ok: true }
}

