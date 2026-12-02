/** Cuántas filas devuelve la base como máximo por pedido (max_rows de Supabase). */
const POR_PAGINA = 1000

/**
 * Todas las filas de una consulta, de a páginas: la base corta en 1000 sin avisar (una obra
 * con 30 unidades y 40 tareas ya se pasa). La consulta tiene que venir ordenada por algo
 * único, para que las páginas no se pisen.
 */
export async function todasLasFilas<T>(
  pagina: (desde: number, hasta: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
  mensaje: string,
): Promise<T[]> {
  const filas: T[] = []
  for (;;) {
    const { data, error } = await pagina(filas.length, filas.length + POR_PAGINA - 1)
    if (error) throw new Error(error.message || mensaje)
    const tanda = (data ?? []) as T[]
    for (const fila of tanda) filas.push(fila)
    if (tanda.length < POR_PAGINA) return filas
  }
}
