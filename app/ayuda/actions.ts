"use server"

import { COLUMNAS_DE_GUIA, COLUMNAS_DE_TEMA, contactoDe, guiaDe, temaDe, type FilaDeGuia, type FilaDeTema } from "@/lib/ayuda/armado"
import type { CentroDeAyuda } from "@/lib/ayuda/tipos"
import { requireAuthenticatedUser } from "@/lib/authHelpers"
import { getLandingLeadNotificationRecipients } from "@/lib/email/parseCommaSeparatedEmails"
import { renderLandingLeadEmail } from "@/lib/email/renderLandingLeadEmail"
import { sendTransactionalEmail } from "@/lib/email/sendTransactionalEmail"
import { etiquetaDePantalla, pantallaDe } from "@/lib/ayuda/pantallas"
import { getSiteOrigin } from "@/lib/invitations/siteOrigin"
import { parseProjectPath } from "@/lib/project/routes"
import { createAdminClient } from "@/utils/supabase/admin"
import { createClient } from "@/utils/supabase/server"

/** Sin servidor de datos (producción): lo publicado, el contacto y los votos de la persona. */
export async function leerCentroDeAyudaAction(): Promise<CentroDeAyuda> {
  const user = await requireAuthenticatedUser()
  const db = await createClient()
  const [temas, guias, contacto, votos] = await Promise.all([
    db.from("help_categories").select(COLUMNAS_DE_TEMA).order("sort_order").order("title"),
    db.from("help_articles").select(COLUMNAS_DE_GUIA).eq("status", "published").order("sort_order").order("title"),
    db.from("help_settings").select("whatsapp, email, hours").maybeSingle(),
    db.from("help_feedback").select("article_id, useful").eq("user_id", user.id),
  ])
  if (temas.error || guias.error || contacto.error || votos.error) throw new Error("No pudimos leer el centro de ayuda. Probá de nuevo.")
  return {
    temas: ((temas.data ?? []) as FilaDeTema[]).map(temaDe),
    guias: ((guias.data ?? []) as FilaDeGuia[]).map(guiaDe),
    contacto: contactoDe(contacto.data),
    votos: Object.fromEntries((votos.data ?? []).map((v) => [v.article_id as string, v.useful as boolean])),
  }
}

export async function registrarVistaAction(guiaId: string, pantalla: string | null): Promise<void> {
  const user = await requireAuthenticatedUser()
  const db = await createClient()
  await db.from("help_views").insert({ article_id: guiaId, user_id: user.id, screen: pantalla })
}

export async function votarGuiaAction(guiaId: string, util: boolean, comentario: string | null): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireAuthenticatedUser()
  const db = await createClient()
  const { error } = await db
    .from("help_feedback")
    .upsert({ article_id: guiaId, user_id: user.id, useful: util, comment: util ? null : comentario?.trim().slice(0, 1000) || null }, { onConflict: "article_id,user_id" })
  return error ? { ok: false, error: "No pudimos guardar tu respuesta. Probá de nuevo." } : { ok: true }
}

export async function registrarBusquedaAction(texto: string, resultados: number, audiencia: string | null, pantalla: string | null): Promise<void> {
  const user = await requireAuthenticatedUser()
  const limpio = texto.trim().slice(0, 200)
  if (!limpio) return
  const db = await createClient()
  await db.from("help_searches").insert({ user_id: user.id, query: limpio, results: Math.max(0, Math.floor(resultados)), audience: audiencia, screen: pantalla })
}

/* ------------------------------------------------------------------ Formulario de contacto */

export type MotivoDeConsulta = "problema" | "duda" | "sugerencia"

const MOTIVOS: Record<MotivoDeConsulta, string> = {
  problema: "Tengo un problema",
  duda: "Tengo una duda",
  sugerencia: "Tengo una sugerencia",
}

export type DatosDeConsulta = {
  motivo: MotivoDeConsulta
  mensaje: string
  /** La pantalla de la app desde la que vino la persona («/project/…/trabajo-diario»). */
  desde: string | null
}

