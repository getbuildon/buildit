import type { ContactoDeAyuda } from "@/lib/ayuda/tipos"

/** El mensaje sale con la pantalla, la dirección y el correo: así no hay que preguntar desde dónde escribe. */
function contexto(pantalla: string | null, email: string | null, direccion?: string | null): string {
  const lineas = ["Hola, necesito ayuda con BuildOn.", ""]
  if (pantalla) lineas.push(`Pantalla: ${pantalla}`)
  const donde = direccion ?? (typeof window !== "undefined" ? window.location.href : null)
  if (donde) lineas.push(`Dirección: ${donde}`)
  if (email) lineas.push(`Mi correo: ${email}`)
  lineas.push("", "Mi consulta: ")
  return lineas.join("\n")
}

/** direccion: la pantalla de la que viene la persona (en la página de contacto, no es la actual). */
export function enlaceDeWhatsApp(contacto: ContactoDeAyuda, pantalla: string | null, email: string | null, direccion?: string | null): string | null {
  if (!contacto.whatsapp) return null
  return `https://wa.me/${contacto.whatsapp}?text=${encodeURIComponent(contexto(pantalla, email, direccion))}`
}

export function enlaceDeMail(contacto: ContactoDeAyuda, pantalla: string | null, email: string | null, direccion?: string | null): string | null {
  if (!contacto.email) return null
  const asunto = pantalla ? `Ayuda — ${pantalla}` : "Ayuda con BuildOn"
  return `mailto:${contacto.email}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(contexto(pantalla, email, direccion))}`
}

/** La página de contacto, recordando de qué pantalla viene la persona (para el mensaje). */
export function hrefDeContacto(desde?: string | null): string {
  const origen = origenValido(desde)
  return origen && !origen.startsWith("/ayuda") ? `/ayuda/contacto?desde=${encodeURIComponent(origen)}` : "/ayuda/contacto"
}

/** Solo direcciones de la propia app («/project/…»), nunca de otro sitio. */
export function origenValido(desde: string | null | undefined): string | null {
  if (!desde || !desde.startsWith("/") || /^\/[/\\]/.test(desde) || desde.length > 300) return null
  return desde
}
