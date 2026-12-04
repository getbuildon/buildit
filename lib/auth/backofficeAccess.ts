import { cache } from "react"
import { redirect } from "next/navigation"

import { requireAuthenticatedUser } from "@/lib/authHelpers"
import { createAdminClient } from "@/utils/supabase/admin"

let cachedAllowedEmails: Set<string> | null = null

function parseBackofficeAllowedEmails(raw: string | undefined): string[] {
  if (!raw?.trim()) return []

  return raw
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)
}

function getAllowedEmails(): Set<string> {
  if (cachedAllowedEmails) return cachedAllowedEmails

  cachedAllowedEmails = new Set(parseBackofficeAllowedEmails(process.env.BACKOFFICE_ALLOWED_EMAILS))
  return cachedAllowedEmails
}

/** Solo para mostrar el acceso en la home. */
export function isBackofficeEmail(email: string): boolean {
  return getAllowedEmails().has(email.trim().toLowerCase())
}

/** Si la cuenta (no el correo) está en la lista de la base. Una sola lectura por pedido. */
export const esSuperAdmin = cache(async (userId: string): Promise<boolean> => {
  const { data, error } = await createAdminClient().from("super_admins").select("user_id").eq("user_id", userId).maybeSingle()
  // Sin poder comprobarlo no se pasa.
  if (error) throw new Error("No pudimos comprobar tu acceso al backoffice. Probá de nuevo.")
  return data?.user_id === userId
})

/**
 * Lo que habilita el backoffice: que la cuenta sea super admin en la base. La variable de correos
 * solo decide a quién se le muestra el acceso en la home; no alcanza para entrar.
 */
export async function requireBackofficeUser() {
  const user = await requireAuthenticatedUser()

  if (!(await esSuperAdmin(user.id))) {
    redirect("/home")
  }

  return user
}
