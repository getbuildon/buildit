"use server"

import { requireBackofficeUser } from "@/lib/auth/backofficeAccess"
import { COLUMNAS_DE_GUIA, COLUMNAS_DE_TEMA, contactoDe, guiaDe, temaDe, type FilaDeGuia, type FilaDeTema } from "@/lib/ayuda/armado"
import { normalizar } from "@/lib/ayuda/buscar"
import { ICONOS_DE_TEMA } from "@/lib/ayuda/iconos"
import { PANTALLAS_DE_AYUDA } from "@/lib/ayuda/pantallas"
import type { Audiencia, AyudaDelBackoffice, ContactoDeAyuda, EstadoDeGuia, MetricasDeAyuda } from "@/lib/ayuda/tipos"
import { createAdminClient } from "@/utils/supabase/admin"
import { errorDeMail, errorDeWhatsApp } from "@/lib/validaciones"

/**
 * Centro de ayuda en el backoffice. Las lecturas van por el servidor de datos (lib/api/backoffice);
 * estas son el respaldo sin él. Las escrituras quedan acá, como el resto del backoffice.
 */

type Resultado<T = object> = ({ ok: true } & T) | { ok: false; error: string }

const DIAS = 30
const AUDIENCIAS: Audiencia[] = ["equipo", "cliente", "todos"]
const PANTALLAS = new Set<string>(PANTALLAS_DE_AYUDA.map((p) => p.clave))

/** «Cómo certificar tareas» → «como-certificar-tareas». */
function slugDe(texto: string): string {
  return (
    normalizar(texto)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)
      .replace(/-+$/g, "") || "guia"
  )
}

/** Un slug que no esté usado (agrega -2, -3…). */
async function slugLibre(admin: ReturnType<typeof createAdminClient>, tabla: "help_articles" | "help_categories", base: string, excepto?: string) {
  const { data } = await admin.from(tabla).select("id, slug").like("slug", `${base}%`)
  const usados = new Set((data ?? []).filter((f) => f.id !== excepto).map((f) => f.slug as string))
  if (!usados.has(base)) return base
  for (let n = 2; ; n += 1) if (!usados.has(`${base}-${n}`)) return `${base}-${n}`
}

/* ------------------------------------------------------------------ Lecturas (respaldo) */

export async function leerAyudaDelBackofficeAction(): Promise<AyudaDelBackoffice> {
  await requireBackofficeUser()
  const admin = createAdminClient()
  const desde = new Date(Date.now() - DIAS * 86_400_000).toISOString()
  const [temas, guias, contacto, numeros] = await Promise.all([
    admin.from("help_categories").select(COLUMNAS_DE_TEMA).order("sort_order").order("title"),
    admin.from("help_articles").select(COLUMNAS_DE_GUIA).order("sort_order").order("title"),
    admin.from("help_settings").select("whatsapp, email, hours").maybeSingle(),
    admin.rpc("help_article_stats", { p_desde: desde }),
  ])
  if (temas.error || guias.error || contacto.error || numeros.error) throw new Error("No pudimos leer el centro de ayuda.")
  const porGuia = new Map(((numeros.data ?? []) as { article_id: string; views: number; useful: number; not_useful: number }[]).map((n) => [n.article_id, n]))
  return {
    temas: ((temas.data ?? []) as FilaDeTema[]).map(temaDe),
    guias: ((guias.data ?? []) as FilaDeGuia[]).map((g) => {
      const n = porGuia.get(g.id)
      return { ...guiaDe(g), estado: g.status as EstadoDeGuia, vistas: Number(n?.views ?? 0), utiles: Number(n?.useful ?? 0), noUtiles: Number(n?.not_useful ?? 0) }
    }),
    contacto: contactoDe(contacto.data),
  }
}

