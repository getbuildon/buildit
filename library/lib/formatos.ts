/*
 * Formatos de los campos: qué se deja escribir y cómo queda el texto al salir del campo.
 * Sin React ni nada de la app: los usan FormattedInput, las reglas de la app
 * (lib/validaciones.ts) y, copiadas, el servidor de datos.
 */

export type FormatoDeCampo = "email" | "phone" | "cuit" | "number" | "percent"

/**
 * Un número como se escribe acá: «2.500» son dos mil quinientos y «2,5» dos y medio. También
 * acepta «2.5». null: no es un número.
 */
export function leerNumero(texto: string | null | undefined): number | null {
  const t = (texto ?? "").trim().replace(/\s+/g, "")
  if (!t) return null
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, "").replace(",", "."))
  if (/^\d+([.,]\d+)?$/.test(t)) return Number(t.replace(",", "."))
  return null
}

/** 2500.5 → «2.500,5». Con separador de miles y hasta `decimales` decimales. */
export function escribirImporte(n: number | null | undefined, decimales = 2): string {
  if (n == null || !Number.isFinite(n)) return ""
  return new Intl.NumberFormat("es-AR", { maximumFractionDigits: decimales, useGrouping: true }).format(n)
}

/** Correo: sin espacios y en minúsculas. */
export const ordenarMail = (texto: string) => texto.replace(/\s+/g, "").toLowerCase()

/** Teléfono: espacios simples y el + solo al principio. «+54  11 1234-5678 » → «+54 11 1234-5678». */
export function ordenarTelefono(texto: string): string {
  const t = texto.trim().replace(/\s+/g, " ")
  const conMas = t.startsWith("+")
  const resto = t.replace(/\+/g, "").trim()
  return conMas && resto ? `+${resto}` : resto
}

/** 11 números de CUIT con guiones: 30712345678 → 30-71234567-8. Si no son 11 números, queda igual. */
export function ordenarCuit(texto: string): string {
  const d = texto.replace(/[\s-]/g, "")
  if (!/^\d{11}$/.test(d)) return texto.trim()
  return `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`
}

/** Lo que se deja escribir en un correo: letras sin acento, números y . _ + - @ (los correos de uso común). */
export const CARACTERES_DE_MAIL = /[^a-zA-Z0-9@._+-]/g

/** Saca lo que nunca puede ir en ese campo, mientras se escribe. */
export function filtrarAlEscribir(formato: FormatoDeCampo, texto: string): string {
  switch (formato) {
    case "email":
      return texto.replace(CARACTERES_DE_MAIL, "")
    case "phone":
      return texto.replace(/[^\d+\-()\s.]/g, "")
    case "cuit":
      return texto.replace(/[^\d\-\s]/g, "").slice(0, 13)
    case "number":
    case "percent":
      return texto.replace(/[^\d.,]/g, "")
  }
}

/** Cómo queda el texto al salir del campo. Si no se puede leer, queda como está (el error lo marca la regla). */
export function ordenarAlSalir(formato: FormatoDeCampo, texto: string, decimales = 2): string {
  if (!texto.trim()) return ""
  switch (formato) {
    case "email":
      return ordenarMail(texto)
    case "phone":
      return ordenarTelefono(texto)
    case "cuit":
      return ordenarCuit(texto)
    case "number":
    case "percent": {
      const n = leerNumero(texto)
      return n == null ? texto.trim() : escribirImporte(n, decimales)
    }
  }
}
