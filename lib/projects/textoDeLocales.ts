/** Hasta cuántos locales se nombran todos; con más, la cantidad y los primeros. */
const SE_NOMBRAN_TODOS = 6
const PRIMEROS = 3

const lista = (nombres: string[]) => (nombres.length < 2 ? nombres.join("") : `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}`)

/** «Local 13», «Locales 13, 14 y 15» o «12 locales: 13, 14, 15 y 9 más». */
export function textoDeLocales(nombres: string[]): string {
  if (nombres.length === 1) return `Local ${nombres[0]}`
  if (nombres.length <= SE_NOMBRAN_TODOS) return `Locales ${lista(nombres)}`
  return `${nombres.length} locales: ${nombres.slice(0, PRIMEROS).join(", ")} y ${nombres.length - PRIMEROS} más`
}

/**
 * En qué locales va una tarea, respecto de los elegidos: «solo en el local 13», «en los 3
 * locales». Con uno solo elegido no hay nada que aclarar. Acá se nombran todos: es para revisar.
 */
export function dondeVaLaTarea(nombres: string[], elegidos: number): string {
  if (elegidos < 2 || nombres.length === 0) return ""
  if (nombres.length >= elegidos) return `en los ${elegidos} locales`
  return nombres.length === 1 ? `solo en el local ${nombres[0]}` : `solo en los locales ${lista(nombres)}`
}
