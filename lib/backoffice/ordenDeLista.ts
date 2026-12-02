/** Orden de una lista del backoffice, guardado en la dirección: «deuda.desc». */
export type OrdenDeLista = { key: string; direction: "asc" | "desc" }

export function leerOrden(valor: string | null | undefined, permitidas: readonly string[]): OrdenDeLista | undefined {
  const [key, direction] = (valor ?? "").split(".")
  if (!key || !permitidas.includes(key)) return undefined
  return { key, direction: direction === "desc" ? "desc" : "asc" }
}

export const escribirOrden = (orden: OrdenDeLista | undefined) => (orden ? `${orden.key}.${orden.direction}` : null)

/** Lo que espera la base: sin orden elegido, lo más nuevo primero. */
export function ordenParaLaBase(orden: OrdenDeLista | undefined, permitidas: readonly string[]) {
  const valido = orden && permitidas.includes(orden.key) ? orden : undefined
  return { p_orden: valido?.key ?? "alta", p_descendente: valido ? valido.direction === "desc" : true }
}

export const ORDENES_DE_USUARIOS = ["nombre", "empresa", "obras", "estado", "alta"] as const
export const ORDENES_DE_EMPRESAS = ["nombre", "dueno", "obras", "personas", "deuda", "pais", "alta"] as const
export const ORDENES_DE_OBRAS = ["nombre", "empresa", "plan", "estado", "monto", "porCobrar", "deuda", "miembros", "superficie", "ultimoPago", "alta"] as const

/** Columna que se ordena en la base: la tabla solo necesita saber que se puede ordenar. */
export const ordenable = () => 0
