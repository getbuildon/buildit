"use server"

import { createClient } from "@/utils/supabase/server"
import { requireAuthenticatedUser } from "@/lib/authHelpers"

export type CreateCompanyInput = {
  name: string
  legal_name?: string
  country?: string
  /** Crearla igual aunque ya haya una con ese nombre. */
  confirmar?: boolean
}

export type CreateCompanyResult = { ok: true; companyId: string } | { ok: false; error: string; repetida?: boolean }

const NOMBRE_REPETIDO =
  "Ya hay una empresa con ese nombre en BuildOn. Si es la tuya, pedile a quien la administra que te sume. Si es otra, podés crearla igual."

export async function createCompany(input: CreateCompanyInput): Promise<CreateCompanyResult> {
  await requireAuthenticatedUser()
  const supabase = await createClient()

  const name = input.name.trim()
  if (!name) {
    return { ok: false, error: "El nombre de la empresa es obligatorio." }
  }

  if (!input.confirmar) {
    const { data: repetida } = await supabase.rpc("existe_empresa_con_nombre", { p_nombre: name })
    if (repetida === true) return { ok: false, repetida: true, error: NOMBRE_REPETIDO }
  }

  try {
    // Crea la empresa y agrega al usuario actual como owner en una sola transacción.
    // La función toma el usuario de la sesión (auth.uid()), no de un parámetro.
    const { data: companyId, error: createError } = await supabase.rpc(
      "create_company_with_owner",
      {
        p_name: name,
        p_legal_name: input.legal_name?.trim() || null,
        p_country: input.country?.trim() || null,
      }
    )

    if (createError || !companyId) {
      return { ok: false, error: createError?.message || "Error al crear la empresa." }
    }

    return { ok: true, companyId: companyId as string }
  } catch {
    return { ok: false, error: "Error al crear la empresa." }
  }
}
