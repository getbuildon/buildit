/**
 * Lleva a una parte de la misma pantalla («Ver cuáles» → la lista): baja de forma suave y,
 * al llegar, la marca un momento para que se vea a qué apuntaba. Con «reducir movimiento»
 * salta sin animar, pero igual la marca.
 */
const CLASE = "destino-resaltado"
const DURACION_MS = 1800

/**
 * `resaltar`: si lo que hay que marcar es algo de adentro (por ejemplo, la pestaña elegida),
 * su selector dentro del destino. Se busca al llegar, así ya tiene el estado nuevo.
 */
export function irASeccion(id: string, opciones: { resaltar?: string } = {}) {
  const seccion = document.getElementById(id)
  if (!seccion) return
  const sinMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)").matches

  // Espera dos cuadros: si quien llama acaba de cambiar algo (la pestaña elegida), ya se ve.
  const resaltar = () => requestAnimationFrame(() => requestAnimationFrame(marcar))
  const marcar = () => {
    const destino = (opciones.resaltar && seccion.querySelector<HTMLElement>(opciones.resaltar)) || seccion
    destino.classList.remove(CLASE)
    // Forzar el reinicio de la animación si se toca dos veces seguidas.
    void destino.offsetWidth
    destino.classList.add(CLASE)
    window.setTimeout(() => destino.classList.remove(CLASE), DURACION_MS)
    // El foco va al destino (sin volver a mover la pantalla), así el teclado sigue desde ahí.
    // Solo a lo que no recibe foco por sí mismo (un botón ya lo recibe).
    if (destino.tabIndex < 0 && !destino.hasAttribute("tabindex")) destino.setAttribute("tabindex", "-1")
    destino.focus({ preventScroll: true })
  }

  // Ya a la vista: no hay que bajar, se marca enseguida.
  const caja = seccion.getBoundingClientRect()
  if (caja.top >= 0 && caja.bottom <= window.innerHeight) return void resaltar()

  seccion.scrollIntoView({ behavior: sinMovimiento ? "auto" : "smooth", block: "start" })
  if (sinMovimiento) return void resaltar()

  // Resaltar cuando termina de bajar (o enseguida si ya estaba a la vista).
  let listo = false
  const alTerminar = () => {
    if (listo) return
    listo = true
    window.removeEventListener("scrollend", alTerminar)
    resaltar()
  }
  window.addEventListener("scrollend", alTerminar, { once: true })
  window.setTimeout(alTerminar, 700)
}
