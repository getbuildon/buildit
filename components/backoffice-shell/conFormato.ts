/**
 * Pasa los props de un campo común ({ value, onChange }) a FormattedInput ({ value, onValueChange }),
 * para usar el mismo ayudante `campo(clave)` de cada formulario del backoffice.
 */
export function conFormato<T extends { onChange: (e: { target: { value: string } }) => void }>({ onChange, ...resto }: T) {
  return { ...resto, onValueChange: (value: string) => onChange({ target: { value } }) }
}