/**
 * Una consulta del formulario de contacto: se guarda siempre y se manda por mail a soporte
 * (el mail del centro de ayuda o, si no hay, los de los contactos de la landing). «Responder»
 * en ese mail le contesta directo a la persona.
 */
export async function enviarConsultaAction(d: DatosDeConsulta): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  const user = await requireAuthenticatedUser()
  const mensaje = d.mensaje.trim()
  if (!(d.motivo in MOTIVOS)) return { ok: false, error: "Elegí el motivo de la consulta." }
  if (mensaje.length < 10) return { ok: false, error: "Contanos un poco más (al menos 10 caracteres)." }
  if (mensaje.length > 4000) return { ok: false, error: "El mensaje es muy largo (hasta 4000 caracteres)." }
  if (!user.email) return { ok: false, error: "Tu cuenta no tiene un mail para responderte." }

  const admin = createAdminClient()
  const haceUnaHora = new Date(Date.now() - 60 * 60_000).toISOString()
  const recientes = await admin.from("help_contact_requests").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", haceUnaHora)
  if ((recientes.count ?? 0) >= 5) return { ok: false, error: "Ya nos mandaste varias consultas en la última hora. Te respondemos pronto." }

  const desde = d.desde && d.desde.startsWith("/") && !/^\/[/\\]/.test(d.desde) ? d.desde.slice(0, 300) : null
  const pantalla = desde ? etiquetaDePantalla(pantallaDe(desde)) : null
  const db = await createClient()
  const obraId = desde ? (parseProjectPath(desde.split("?")[0] ?? desde)?.projectId ?? null) : null
  const [perfil, obra] = await Promise.all([
    db.from("profiles").select("first_name, last_name").eq("id", user.id).maybeSingle(),
    // Con el cliente de la persona: solo se nombra la obra si la puede ver.
    obraId ? db.from("projects").select("id, name").eq("id", obraId).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const nombre = [perfil.data?.first_name, perfil.data?.last_name].filter(Boolean).join(" ").trim() || null
  const direccion = desde ? `${getSiteOrigin()}${desde}` : null

  const guardada = await admin
    .from("help_contact_requests")
    .insert({ user_id: user.id, email: user.email, name: nombre, reason: d.motivo, message: mensaje, screen: pantalla, url: direccion, project_id: obra.data?.id ?? null })
    .select("id")
    .single()
  if (guardada.error || !guardada.data) return { ok: false, error: "No pudimos enviar tu consulta. Probá de nuevo." }

  const { data: ajustes } = await admin.from("help_settings").select("email").maybeSingle()
  const destinatarios = ajustes?.email ? [ajustes.email] : getLandingLeadNotificationRecipients()
  const html = renderLandingLeadEmail({
    emailTitle: "Consulta del centro de ayuda",
    heading: MOTIVOS[d.motivo],
    intro: `${nombre ?? user.email} escribió desde el centro de ayuda. Respondé este mail para contestarle.`,
    rows: [
      { label: "Nombre", value: nombre ?? "—" },
      { label: "Correo", value: user.email },
      { label: "Obra", value: obra.data?.name ?? "—" },
      { label: "Pantalla", value: pantalla ?? "—" },
      { label: "Dirección", value: direccion ?? "—" },
      { label: "Mensaje", value: mensaje },
    ],
  })
  const envio = await sendTransactionalEmail({
    to: destinatarios,
    subject: `Ayuda: ${MOTIVOS[d.motivo].toLowerCase()} — ${nombre ?? user.email}`,
    html,
    replyTo: user.email,
  })
  if (envio.ok) {
    await admin.from("help_contact_requests").update({ emailed: true }).eq("id", guardada.data.id)
  } else {
    // Queda guardada: no se pierde aunque el mail falle.
    console.error("[ayuda/consulta] No se pudo mandar el mail:", envio.error)
  }
  return { ok: true, email: user.email }
}