export async function leerMetricasDeAyudaAction(): Promise<MetricasDeAyuda> {
  await requireBackofficeUser()
  const admin = createAdminClient()
  const desde = new Date(Date.now() - DIAS * 86_400_000).toISOString()
  const [comentarios, huecos, busquedas] = await Promise.all([
    admin
      .from("help_feedback")
      .select("article_id, comment, updated_at, article:help_articles ( title )")
      .eq("useful", false)
      .not("comment", "is", null)
      .order("updated_at", { ascending: false })
      .limit(50),
    admin.rpc("help_search_gaps", { p_desde: desde }),
    admin.from("help_searches").select("id", { count: "exact", head: true }).gte("created_at", desde),
  ])
  if (comentarios.error || huecos.error || busquedas.error) throw new Error("No pudimos leer las métricas.")
  return {
    dias: DIAS,
    comentarios: (comentarios.data ?? []).map((f) => {
      const articulo = (Array.isArray(f.article) ? f.article[0] : f.article) as { title: string } | null
      return { guiaId: f.article_id as string, titulo: articulo?.title ?? "", comentario: f.comment as string, fecha: f.updated_at as string }
    }),
    sinResultados: ((huecos.data ?? []) as { query: string; times: number; last_at: string }[]).map((h) => ({ texto: h.query, veces: Number(h.times), ultima: h.last_at })),
    busquedas: busquedas.count ?? 0,
  }
}

/* ------------------------------------------------------------------ Métricas por página */

const METRICAS_POR_PAGINA = 20

export type ResumenDeMetricas = { dias: number; busquedas: number; sinResultados: number; comentarios: number }
export type BusquedaSinResultado = { texto: string; veces: number; ultima: string }
export type ComentarioDeAyuda = { id: string; guiaId: string; titulo: string; comentario: string; fecha: string }
export type Pagina<T> = { filas: T[]; total: number; pagina: number; paginas: number }

const desdeDeMetricas = () => new Date(Date.now() - DIAS * 86_400_000).toISOString()
const paginaValida = (pagina: number) => (Number.isFinite(pagina) && pagina >= 1 ? Math.floor(pagina) : 1)
const armarPagina = <T,>(filas: T[], total: number, pagina: number): Pagina<T> => ({ filas, total, pagina, paginas: Math.max(1, Math.ceil(total / METRICAS_POR_PAGINA)) })

export async function leerResumenDeMetricas(): Promise<ResumenDeMetricas> {
  await requireBackofficeUser()
  const { data, error } = await createAdminClient().rpc("help_metrics_summary", { p_desde: desdeDeMetricas() }).maybeSingle()
  if (error) throw new Error("No pudimos leer las métricas.")
  const fila = (data ?? {}) as { searches?: number; empty_searches?: number; comments?: number }
  return { dias: DIAS, busquedas: Number(fila.searches ?? 0), sinResultados: Number(fila.empty_searches ?? 0), comentarios: Number(fila.comments ?? 0) }
}

export async function leerBusquedasSinResultado(pagina: number): Promise<Pagina<BusquedaSinResultado>> {
  await requireBackofficeUser()
  const p = paginaValida(pagina)
  const { data, error } = await createAdminClient().rpc("help_search_gaps_page", {
    p_desde: desdeDeMetricas(),
    p_limit: METRICAS_POR_PAGINA,
    p_offset: (p - 1) * METRICAS_POR_PAGINA,
  })
  if (error) throw new Error("No pudimos leer las búsquedas.")
  const filas = (data ?? []) as { query: string; times: number; last_at: string; total: number }[]
  return armarPagina(
    filas.map((h) => ({ texto: h.query, veces: Number(h.times), ultima: h.last_at })),
    Number(filas[0]?.total ?? 0),
    p,
  )
}

export async function leerComentariosDeAyuda(pagina: number): Promise<Pagina<ComentarioDeAyuda>> {
  await requireBackofficeUser()
  const p = paginaValida(pagina)
  const desde = (p - 1) * METRICAS_POR_PAGINA
  const { data, error, count } = await createAdminClient()
    .from("help_feedback")
    .select("id, article_id, comment, updated_at, article:help_articles ( title )", { count: "exact" })
    .eq("useful", false)
    .not("comment", "is", null)
    .order("updated_at", { ascending: false })
    .range(desde, desde + METRICAS_POR_PAGINA - 1)
  if (error) throw new Error("No pudimos leer los comentarios.")
  return armarPagina(
    (data ?? []).map((f) => {
      const articulo = (Array.isArray(f.article) ? f.article[0] : f.article) as { title: string } | null
      return { id: f.id as string, guiaId: f.article_id as string, titulo: articulo?.title ?? "", comentario: f.comment as string, fecha: f.updated_at as string }
    }),
    count ?? 0,
    p,
  )
}

