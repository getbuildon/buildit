import { useSyncExternalStore } from "react"

/** Más angosto que `sm`: el mismo corte con el que Dialog pasa a ser una hoja desde abajo. */
const PHONE = "(max-width: 639.98px)"

function subscribe(notify: () => void) {
  const query = window.matchMedia(PHONE)
  query.addEventListener("change", notify)
  return () => query.removeEventListener("change", notify)
}

/** Pantalla de celular. Solo para cambiar de pieza (un panel flotante por una hoja); los estilos van con `sm:`. */
export function usePhone() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE).matches,
    () => false,
  )
}
