import type { Audiencia, ContactoDeAyuda, GuiaDeAyuda, TemaDeAyuda } from "@/lib/ayuda/tipos"

/** Filas de la base → lo que usa la app. Espejo de src/rutas/ayuda.ts del servidor de datos. */

export const COLUMNAS_DE_TEMA = "id, slug, title, description, icon, audience, sort_order"
export const COLUMNAS_DE_GUIA = "id, category_id, slug, title, summary, body, audience, screens, status, sort_order, featured_order, updated_at"

export type FilaDeTema = { id: string; slug: string; title: string; description: string | null; icon: string | null; audience: string; sort_order: number }
export type FilaDeGuia = {
  id: string
  category_id: string
  slug: string
  title: string
  summary: string | null
  body: string
  audience: string
  screens: string[] | null
  status: string
  sort_order: number
  featured_order: number | null
  updated_at: string
}

export const temaDe = (t: FilaDeTema): TemaDeAyuda => ({
  id: t.id,
  slug: t.slug,
  titulo: t.title,
  descripcion: t.description,
  icono: t.icon,
  audiencia: t.audience as Audiencia,
  orden: t.sort_order,
})

export const guiaDe = (g: FilaDeGuia): GuiaDeAyuda => ({
  id: g.id,
  temaId: g.category_id,
  slug: g.slug,
  titulo: g.title,
  resumen: g.summary,
  cuerpo: g.body,
  audiencia: g.audience as Audiencia,
  pantallas: g.screens ?? [],
  orden: g.sort_order,
  destacada: g.featured_order ?? null,
  actualizadaEn: g.updated_at,
})

export const contactoDe = (c: { whatsapp: string | null; email: string | null; hours: string | null } | null): ContactoDeAyuda => ({
  whatsapp: c?.whatsapp ?? null,
  email: c?.email ?? null,
  horario: c?.hours ?? null,
})
