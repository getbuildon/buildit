/**
 * Mientras el formulario de ingreso valida la cuenta ya hay sesión, pero todavía no se sabe
 * si esa cuenta puede entrar por ahí. En ese rato nadie más tiene que mover de pantalla
 * (withGuestAuth): el formulario lleva al destino o muestra por qué no se pudo.
 */
let enCurso = false

export const ingresoEnCurso = () => enCurso

export function marcarIngresoEnCurso(valor: boolean) {
  enCurso = valor
}
