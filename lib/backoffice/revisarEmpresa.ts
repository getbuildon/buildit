import { errorDeIdentificacion, ordenarIdentificacion } from "@/lib/backoffice/validaciones"
import type { createAdminClient } from "@/utils/supabase/admin"

type Datos = { name: string; legalName?: string | null; country?: string | null; taxId?: string | null }
export type ColumnasDeEmpresa = { name: string; legal_name: string | null; country: string | null; tax_id: string | null }

/**
 * Valida los datos de una empresa y que no haya otra con el mismo nombre. Solo para el servidor.
 * `actual`: la que se edita; lo que no cambió no se vuelve a exigir (puede venir de antes).
 */
export async function revisarEmpresa(
  admin: ReturnType<typeof createAdminClient>,
  datos: Datos,
  actual?: { id: string; name: string; tax_id: string | null; country: string | null },
): Promise<{ ok: true; data: ColumnasDeEmpresa } | { ok: false; error: string }> {
  const name = datos.name.trim().replace(/\s+/g, " ")
  if (!name) return { ok: false, error: "El nombre de la empresa es obligatorio." }
  if (name.length > 200) return { ok: false, error: "El nombre de la empresa es demasiado largo." }
  const country = datos.country?.trim() || null
  const taxId = datos.taxId?.trim() || null

  if (!actual || (actual.tax_id ?? null) !== taxId || (actual.country ?? null) !== country) {
    const identificacion = errorDeIdentificacion(taxId, country)
    if (identificacion) return { ok: false, error: identificacion }
  }
  if (!actual || actual.name.trim() !== name) {
    const { data, error } = await admin.rpc("backoffice_empresas_parecidas", { p_nombre: name, p_excluir: actual?.id ?? null })
    if (error) return { ok: false, error: error.message }
    const igual = ((data ?? []) as { name: string; igual: boolean }[]).find((e) => e.igual)
    if (igual) return { ok: false, error: `Ya existe una empresa con ese nombre («${igual.name}»). Elegí la existente.` }
  }
  return { ok: true, data: { name, legal_name: datos.legalName?.trim() || null, country, tax_id: ordenarIdentificacion(taxId, country) } }
}
