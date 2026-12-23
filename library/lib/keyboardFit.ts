/** Menos que esto no es un teclado: es la barra del navegador que aparece o se esconde. */
const MIN_KEYBOARD = 100
/** Con menos lugar que esto (celular acostado con teclado) se esconde el pie, para que quede el campo. */
const CRAMPED = 340

/** Lleva el campo con foco a la parte visible del cuerpo que se desplaza, con lugar para su etiqueta. */
function revealFocused(panel: HTMLElement) {
  const field = document.activeElement
  if (!(field instanceof HTMLElement) || !panel.contains(field)) return
  let body = field.parentElement
  while (body && body !== panel && !(body.scrollHeight > body.clientHeight && /auto|scroll/.test(getComputedStyle(body).overflowY))) body = body.parentElement
  if (!body || body === panel) return
  const box = body.getBoundingClientRect()
  const target = field.getBoundingClientRect()
  if (target.bottom > box.bottom - 16) body.scrollTop += target.bottom - box.bottom + 16
  else if (target.top < box.top + 40) body.scrollTop -= box.top + 40 - target.top
}

/**
 * Mantiene un panel fijo (Dialog, Sheet) dentro de lo que se ve cuando se abre el teclado del
 * celular. El teclado no achica la pantalla para lo que está `fixed`: tapa la parte de abajo.
 * Acá se mide lo visible (visualViewport) y se deja en variables que usan los paneles:
 * --keyboard-inset (lo que tapa el teclado), --visible-top, --visible-height y --visible-middle.
 * Sin teclado no hay variables y valen los valores de siempre.
 * Se usa como `ref` del panel: lo sigue mientras está abierto.
 */
export function followKeyboard(panel: HTMLElement | null) {
  const viewport = window.visualViewport
  if (!panel || !viewport) return () => {}
  const update = () => {
    const inset = document.documentElement.clientHeight - viewport.offsetTop - viewport.height
    // Con zoom, lo visible también se achica, pero no hay nada que acomodar.
    const open = viewport.scale < 1.05 && document.documentElement.clientHeight - viewport.height > MIN_KEYBOARD
    const vars = {
      "--keyboard-inset": `${Math.max(0, inset)}px`,
      "--visible-top": `${viewport.offsetTop}px`,
      "--visible-height": `${viewport.height - 8}px`,
      "--visible-middle": `${viewport.offsetTop + viewport.height / 2}px`,
    }
    for (const [name, value] of Object.entries(vars)) {
      if (open) panel.style.setProperty(name, value)
      else panel.style.removeProperty(name)
    }
    panel.toggleAttribute("data-cramped", open && viewport.height < CRAMPED)
    if (open) revealFocused(panel)
  }
  const onFocus = () => requestAnimationFrame(update)
  update()
  viewport.addEventListener("resize", update)
  viewport.addEventListener("scroll", update)
  panel.addEventListener("focusin", onFocus)
  return () => {
    viewport.removeEventListener("resize", update)
    viewport.removeEventListener("scroll", update)
    panel.removeEventListener("focusin", onFocus)
  }
}
