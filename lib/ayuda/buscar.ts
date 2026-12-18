import type { GuiaDeAyuda } from "@/lib/ayuda/tipos"

/** Minúsculas y sin tildes: «certificación» encuentra «certificacion» y al revés. */
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
}

/** El texto de la guía sin marcas de formato, para buscar y para los fragmentos. */
export function textoPlano(cuerpo: string): string {
  return cuerpo
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`]/g, "")
    .replace(/^\s*(?:-|\d+\.)\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * Guías que tienen todas las palabras buscadas, de la más a la menos pertinente: pesa más
 * encontrarlas en el título que en el resumen, y en el resumen que en el texto.
 */
export function buscarGuias(guias: GuiaDeAyuda[], consulta: string): GuiaDeAyuda[] {
  const palabras = normalizar(consulta).split(/\s+/).filter((p) => p.length >= 2)
  if (palabras.length === 0) return []
  const puntuadas = guias.flatMap((guia) => {
    const titulo = normalizar(guia.titulo)
    const resumen = normalizar(guia.resumen ?? "")
    const cuerpo = normalizar(textoPlano(guia.cuerpo))
    let puntos = 0
    for (const palabra of palabras) {
      const enTitulo = titulo.includes(palabra)
      const enResumen = resumen.includes(palabra)
      const enCuerpo = cuerpo.includes(palabra)
      if (!enTitulo && !enResumen && !enCuerpo) return []
      puntos += (enTitulo ? 6 : 0) + (enResumen ? 3 : 0) + (enCuerpo ? 1 : 0)
    }
    return [{ guia, puntos }]
  })
  return puntuadas.sort((a, b) => b.puntos - a.puntos || a.guia.orden - b.guia.orden).map((p) => p.guia)
}
