import type { createAdminClient } from "@/utils/supabase/admin"

type Resultado = { ok: true } | { ok: false; error: string }

/** Nombrar dueño de una empresa. Solo para el servidor: quien llama ya comprobó el acceso. */

/** Qué pasa con quien era dueño hasta ahora: sigue en la empresa como administrador, o sale. */
export type DuenoAnterior = "admin" | "quitar"

/**
 * Una persona puede ser dueña de varias empresas; cada empresa tiene un solo dueño (lo
 * asegura la base con un índice único).
 */
export async function assignCompanyOwner(
  admin: ReturnType<typeof createAdminClient>,
  companyId: string,
  userId: string,
  anterior: DuenoAnterior = "admin",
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

  // Cada empresa tiene un solo dueño: el actual pasa a administrador o sale de la empresa.
  // Si lo que sigue falla, se le devuelve el lugar.
  const { data: demoted, error: demoteError } = await admin
    .from("company_members")
    .update(anterior === "quitar" ? { role: "admin", status: "disabled", disabled_at: new Date().toISOString() } : { role: "admin" })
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
      await admin.from("company_members").update({ role: "owner", status: "active", disabled_at: null }).eq("id", row.id)
    }
    return { ok: false, error: error.message }
  }

  return { ok: true }
}
