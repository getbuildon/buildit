/** Centro de ayuda: lo que se lee en la app y en el backoffice. Plan: docs/plan-etapa-2/centro-de-ayuda.md. */

export type Audiencia = "equipo" | "cliente" | "todos"

export type TemaDeAyuda = {
  id: string
  slug: string
  titulo: string
  descripcion: string | null
  icono: string | null
  audiencia: Audiencia
  orden: number
}

export type GuiaDeAyuda = {
  id: string
  temaId: string
  slug: string
  titulo: string
  resumen: string | null
  cuerpo: string
  audiencia: Audiencia
  pantallas: string[]
  orden: number
  /** Lugar en «Destacadas» de la portada (1 a 4); null si no está. */
  destacada: number | null
  actualizadaEn: string
}

export type ContactoDeAyuda = { whatsapp: string | null; email: string | null; horario: string | null }

/** Lo que baja la app: todo lo publicado, el contacto y los votos de la persona (id de guía → le sirvió). */
export type CentroDeAyuda = {
  temas: TemaDeAyuda[]
  guias: GuiaDeAyuda[]
  contacto: ContactoDeAyuda
  votos: Record<string, boolean>
}

export type EstadoDeGuia = "draft" | "published"

export type GuiaDelBackoffice = GuiaDeAyuda & {
  estado: EstadoDeGuia
  vistas: number
  utiles: number
  noUtiles: number
}

export type AyudaDelBackoffice = { temas: TemaDeAyuda[]; guias: GuiaDelBackoffice[]; contacto: ContactoDeAyuda }

export type MetricasDeAyuda = {
  dias: number
  /** Votos «no me sirvió» con comentario, los más nuevos primero. */
  comentarios: { guiaId: string; titulo: string; comentario: string; fecha: string }[]
  /** Lo que se buscó y no encontró nada. */
  sinResultados: { texto: string; veces: number; ultima: string }[]
  busquedas: number
}

/** Una guía la ve quien entró con su misma audiencia; «todos» la ven todos. */
export function esParaLaAudiencia(audiencia: Audiencia, de: "equipo" | "cliente"): boolean {
  return audiencia === "todos" || audiencia === de
}

export const ETIQUETAS_DE_AUDIENCIA: Record<Audiencia, string> = {
  equipo: "Equipo",
  cliente: "Clientes",
  todos: "Todos",
}