/** Saca de la lista las búsquedas sin resultado con esos textos (ya atendidas). */
export async function borrarBusquedasSinResultado(textos: string[]): Promise<Resultado<{ borradas: number }>> {
  await requireBackofficeUser()
  const lista = [...new Set(textos.map((t) => t.trim().toLowerCase()).filter(Boolean))]
  if (lista.length === 0) return { ok: false, error: "Elegí al menos una búsqueda." }
  const { data, error } = await createAdminClient().rpc("help_delete_search_gaps", { p_queries: lista })
  if (error) return { ok: false, error: "No pudimos borrar las búsquedas. Probá de nuevo." }
  return { ok: true, borradas: Number(data ?? 0) }
}

/** Quita el comentario de esos votos. El voto «no me sirvió» sigue contando en la guía. */
export async function borrarComentariosDeAyuda(ids: string[]): Promise<Resultado<{ borrados: number }>> {
  await requireBackofficeUser()
  const lista = [...new Set(ids)].filter(Boolean)
  if (lista.length === 0) return { ok: false, error: "Elegí al menos un comentario." }
  const { data, error } = await createAdminClient().from("help_feedback").update({ comment: null }).in("id", lista).select("id")
  if (error) return { ok: false, error: "No pudimos borrar los comentarios. Probá de nuevo." }
  return { ok: true, borrados: data?.length ?? 0 }
}

/* ------------------------------------------------------------------ Guías */

/** Una guía nueva, en borrador, en el tema pedido (o el primero). Devuelve su id para abrir el editor. */
export async function crearGuia(temaId?: string): Promise<Resultado<{ id: string }>> {
  const user = await requireBackofficeUser()
  const admin = createAdminClient()
  let tema = temaId
  if (!tema) {
    const { data } = await admin.from("help_categories").select("id").order("sort_order").limit(1).maybeSingle()
    tema = data?.id
  }
  if (!tema) return { ok: false, error: "Primero creá un tema en la pestaña «Temas»." }
  const slug = await slugLibre(admin, "help_articles", "guia-nueva")
  const { data, error } = await admin
    .from("help_articles")
    .insert({ category_id: tema, slug, title: "Guía nueva", status: "draft", updated_by: user.id, sort_order: 999 })
    .select("id")
    .single()
  if (error || !data) return { ok: false, error: "No pudimos crear la guía. Probá de nuevo." }
  return { ok: true, id: data.id as string }
}

export type DatosDeGuia = {
  titulo: string
  resumen: string
  cuerpo: string
  temaId: string
  audiencia: Audiencia
  pantallas: string[]
  orden: number
  estado: EstadoDeGuia
  /** Lugar en «Destacadas» (1 a 4) o null. */
  destacada: number | null
}

export async function guardarGuia(id: string, d: DatosDeGuia): Promise<Resultado<{ slug: string }>> {
  const user = await requireBackofficeUser()
  const titulo = d.titulo.trim()
  if (!titulo) return { ok: false, error: "Escribí el título." }
  if (titulo.length > 120) return { ok: false, error: "El título es muy largo (hasta 120 caracteres)." }
  if (d.resumen.trim().length > 240) return { ok: false, error: "El resumen es muy largo (hasta 240 caracteres)." }
  if (!AUDIENCIAS.includes(d.audiencia)) return { ok: false, error: "Elegí para quién es." }
  if (d.estado === "published" && !d.cuerpo.trim()) return { ok: false, error: "Para publicarla, escribí el texto de la guía." }
  const admin = createAdminClient()
  const { data: actual } = await admin.from("help_articles").select("status, published_at").eq("id", id).maybeSingle()
  if (!actual) return { ok: false, error: "No encontramos la guía." }
  const destacada = d.destacada != null && d.destacada >= 1 && d.destacada <= 4 ? Math.round(d.destacada) : null
  // «/ayuda/tema/…» y «/ayuda/contacto» son páginas propias: una guía no puede llamarse así.
  const base = slugDe(titulo)
  const slug = await slugLibre(admin, "help_articles", base === "tema" || base === "contacto" ? `${base}-guia` : base, id)
  // Cada lugar de «Destacadas» es de una sola guía: si estaba ocupado, la otra deja de estar.
  if (destacada !== null) {
    const libre = await admin.from("help_articles").update({ featured_order: null }).eq("featured_order", destacada).neq("id", id)
    if (libre.error) return { ok: false, error: "No pudimos guardar la guía. Probá de nuevo." }
  }
  const { error } = await admin
    .from("help_articles")
    .update({
      title: titulo,
      slug,
      summary: d.resumen.trim() || null,
      body: d.cuerpo,
      category_id: d.temaId,
      audience: d.audiencia,
      screens: [...new Set(d.pantallas.filter((p) => PANTALLAS.has(p)))],
      sort_order: Number.isFinite(d.orden) ? Math.round(d.orden) : 0,
      featured_order: destacada,
      status: d.estado,
      published_at: d.estado === "published" ? (actual.published_at ?? new Date().toISOString()) : actual.published_at,
      updated_by: user.id,
    })
    .eq("id", id)
  if (error) return { ok: false, error: "No pudimos guardar la guía. Probá de nuevo." }
  return { ok: true, slug }
}

