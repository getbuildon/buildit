/* Numeración de locales: IDs correlativos para «Agregar varios» y renumerar al duplicar un nivel. */

/** Misma comparación que la validación del paso: sin espacios a los costados y sin distinguir mayúsculas. */
export function normalizarId(value: string): string {
  return value.trim().toUpperCase()
}

/**
 * IDs correlativos a partir del primero. Si termina en números, siguen desde ahí respetando
 * los ceros (801→808, SS01→SS08, A-9→A-10); si no, se le agrega « 1», « 2»…
 */
export function generarIdsCorrelativos(primero: string, cantidad: number): string[] {
  const base = primero.trim()
  if (!base || !Number.isInteger(cantidad) || cantidad < 1) return []

  const match = base.match(/^(.*?)(\d+)$/)
  if (!match) {
    return Array.from({ length: cantidad }, (_, i) => `${base} ${i + 1}`)
  }

  const [, prefijo, digitos] = match
  const inicio = Number(digitos)
  return Array.from(
    { length: cantidad },
    (_, i) => `${prefijo}${String(inicio + i).padStart(digitos.length, "0")}`,
  )
}

/** Texto corto para la vista previa: «801, 802 y 803» o «801, 802, … 808». */
export function resumirIds(ids: string[]): string {
  if (ids.length <= 1) return ids[0] ?? ""
  if (ids.length <= 4) return `${ids.slice(0, -1).join(", ")} y ${ids[ids.length - 1]}`
  return `${ids[0]}, ${ids[1]}, … ${ids[ids.length - 1]}`
}

/** Números que aparecen en el nombre o identificador del nivel (tal cual y sin ceros adelante). */
function numerosDelNivel(textos: string[]): string[] {
  const candidatos = new Set<string>()
  for (const texto of textos) {
    const match = texto.trim().match(/(\d+)\D*$/)
    if (!match) continue
    candidatos.add(match[1])
    candidatos.add(String(Number(match[1])))
  }
  return [...candidatos]
}

/**
 * Al duplicar un nivel, pasa los IDs al nivel siguiente (801→901) solo si no hay dudas:
 * todos numéricos, del mismo largo y empezando con el número del nivel. Si no, devuelve null
 * y se usa la copia de siempre.
 */
export function renumerarParaNivelSiguiente(
  nivel: { name: string; identifier: string },
  codigos: string[],
  idsTomados: Iterable<string>,
): string[] | null {
  const limpios = codigos.map((codigo) => codigo.trim())
  if (limpios.length === 0) return null
  if (!limpios.every((codigo) => /^\d+$/.test(codigo))) return null
  const largo = limpios[0].length
  if (!limpios.every((codigo) => codigo.length === largo)) return null

  // Tiene que haber un solo número del nivel que encaje como prefijo de todos.
  const encajan = numerosDelNivel([nivel.name, nivel.identifier]).filter(
    (numero) =>
      numero.length < largo && limpios.every((codigo) => codigo.startsWith(numero)),
  )
  if (encajan.length !== 1) return null

  const actual = encajan[0]
  const siguiente = String(Number(actual) + 1).padStart(actual.length, "0")
  const nuevos = limpios.map((codigo) => siguiente + codigo.slice(actual.length))

  // Si alguno ya existe en la obra, mejor no renumerar.
  const tomados = new Set([...idsTomados].map(normalizarId))
  if (nuevos.some((codigo) => tomados.has(normalizarId(codigo)))) return null
  if (new Set(nuevos).size !== nuevos.length) return null
  return nuevos
}
