import { useEffect, useRef } from "react"

/**
 * Para una fila que se desliza de costado: al entrar y al cambiar lo elegido, lo trae a la vista.
 * Mueve solo la fila (no la página). El elegido se marca con aria-current="true".
 */
export function useElegidoALaVista<T extends HTMLElement>(elegido: string | null) {
  const fila = useRef<T>(null)
  useEffect(() => {
    const caja = fila.current
    const marca = caja?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!caja || !marca || caja.scrollWidth <= caja.clientWidth) return
    const borde = caja.getBoundingClientRect()
    const item = (marca.closest("li") ?? marca).getBoundingClientRect()
    if (item.left < borde.left) caja.scrollLeft -= borde.left - item.left
    else if (item.right > borde.right) caja.scrollLeft += item.right - borde.right
  }, [elegido])
  return fila
}
