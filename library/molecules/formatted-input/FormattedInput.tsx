import type { ComponentProps, FocusEvent } from "react"
import { filtrarAlEscribir, ordenarAlSalir, type FormatoDeCampo } from "../../lib/formatos"
import { InputGroup, type InputGroupProps } from "../input-group/InputGroup"

export type FormattedInputProps = Omit<InputGroupProps, "type" | "value" | "onChange" | "inputMode"> & {
  /** Qué dato es: arma el teclado del celular, el autocompletar y el formato. */
  format: FormatoDeCampo
  value: string
  /** Recibe el texto ya filtrado mientras se escribe, y ordenado al salir del campo. */
  onValueChange: (value: string) => void
  /** Números y porcentajes: cuántos decimales quedan al salir del campo. */
  decimals?: number
}

type Atributos = Pick<ComponentProps<"input">, "type" | "inputMode" | "autoComplete" | "autoCapitalize" | "spellCheck">

const ATRIBUTOS: Record<FormatoDeCampo, Atributos> = {
  email: { type: "email", inputMode: "email", autoComplete: "email", autoCapitalize: "off", spellCheck: false },
  phone: { type: "tel", inputMode: "tel", autoComplete: "tel" },
  cuit: { type: "text", inputMode: "numeric", autoComplete: "off" },
  number: { type: "text", inputMode: "decimal", autoComplete: "off" },
  percent: { type: "text", inputMode: "decimal", autoComplete: "off" },
}

const EJEMPLOS: Partial<Record<FormatoDeCampo, string>> = {
  email: "correo@ejemplo.com",
  phone: "+54 11 1234 5678",
  cuit: "30-71234567-8",
  number: "0",
  percent: "0",
}

/**
 * Campo para correo, teléfono, CUIT, números y porcentajes. Mientras se escribe solo saca lo
 * que nunca puede ir (letras en un teléfono); el formato (guiones del CUIT, miles de un importe,
 * minúsculas del correo) se pone al salir del campo, así el cursor no salta. Si el texto no se
 * puede leer queda como está: el error lo marca la regla del formulario.
 */
export function FormattedInput({ format, value, onValueChange, decimals = 2, onBlur, placeholder, end, ...props }: FormattedInputProps) {
  return (
    <InputGroup
      {...ATRIBUTOS[format]}
      {...props}
      value={value}
      placeholder={placeholder ?? EJEMPLOS[format]}
      end={end ?? (format === "percent" ? "%" : undefined)}
      onChange={(event) => onValueChange(filtrarAlEscribir(format, event.target.value))}
      onBlur={(event: FocusEvent<HTMLInputElement>) => {
        const ordenado = ordenarAlSalir(format, value, decimals)
        if (ordenado !== value) onValueChange(ordenado)
        onBlur?.(event)
      }}
    />
  )
}
