import type { createAdminClient } from "@/utils/supabase/admin"

type Resultado = { ok: true } | { ok: false; error: string }

/** Nombrar dueño de una empresa. Solo para el servidor: quien llama ya comprobó el acceso. */

async function validateUserCanBeCompanyOwner(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  exceptCompanyId?: string,
): Promise<Resultado> {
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

export async function assignCompanyOwner(
  admin: ReturnType<typeof createAdminClient>,
  companyId: string,
  userId: string,
): Promise<Resultado> {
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

  // Cada empresa tiene un solo dueño: el actual pasa a administrador. Si lo que sigue falla, se
  // le devuelve el lugar.
  const { data: demoted, error: demoteError } = await admin
    .from("company_members")
    .update({ role: "admin" })
    .eq("company_id", companyId)
    .eq("role", "owner")
    .eq("status", "active")
    .neq("user_id", userId)
    .select("id")

  if (demoteError) {
    return { ok: false, error: demoteError.message }
  }

  // También vale para quien había sido quitado de la empresa (queda una fila por persona).
  const { error } = await admin
    .from("company_members")
    .upsert(
      { company_id: companyId, user_id: userId, role: "owner", status: "active", disabled_at: null },
      { onConflict: "company_id,user_id" },
    )

  if (error) {
    for (const row of demoted ?? []) {
      await admin.from("company_members").update({ role: "owner" }).eq("id", row.id)
    }
    return { ok: false, error: error.message }
  }

  return { ok: true }
}
