import { CircleAlert, Pencil } from "lucide-react"
import { useId, type ComponentProps } from "react"
import { Icon } from "../../atoms/icon/Icon"
import { cn } from "../../lib/cn"

export type TitleFieldProps = Omit<ComponentProps<"input">, "value" | "onChange" | "size"> & {
  value: string
  onValueChange: (value: string) => void
  /** Qué se edita: «Título de la novedad». Lo lee el lector de pantalla. */
  label: string
  /** heading: el título de un panel. label: el de una tarjeta o un grupo de una lista. */
  size?: "heading" | "label"
  /** Se ve escrito debajo y se lee con el campo. */
  error?: string
}

/**
 * El título de lo que se está editando, que se cambia ahí mismo: se ve como título y es un
 * campo. El lápiz está siempre a la vista, para que se note sin pasar el mouse. Cambia a
 * medida que se escribe, como los demás campos del formulario; para guardar al salir, InlineEdit.
 */
export function TitleField({ value, onValueChange, label, size = "heading", error, required, placeholder, className, onKeyDown, ...props }: TitleFieldProps) {
  const errorId = useId()
  return (
    <div data-slot="title-field" className={cn("-ml-snug flex min-w-0 flex-col gap-related", className)}>
      <label
        className={cn(
          "motion-color flex max-w-full min-w-0 cursor-text items-center gap-compact self-start rounded-control border px-snug",
          "hover:border-line-strong has-[input:focus-visible]:border-action has-[input:focus-visible]:bg-canvas-raised has-[input:focus-visible]:[box-shadow:var(--focus-ring)]",
          size === "heading" ? "h-control" : "h-control-compact",
          error ? "border-fn-danger" : "border-transparent",
        )}
      >
        <input
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          aria-required={required || undefined}
          placeholder={placeholder}
          // El ancho sigue al texto (field-sizing). Donde el navegador no lo tiene, lo aproxima `size`.
          size={Math.max((value || placeholder || "").length, 1)}
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          onKeyDown={(event) => {
            onKeyDown?.(event)
            // Enter termina de escribir el título: no envía ni agrega nada.
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault()
              event.currentTarget.blur()
            }
          }}
          className={cn(
            "field-sizing-content min-w-0 bg-transparent text-ellipsis text-ink outline-none placeholder:text-ink-subtle",
            size === "heading" ? "text-heading" : "text-label",
          )}
          {...props}
        />
        <Icon icon={Pencil} size="xs" className="shrink-0 text-ink-muted" />
      </label>
      {error ? (
        <p id={errorId} className="flex items-start gap-related pl-snug text-meta text-fn-danger">
          <Icon icon={CircleAlert} size="xs" className="mt-0.5" />
          {error}
        </p>
      ) : null}
    </div>
  )
}
