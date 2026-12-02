import { buildRegisterConfirmCallbackUrl } from "@/lib/auth/registerConfirmPath"
import { errorDeMail, errorDeTelefono } from "@/lib/backoffice/validaciones"
import { getSiteOrigin } from "@/lib/invitations/siteOrigin"
import type { createAdminClient } from "@/utils/supabase/admin"

export type DatosDeCuenta = { firstName: string; lastName: string; email: string; phone?: string }

function yaExiste(message: string): boolean {
  const normalized = message.toLowerCase()
  return normalized.includes("already been registered") || normalized.includes("already registered") || normalized.includes("duplicate")
}

export function errorDeCuenta(input: DatosDeCuenta): string | null {
  if (!input.firstName.trim()) return "El nombre es requerido."
  return errorDeMail(input.email) ?? errorDeTelefono(input.phone) ?? null
}

/** Vuelve a mandar el correo de alta a una cuenta que todavía no se confirmó. Solo para el servidor. */
export async function reenviarCuenta(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await admin.auth.admin.getUserById(userId)
  const user = data?.user
  if (error || !user?.email) return { ok: false, error: "No encontramos ese usuario." }
  if (user.email_confirmed_at) return { ok: false, error: "Ese usuario ya confirmó su cuenta." }
  const { error: envio } = await admin.auth.admin.inviteUserByEmail(user.email, {
    redirectTo: buildRegisterConfirmCallbackUrl(getSiteOrigin()),
    data: user.user_metadata,
  })
  if (!envio) return { ok: true }
  const texto = envio.message.toLowerCase()
  if (envio.status === 429 || texto.includes("rate limit") || texto.includes("security purposes")) {
    return { ok: false, error: "Ya se envió hace un momento. Esperá un minuto y probá de nuevo." }
  }
  return { ok: false, error: "No pudimos reenviar el correo. Probá de nuevo." }
}

/** Crea la cuenta y le manda el correo para confirmar. Solo para el servidor. */
export async function crearCuenta(
  admin: ReturnType<typeof createAdminClient>,
  input: DatosDeCuenta,
): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const invalido = errorDeCuenta(input)
  if (invalido) return { ok: false, error: invalido }
  const firstName = input.firstName.trim()
  const lastName = input.lastName.trim()

  const { data, error } = await admin.auth.admin.inviteUserByEmail(input.email.trim().toLowerCase(), {
    redirectTo: buildRegisterConfirmCallbackUrl(getSiteOrigin()),
    data: { first_name: firstName, last_name: lastName, password_setup_required: true },
  })
  if (error) return { ok: false, error: yaExiste(error.message) ? "Ya existe una cuenta con ese correo." : error.message }
  const userId = data.user?.id
  if (!userId) return { ok: false, error: "No pudimos crear el usuario." }

  const { error: perfil } = await admin
    .from("profiles")
    .update({ first_name: firstName, last_name: lastName, phone: input.phone?.trim() || null })
    .eq("id", userId)
  if (perfil) return { ok: false, error: perfil.message }
  return { ok: true, userId }
}
