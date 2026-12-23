import { cn } from "../../lib/cn"
import { Button, type ButtonProps } from "./Button"

/**
 * La acción principal de una pantalla con lista. En escritorio y tablet es un botón más, en su
 * lugar (al lado del título). En el celular flota abajo a la derecha, al alcance del pulgar: queda
 * fija por delante mientras la lista se mueve, y por debajo de diálogos y paneles.
 *
 * La pantalla tiene que dejar aire al final (`floatingButtonSpace`), para que no tape la última fila.
 * Una sola por pantalla.
 */
export function FloatingButton({ className, ...props }: Omit<ButtonProps, "size" | "fullWidth">) {
  return (
    <Button
      className={cn(
        "max-sm:fixed max-sm:right-(--layout-margin) max-sm:bottom-[calc(var(--layout-margin)+env(safe-area-inset-bottom))] max-sm:z-(--z-sticky)",
        "max-sm:h-control-large max-sm:rounded-pill max-sm:px-block max-sm:shadow-overlay",
        className,
      )}
      {...props}
    />
  )
}

/** El aire al final de la pantalla que tiene un FloatingButton. */
export const floatingButtonSpace = "max-sm:pb-16"