export async function borrarGuia(id: string): Promise<Resultado> {
  await requireBackofficeUser()
  const { error } = await createAdminClient().from("help_articles").delete().eq("id", id)
  return error ? { ok: false, error: "No pudimos borrar la guía. Probá de nuevo." } : { ok: true }
}

/** Borra varias guías de una vez (con sus vistas y votos). */
export async function borrarGuias(ids: string[]): Promise<Resultado<{ borradas: number }>> {
  await requireBackofficeUser()
  const lista = [...new Set(ids)].filter(Boolean)
  if (lista.length === 0) return { ok: false, error: "Elegí al menos una guía." }
  const { data, error } = await createAdminClient().from("help_articles").delete().in("id", lista).select("id")
  if (error) return { ok: false, error: "No pudimos borrar las guías. Probá de nuevo." }
  return { ok: true, borradas: data?.length ?? 0 }
}

/**
 * Publica o pasa a borrador varias guías. Al publicar, las que no tienen texto quedan como estaban
 * (no se publica una guía vacía) y se cuentan en `sinTexto`.
 */
export async function cambiarEstadoDeGuias(ids: string[], estado: EstadoDeGuia): Promise<Resultado<{ cambiadas: number; sinTexto: number }>> {
  const user = await requireBackofficeUser()
  const lista = [...new Set(ids)].filter(Boolean)
  if (lista.length === 0) return { ok: false, error: "Elegí al menos una guía." }
  if (estado !== "published" && estado !== "draft") return { ok: false, error: "Estado no válido." }
  const admin = createAdminClient()
  const { data: filas, error: errorDeLectura } = await admin.from("help_articles").select("id, body, published_at").in("id", lista)
  if (errorDeLectura || !filas) return { ok: false, error: "No pudimos cambiar las guías. Probá de nuevo." }
  const ahora = new Date().toISOString()
  let cambiadas = 0
  let sinTexto = 0
  for (const fila of filas) {
    if (estado === "published" && !String(fila.body ?? "").trim()) {
      sinTexto += 1
      continue
    }
    const { error } = await admin
      .from("help_articles")
      .update({ status: estado, published_at: estado === "published" ? (fila.published_at ?? ahora) : fila.published_at, updated_by: user.id })
      .eq("id", fila.id)
    if (error) return { ok: false, error: "No pudimos cambiar todas las guías. Probá de nuevo." }
    cambiadas += 1
  }
  return { ok: true, cambiadas, sinTexto }
}

