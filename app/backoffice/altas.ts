"use server"

import { createBackofficeProject, type BackofficeProjectActionResult, type BackofficeProjectCreateInput } from "@/app/backoffice/proyectos/actions"
import { requireBackofficeUser } from "@/lib/auth/backofficeAccess"
import { crearCuenta, errorDeCuenta, reenviarCuenta, type DatosDeCuenta } from "@/lib/backoffice/crearCuenta"
import { assignCompanyOwner } from "@/lib/backoffice/duenoDeEmpresa"
import { normalizeProjectSubscriptionInput } from "@/lib/backoffice/projectSubscriptionForm"
import { revisarEmpresa } from "@/lib/backoffice/revisarEmpresa"
import { aplicarVinculos, revisarVinculos } from "@/lib/backoffice/vincularPersona"
import type { Vinculos } from "@/lib/backoffice/vinculos"
import { dispatchProjectInvitation } from "@/lib/invitations/projectInvitationService"
import { createAdminClient } from "@/utils/supabase/admin"

/** Altas del backoffice: personas con su empresa y sus obras, y obras con su empresa. */

/** `aviso`: la cuenta se creó, pero algo de lo demás quedó sin hacer. */
export type ResultadoDeAlta = { ok: true; aviso?: string } | { ok: false; error: string }

/** V11-11: invita a una persona y la deja vinculada. */
export async function invitarPersona(datos: DatosDeCuenta, vinculos: Vinculos): Promise<ResultadoDeAlta> {
  await requireBackofficeUser()
  const admin = createAdminClient()
  const invalido = errorDeCuenta(datos)
  if (invalido) return { ok: false, error: invalido }
  const revision = await revisarVinculos(admin, null, vinculos)
  if (!revision.ok) return revision

  const cuenta = await crearCuenta(admin, datos)
  if (!cuenta.ok) return cuenta
  const vinculado = await aplicarVinculos(admin, cuenta.userId, vinculos)
  if (!vinculado.ok) return { ok: true, aviso: `La cuenta se creó y el correo salió, pero no pudimos vincularla: ${vinculado.error}` }
  return { ok: true }
}

/** V11-13: le da a alguien que ya tiene cuenta un rol en una empresa y las obras elegidas. */
export async function vincularPersona(userId: string, vinculos: Vinculos): Promise<BackofficeProjectActionResult> {
  await requireBackofficeUser()
  const admin = createAdminClient()
  const { data: perfil, error } = await admin.from("profiles").select("id").eq("id", userId).maybeSingle()
  if (error) return { ok: false, error: error.message }
  if (!perfil) return { ok: false, error: "No encontramos ese usuario." }
  if (!vinculos.empresa && !vinculos.obras?.ids.length) return { ok: false, error: "Elegí una empresa o al menos una obra." }
  const revision = await revisarVinculos(admin, userId, vinculos)
  if (!revision.ok) return revision
  return aplicarVinculos(admin, userId, vinculos)
}

export type EmpresaNueva = {
  name: string
  legalName?: string
  country?: string
  taxId?: string
  /** Alguien con cuenta o una persona nueva (recibe el correo para confirmar). */
  responsable: { userId: string } | { nueva: DatosDeCuenta }
}

/** V11-19: crea la empresa, su responsable y la obra. Si algo falla, la empresa no queda. */
export async function crearObraConEmpresa(
  obra: Omit<BackofficeProjectCreateInput, "companyId">,
  empresa: EmpresaNueva,
): Promise<ResultadoDeAlta> {
  await requireBackofficeUser()
  const admin = createAdminClient()

  // Todo lo que se puede revisar antes de escribir (y de mandar el correo).
  const datosDeEmpresa = await revisarEmpresa(admin, empresa)
  if (!datosDeEmpresa.ok) return datosDeEmpresa
  if (!obra.name.trim()) return { ok: false, error: "El nombre del proyecto es obligatorio." }
  const suscripcion = normalizeProjectSubscriptionInput(obra.subscription)
  if (!suscripcion.ok) return suscripcion
  if ("nueva" in empresa.responsable) {
    const invalido = errorDeCuenta(empresa.responsable.nueva)
    if (invalido) return { ok: false, error: `Responsable: ${invalido}` }
  }

  const { data: creada, error } = await admin
    .from("companies")
    .insert(datosDeEmpresa.data)
    .select("id")
    .single()
  if (error || !creada) return { ok: false, error: error?.message ?? "No pudimos crear la empresa." }
  const companyId = creada.id as string

  let cuentaNueva = false
  const deshacer = async (mensaje: string): Promise<ResultadoDeAlta> => {
    const { error: borrado } = await admin.from("companies").delete().eq("id", companyId)
    const partes = [mensaje]
    if (borrado) partes.push("La empresa quedó creada: revisala antes de repetirlo.")
    if (cuentaNueva) partes.push("La cuenta del responsable sí se creó: al repetirlo, elegilo como persona con cuenta.")
    return { ok: false, error: partes.join(" ") }
  }

  let userId: string
  if ("userId" in empresa.responsable) userId = empresa.responsable.userId
  else {
    const cuenta = await crearCuenta(admin, empresa.responsable.nueva)
    if (!cuenta.ok) return deshacer(`Responsable: ${cuenta.error}`)
    cuentaNueva = true
    userId = cuenta.userId
  }
  const dueno = await assignCompanyOwner(admin, companyId, userId)
  if (!dueno.ok) return deshacer(dueno.error)
  const resultado = await createBackofficeProject({ ...obra, companyId })
  if (!resultado.ok) return deshacer(resultado.error)
  return { ok: true }
}

/** V11-16: vuelve a mandar el correo a una cuenta sin confirmar. */
export async function reenviarInvitacionDeCuenta(userId: string): Promise<BackofficeProjectActionResult> {
  await requireBackofficeUser()
  return reenviarCuenta(createAdminClient(), userId)
}

/** V11-16: vuelve a mandar la invitación a una obra (con un enlace nuevo por 7 días). */
export async function reenviarInvitacionDeObra(invitationId: string): Promise<BackofficeProjectActionResult> {
  await requireBackofficeUser()
  const admin = createAdminClient()
  // Vencida: vuelve a estar pendiente, salvo que ya haya otra para ese correo.
  const { data: reabierta, error } = await admin
    .from("project_invitations")
    .update({ status: "pending" })
    .eq("id", invitationId)
    .eq("status", "expired")
    .select("id")
  if (error) {
    return { ok: false, error: error.code === "23505" ? "Ya hay otra invitación pendiente para ese correo en la obra." : error.message }
  }
  const resultado = await dispatchProjectInvitation(admin, { invitationId }).catch(() => ({
    ok: false as const,
    error: "No pudimos reenviar la invitación. Probá de nuevo.",
  }))
  if (resultado.ok) return { ok: true }
  // No salió: vuelve a quedar como estaba.
  if (reabierta?.length) await admin.from("project_invitations").update({ status: "expired" }).eq("id", invitationId).eq("status", "pending")
  return resultado
}
