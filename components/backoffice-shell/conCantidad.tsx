/** «Todos 48»: una opción con su cantidad. */
export function conCantidad(texto: string, cantidad: number | undefined) {
  return (
    <span className="whitespace-nowrap">
      {texto} {cantidad == null ? null : <span className="text-meta text-ink-muted">{cantidad}</span>}
    </span>
  )
}
