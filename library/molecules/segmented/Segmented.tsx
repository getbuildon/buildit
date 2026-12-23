import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group"
import { useLayoutEffect, useRef, type ReactNode } from "react"
import { cn } from "../../lib/cn"

export type SegmentedOption = {
  value: string
  label: ReactNode
  disabled?: boolean
  /** Cantidad que acompaña a la opción (Miembros 5): va en una pastilla aparte. */
  count?: number
}

export type SegmentedProps = {
  value: string
  onValueChange: (value: string) => void
  options: readonly SegmentedOption[]
  /** Qué se elige. Lo lee el lector de pantalla. */
  label: string
  size?: "compact" | "default"
  className?: string
}

/**
 * Control segmentado: 2 a 5 opciones excluyentes a la vista (Pendiente · En curso ·
 * Listo). Mismo aspecto que el de la app (pista gris, ítem blanco con sombra mínima).
 * Con radio concéntrico: el ítem redondea 6 dentro de una pista de 10 con 4 de aire,
 * en vez de los 8 de hoy, para que las curvas queden paralelas.
 * Nunca queda sin opción elegida: tocar la activa no la apaga.
 * Al cambiar, el fondo blanco se desliza de una opción a la otra (con «reducir movimiento»
 * del sistema, cambia directo). No se anima al aparecer ni al cambiar de tamaño.
 * Todas las opciones en tinta (el gris de hoy da 4.4:1 sobre la pista); la elegida se
 * distingue por el fondo blanco y la sombra, como el segmentado de Apple.
 */
export function Segmented({ value, onValueChange, options, label, size = "default", className }: SegmentedProps) {
  const pista = useRef<HTMLDivElement>(null)
  const pulgar = useRef<HTMLSpanElement>(null)
  const ubicado = useRef<string | null>(null)

  // Ubica el fondo sobre la opción elegida. Hasta la primera medida lo pinta la opción misma.
  useLayoutEffect(() => {
    const raiz = pista.current
    const fondo = pulgar.current
    if (!raiz || !fondo) return

    const ubicar = (animar: boolean) => {
      const elegida = raiz.querySelector<HTMLElement>('[data-state="on"]')
      const visible = Boolean(elegida && elegida.offsetWidth > 0)
      raiz.toggleAttribute("data-pulgar", visible)
      if (!elegida || !visible) {
        ubicado.current = null
        return
      }
      ubicado.current = value
      const ancho = `${elegida.offsetWidth}px`
      const lugar = `translateX(${elegida.offsetLeft}px)`
      // Ya está ahí o yendo: no se toca, para no cortar el deslizamiento al volver a pintar.
      if (fondo.style.width === ancho && fondo.style.transform === lugar) return
      fondo.style.transitionDuration = animar ? "" : "0s"
      fondo.style.width = ancho
      fondo.style.transform = lugar
    }

    ubicar(ubicado.current !== null && ubicado.current !== value)
    const observador = new ResizeObserver(() => ubicar(false))
    observador.observe(raiz)
    for (const item of raiz.querySelectorAll("button")) observador.observe(item)
    return () => observador.disconnect()
  }, [value, options])

  return (
    <ToggleGroupPrimitive.Root
      ref={pista}
      type="single"
      value={value}
      onValueChange={(next) => {
        if (next) onValueChange(next)
      }}
      aria-label={label}
      className={cn(
        // Si las opciones no entran (celular), se deslizan adentro en vez de estirar la página.
        "group/segmented relative isolate inline-flex max-w-full items-stretch overflow-x-auto overflow-y-hidden [scrollbar-width:none] rounded-control border border-line bg-canvas-track p-related",
        size === "compact" ? "h-control-compact" : "h-10",
        className,
      )}
    >
      <span
        ref={pulgar}
        aria-hidden
        className="pointer-events-none invisible absolute inset-y-related left-0 -z-1 rounded-compact bg-canvas-raised shadow-thumb transition-[transform,width] duration-(--duration-base) ease-emphasized group-data-[pulgar]/segmented:visible motion-reduce:transition-none"
      />
      {options.map((option) => (
        <ToggleGroupPrimitive.Item
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          className={cn(
            "group/opcion focus-ring motion-color inline-flex shrink-0 cursor-pointer items-center justify-center gap-compact rounded-compact px-group text-meta font-medium whitespace-nowrap text-ink",
            "state-veil data-[state=on]:bg-canvas-raised data-[state=on]:text-ink data-[state=on]:shadow-thumb",
            "group-data-[pulgar]/segmented:bg-transparent! group-data-[pulgar]/segmented:shadow-none!",
            "disabled:cursor-not-allowed disabled:opacity-(--state-disabled-opacity)",
          )}
        >
          {option.label}
          {option.count != null ? (
            <span
              className={cn(
                "motion-color inline-flex h-5 min-w-5 items-center justify-center rounded-pill px-related text-micro leading-none font-medium tabular-nums",
                "bg-canvas-sunken text-ink-muted group-data-[state=on]/opcion:bg-action-soft group-data-[state=on]/opcion:text-action-text",
              )}
            >
              {option.count}
            </span>
          ) : null}
        </ToggleGroupPrimitive.Item>
      ))}
    </ToggleGroupPrimitive.Root>
  )
}