/** Imagen para una guía: va al almacenamiento público y devuelve la dirección para el texto. */
export async function subirImagenDeAyuda(formulario: FormData): Promise<Resultado<{ url: string }>> {
  await requireBackofficeUser()
  const archivo = formulario.get("archivo")
  if (!(archivo instanceof File)) return { ok: false, error: "Elegí una imagen." }
  if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(archivo.type)) return { ok: false, error: "La imagen tiene que ser JPG, PNG, WebP o GIF." }
  if (archivo.size > 2 * 1024 * 1024) return { ok: false, error: "La imagen pesa más de 2 MB." }
  const extension = archivo.type.split("/")[1]?.replace("jpeg", "jpg") ?? "png"
  const ruta = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${extension}`
  const admin = createAdminClient()
  const { error } = await admin.storage.from("help-images").upload(ruta, archivo, { contentType: archivo.type, cacheControl: "31536000" })
  if (error) return { ok: false, error: "No pudimos subir la imagen. Probá de nuevo." }
  return { ok: true, url: admin.storage.from("help-images").getPublicUrl(ruta).data.publicUrl }
}

/* ------------------------------------------------------------------ Temas */

export type DatosDeTema = { titulo: string; descripcion: string; audiencia: Audiencia; orden: number; icono: string | null }

export async function guardarTema(id: string | null, d: DatosDeTema): Promise<Resultado> {
  await requireBackofficeUser()
  const titulo = d.titulo.trim()
  if (!titulo) return { ok: false, error: "Escribí el nombre del tema." }
  if (!AUDIENCIAS.includes(d.audiencia)) return { ok: false, error: "Elegí para quién es." }
  const admin = createAdminClient()
  const icono = d.icono && ICONOS_DE_TEMA.some((i) => i.nombre === d.icono) ? d.icono : null
  const fila = { title: titulo, description: d.descripcion.trim() || null, audience: d.audiencia, sort_order: Math.round(d.orden) || 0, icon: icono }
  const { error } = id
    ? await admin.from("help_categories").update(fila).eq("id", id)
    : await admin.from("help_categories").insert({ ...fila, slug: await slugLibre(admin, "help_categories", slugDe(titulo)) })
  return error ? { ok: false, error: "No pudimos guardar el tema. Probá de nuevo." } : { ok: true }
}

export async function borrarTema(id: string): Promise<Resultado> {
  await requireBackofficeUser()
  const admin = createAdminClient()
  const { count } = await admin.from("help_articles").select("id", { count: "exact", head: true }).eq("category_id", id)
  if ((count ?? 0) > 0) return { ok: false, error: "El tema tiene guías: movelas a otro tema o borralas primero." }
  const { error } = await admin.from("help_categories").delete().eq("id", id)
  return error ? { ok: false, error: "No pudimos borrar el tema. Probá de nuevo." } : { ok: true }
}

/* ------------------------------------------------------------------ Contacto */

export async function guardarContactoDeAyuda(d: ContactoDeAyuda): Promise<Resultado> {
  await requireBackofficeUser()
  const problema = errorDeWhatsApp(d.whatsapp) ?? errorDeMail(d.email ?? "", { obligatorio: false })
  if (problema) return { ok: false, error: problema }
  const whatsapp = d.whatsapp?.replace(/\D/g, "") || null
  const email = d.email?.replace(/\s+/g, "").toLowerCase() || null
  const { error } = await createAdminClient()
    .from("help_settings")
    .upsert({ id: true, whatsapp, email, hours: d.horario?.trim() || null })
  return error ? { ok: false, error: "No pudimos guardar el contacto. Probá de nuevo." } : { ok: true }
}

/* ------------------------------------------------------------------ Consultas */

export type ConsultaDeAyuda = {
  id: string
  fecha: string
  nombre: string | null
  email: string
  motivo: "problema" | "duda" | "sugerencia"
  mensaje: string
  pantalla: string | null
  direccion: string | null
  obra: string | null
  enviadaPorMail: boolean
}

/** Las últimas consultas del formulario de contacto, las más nuevas primero. */
export async function leerConsultasDeAyuda(pagina: number): Promise<Pagina<ConsultaDeAyuda>> {
  await requireBackofficeUser()
  const p = paginaValida(pagina)
  const desde = (p - 1) * METRICAS_POR_PAGINA
  const { data, error, count } = await createAdminClient()
    .from("help_contact_requests")
    .select("id, created_at, name, email, reason, message, screen, url, emailed, project:projects ( name )", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(desde, desde + METRICAS_POR_PAGINA - 1)
  if (error) throw new Error("No pudimos leer las consultas.")
  const filas = (data ?? []).map((f) => {
    const obra = (Array.isArray(f.project) ? f.project[0] : f.project) as { name: string } | null
    return {
      id: f.id as string,
      fecha: f.created_at as string,
      nombre: f.name as string | null,
      email: f.email as string,
      motivo: f.reason as ConsultaDeAyuda["motivo"],
      mensaje: f.message as string,
      pantalla: f.screen as string | null,
      direccion: f.url as string | null,
      obra: obra?.name ?? null,
      enviadaPorMail: Boolean(f.emailed),
    }
  })
  return armarPagina(filas, count ?? 0, p)
}

/** Borra consultas ya atendidas. */
export async function borrarConsultasDeAyuda(ids: string[]): Promise<Resultado<{ borradas: number }>> {
  await requireBackofficeUser()
  const lista = [...new Set(ids)].filter(Boolean)
  if (lista.length === 0) return { ok: false, error: "Elegí al menos una consulta." }
  const { data, error } = await createAdminClient().from("help_contact_requests").delete().in("id", lista).select("id")
  if (error) return { ok: false, error: "No pudimos borrar las consultas. Probá de nuevo." }
  return { ok: true, borradas: data?.length ?? 0 }
}
