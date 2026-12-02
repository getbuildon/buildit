import type { CSSProperties, ReactElement, ReactNode } from "react"
import { Children, cloneElement, isValidElement, useId } from "react"
import { CircleAlert } from "lucide-react"
import { Icon } from "@/library/atoms/icon/Icon"
import { fieldStyles } from "@/library/atoms/input/Input"
import { cn } from "@/library/lib/cn"

/*
 * Campo suelto con label y error escrito debajo, para controles nativos que todavía no
 * pasaron a la librería (el selector de ambientes de UnitVariantField). El asistente de
 * crear obra usa el Field de la librería.
 */

type CreateProjectFormFieldProps = {
  label: ReactNode
  htmlFor?: string
  children: ReactNode
  className?: string
  labelClassName?: string
  labelStyle?: CSSProperties
  error?: string | null
  /** Se mantiene por compatibilidad: el error siempre se muestra escrito debajo. */
  errorDisplay?: "inline" | "tooltip"
}

function applyFieldErrorToChild(
  child: ReactNode,
  error: string | null | undefined,
  errorId: string,
): ReactNode {
  if (!error || !isValidElement(child)) return child

  const element = child as ReactElement<{
    "aria-invalid"?: boolean
    "aria-describedby"?: string
  }>

  return cloneElement(element, {
    "aria-invalid": true,
    "aria-describedby": cn(element.props["aria-describedby"], errorId) || undefined,
  })
}

export function CreateProjectFormField({
  label,
  htmlFor,
  children,
  className,
  labelClassName,
  labelStyle,
  error,
}: CreateProjectFormFieldProps) {
  const errorId = `${useId()}-error`
  const child = Children.only(children)

  return (
    <div className={cn("flex flex-col gap-compact", className)}>
      <label
        htmlFor={htmlFor}
        title={typeof label === "string" ? label : undefined}
        className={cn("min-w-0 truncate text-label text-ink", labelClassName)}
        style={labelStyle}
      >
        {label}
      </label>
      {applyFieldErrorToChild(child, error, errorId)}
      {error ? (
        <p id={errorId} className="flex items-start gap-related text-meta text-fn-danger">
          <Icon icon={CircleAlert} size="xs" className="mt-0.5" />
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Selector nativo con el aspecto de los campos de la librería (compacto). */
export const createProjectSelectClassName = cn(
  fieldStyles({ size: "compact" }),
  "cursor-pointer appearance-none pr-8",
)

/** Se mantiene por compatibilidad: los colores salen de las clases de la librería. */
export const createProjectCompactInputStyle: CSSProperties = {}
