import { leerNumero, ordenarCuit } from "../library/lib/formatos"
import { isValidEmail } from "./landing/emailInput"

/*
 * Reglas de los formularios de la app y el backoffice. Las usan la pantalla y el servidor
 * (server actions; el servidor de datos tiene una copia en dominio/espejo/validaciones.ts).
 * Importaciones relativas: así corren las pruebas con node sin configuración.
 */

export { escribirImporte, leerNumero, ordenarCuit, ordenarMail, ordenarTelefono } from "../library/lib/formatos"

/** Para volver a mostrar un número en un campo, sin que «12.345» se lea como doce mil. */
export const escribirNumero = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","))

export function errorDeNumero(texto: string, opciones: { obligatorio?: boolean; mayorACero?: boolean; maximo?: number } = {}): string | undefined {
  if (!texto.trim()) return opciones.obligatorio ? "Completá este dato." : undefined
  const n = leerNumero(texto)
  if (n === null) return "Escribí solo números, por ejemplo 2500 o 2500,50."
  if (opciones.mayorACero && n <= 0) return "Tiene que ser mayor a cero."
  if (opciones.maximo != null && n > opciones.maximo) return `El máximo es ${new Intl.NumberFormat("es-AR").format(opciones.maximo)}.`
  return undefined
}

export function errorDePorcentaje(texto: string, opciones: { obligatorio?: boolean } = {}): string | undefined {
  if (!texto.trim()) return opciones.obligatorio ? "Completá este dato." : undefined
  const n = leerNumero(texto)
  if (n === null) return "Escribí solo números, por ejemplo 12 o 12,5."
  if (n < 0 || n > 100) return "Tiene que estar entre 0 y 100."
  return undefined
}

/** `obligatorio` (sí por defecto): sin correo es un error. */
export function errorDeMail(texto: string, opciones: { obligatorio?: boolean } = {}): string | undefined {
  const t = texto.trim()
  if (!t) return opciones.obligatorio === false ? undefined : "El correo electrónico es requerido."
  if (t.length > 254 || !isValidEmail(t) || /[^a-zA-Z0-9@._+-]/.test(t) || /\.\.|^\.|\.@|@\.|,|;/.test(t) || !/@[^@]+\.[a-z]{2,}$/i.test(t)) {
    return "Ingresá un correo electrónico válido."
  }
  return undefined
}

export function errorDeTelefono(texto: string | null | undefined): string | undefined {
  const t = (texto ?? "").trim()
  if (!t) return undefined
  const digitos = t.replace(/\D/g, "").length
  if (!/^\+?[\d\s().-]+$/.test(t) || digitos < 8 || digitos > 15) return "Escribí un teléfono válido, por ejemplo +54 11 1234 5678."
  return undefined
}

/**
 * WhatsApp de contacto: con código de país y de área (de 10 a 15 números), para armar el enlace
 * wa.me. Se guardan solo los números. `obligatorio` (no por defecto): vacío es un error.
 */
export function errorDeWhatsApp(texto: string | null | undefined, opciones: { obligatorio?: boolean } = {}): string | undefined {
  const t = (texto ?? "").trim()
  if (!t) return opciones.obligatorio ? "Completá el WhatsApp." : undefined
  const digitos = t.replace(/\D/g, "").length
  if (!/^\+?[\d\s().-]+$/.test(t) || digitos < 10 || digitos > 15) {
    return "Escribí el número con código de país y de área, por ejemplo +54 9 11 1234 5678."
  }
  return undefined
}

export const esArgentina = (pais: string | null | undefined) => /^(ar|arg|argentina|republica argentina)$/.test((pais ?? "").trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase())

export function cuitValido(texto: string): boolean {
  const d = texto.replace(/[\s-]/g, "")
  if (!/^\d{11}$/.test(d)) return false
  const suma = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce((t, peso, i) => t + peso * Number(d[i]), 0)
  const resto = 11 - (suma % 11)
  const verificador = resto === 11 ? 0 : resto === 10 ? 9 : resto
  return verificador === Number(d[10])
}

/** El CUIT se valida solo si el país es Argentina; en otros, cada uno tiene su formato. */
export function errorDeIdentificacion(texto: string | null | undefined, pais: string | null | undefined): string | undefined {
  const t = (texto ?? "").trim()
  if (!t) return undefined
  if (esArgentina(pais) && !cuitValido(t)) return "El CUIT no es válido. Revisá los 11 números."
  if (t.length > 40) return "Es demasiado largo."
  return undefined
}

/** 30712345678 → 30-71234567-8, si es un CUIT argentino. */
export function ordenarIdentificacion(texto: string | null | undefined, pais: string | null | undefined): string | null {
  const t = (texto ?? "").trim()
  if (!t) return null
  if (!esArgentina(pais) || !cuitValido(t)) return t
  return ordenarCuit(t)
}

/** Fechas de facturación: ni de otro siglo ni dentro de muchos años. `sinFuturo`: un pago ya ocurrió. */
export function errorDeFecha(fecha: Date | undefined | null, opciones: { sinFuturo?: boolean } = {}): string | undefined {
  if (!fecha || Number.isNaN(fecha.getTime())) return "Elegí una fecha válida."
  if (fecha.getFullYear() < 2020) return "La fecha es demasiado vieja."
  const ahora = new Date()
  // Un día de margen por la diferencia horaria.
  if (opciones.sinFuturo && fecha.getTime() > ahora.getTime() + 86_400_000) return "La fecha no puede ser futura."
  if (fecha.getTime() > ahora.getTime() + 5 * 366 * 86_400_000) return "La fecha es demasiado lejana."
  return undefined
}
