/**
 * Combinar cambios de dos personas que editaron lo mismo a la vez (Configuración, Portal).
 *
 * Compara tres versiones: `base` (lo que había cuando empezaste), `mio` (lo tuyo) y `suyo`
 * (lo que guardó la otra persona). Lo que cambió uno solo se queda con ese cambio; lo que
 * cambiaron los dos de la misma forma, también. Solo choca lo que los dos cambiaron distinto.
 *
 * - Listas de objetos con `id` (niveles, locales, rubros, tareas, novedades…): se combinan
 *   elemento por elemento. Agregados de cualquiera se suman. Borrar algo que el otro editó
 *   es un choque; borrar algo que nadie más tocó, no.
 * - Listas de textos (por ejemplo, tareas excluidas de un local): se combinan como conjuntos
 *   (lo que cada uno agregó o sacó). Nunca chocan.
 * - Objetos: campo por campo.
 * - Lo demás (textos, números, archivos): se compara entero.
 *
 * Mientras no se elija, cada choque se resuelve con lo tuyo. `elecciones` (por `clave` del
 * choque) cambia eso, y se vuelve a combinar.
 */

export type Lado = "mio" | "suyo"

export type Choque = {
  /** Identifica el choque para elegir un lado. */
  clave: string
  /** Dónde está, de afuera hacia adentro: «Nivel 2», «3B». */
  donde: string[]
  /** Qué campo, en palabras («Superficie (m²)»), o null si chocó el elemento entero. */
  campo: string | null
  tipo: "valor" | "lo-borraste" | "lo-borro"
  mio: unknown
  suyo: unknown
}

type Opciones = {
  /** Campos que no chocan nunca: se queda lo tuyo (por ejemplo, el orden, que se rearma). */
  ignorar?: ReadonlySet<string>
  /** Nombre en palabras de cada campo. */
  campos?: Readonly<Record<string, string>>
  elecciones?: Readonly<Record<string, Lado>>
}

const NADA = Symbol("nada")
type Quizas<T> = T | typeof NADA

export function iguales(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false
  if (a instanceof Blob || b instanceof Blob) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => iguales(v, b[i]))
  const ka = Object.keys(a as object).filter((k) => (a as Record<string, unknown>)[k] !== undefined)
  const kb = Object.keys(b as object).filter((k) => (b as Record<string, unknown>)[k] !== undefined)
  if (ka.length !== kb.length) return false
  return ka.every((k) => iguales((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

const esObjetoPlano = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Blob)

const conId = (v: unknown): v is { id: string } => esObjetoPlano(v) && typeof v.id === "string"

const esListaConId = (v: unknown): v is { id: string }[] => Array.isArray(v) && v.every(conId)

const esListaDeTextos = (v: unknown): v is (string | number)[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string" || typeof x === "number")

/** Cómo se llama un elemento para mostrarlo: nombre, código o título. */
function nombreDe(item: unknown): string {
  if (!esObjetoPlano(item)) return ""
  for (const campo of ["name", "code", "title", "identifier"]) {
    const valor = item[campo]
    if (typeof valor === "string" && valor.trim()) return valor.trim()
  }
  return "(sin nombre)"
}

export function combinar<T>(base: T, mio: T, suyo: T, opciones: Opciones = {}): { valor: T; choques: Choque[] } {
  const choques: Choque[] = []
  const valor = unir(base, mio, suyo, [], [], null, opciones, choques)
  return { valor: (valor === NADA ? mio : valor) as T, choques }
}

function unir(
  base: unknown,
  mio: unknown,
  suyo: unknown,
  ruta: string[],
  donde: string[],
  campo: string | null,
  op: Opciones,
  choques: Choque[],
): unknown {
  if (iguales(mio, suyo)) return mio
  if (iguales(base, mio)) return suyo
  if (iguales(base, suyo)) return mio
  if (campo && op.ignorar?.has(campo)) return mio

  // Los dos cambiaron, y distinto.
  const listas = [base, mio, suyo].filter((v) => v !== undefined && v !== null)
  if (listas.length > 0 && listas.every(esListaConId)) {
    return unirListas(
      (esListaConId(base) ? base : []) as { id: string }[],
      (esListaConId(mio) ? mio : []) as { id: string }[],
      (esListaConId(suyo) ? suyo : []) as { id: string }[],
      ruta,
      donde,
      op,
      choques,
    )
  }
  if (listas.length > 0 && listas.every(esListaDeTextos)) {
    const b = new Set((base as (string | number)[] | undefined) ?? [])
    const m = (mio as (string | number)[] | undefined) ?? []
    const s = (suyo as (string | number)[] | undefined) ?? []
    const mSet = new Set(m)
    // Lo de la otra persona, menos lo que sacaste vos, más lo que agregaste vos.
    const resultado = s.filter((x) => !(b.has(x) && !mSet.has(x)))
    for (const x of m) if (!b.has(x) && !resultado.includes(x)) resultado.push(x)
    return resultado
  }
  if (esObjetoPlano(mio) && esObjetoPlano(suyo) && (base === undefined || esObjetoPlano(base))) {
    const b = (base ?? {}) as Record<string, unknown>
    const resultado: Record<string, unknown> = {}
    for (const k of new Set([...Object.keys(b), ...Object.keys(mio), ...Object.keys(suyo)])) {
      const v = unir(b[k], mio[k], suyo[k], [...ruta, k], donde, k, op, choques)
      if (v !== undefined && v !== NADA) resultado[k] = v
    }
    return resultado
  }

  // Un valor que los dos cambiaron distinto: choque.
  const clave = ruta.join("/")
  choques.push({ clave, donde, campo: campo ? (op.campos?.[campo] ?? campo) : null, tipo: "valor", mio, suyo })
  return op.elecciones?.[clave] === "suyo" ? suyo : mio
}

function unirListas(
  base: { id: string }[],
  mio: { id: string }[],
  suyo: { id: string }[],
  ruta: string[],
  donde: string[],
  op: Opciones,
  choques: Choque[],
): { id: string }[] {
  const b = new Map(base.map((x) => [x.id, x]))
  const m = new Map(mio.map((x) => [x.id, x]))
  const s = new Map(suyo.map((x) => [x.id, x]))

  const resultado = new Map<string, Quizas<unknown>>()
  for (const id of new Set([...b.keys(), ...m.keys(), ...s.keys()])) {
    const enB = b.get(id)
    const enM = m.get(id)
    const enS = s.get(id)
    const aqui = [...donde, nombreDe(enM ?? enS ?? enB)]
    const clave = [...ruta, id].join("/")
    if (enM && enS) {
      resultado.set(id, unir(enB, enM, enS, [...ruta, id], aqui, null, op, choques))
    } else if (!enB) {
      resultado.set(id, enM ?? enS) // lo agregó uno de los dos
    } else if (!enM && !enS) {
      resultado.set(id, NADA) // lo borraron los dos
    } else if (!enM) {
      // Lo borraste vos. Si la otra persona no lo tocó, queda borrado.
      if (iguales(enB, enS)) resultado.set(id, NADA)
      else {
        choques.push({ clave, donde: aqui, campo: null, tipo: "lo-borraste", mio: undefined, suyo: enS })
        resultado.set(id, op.elecciones?.[clave] === "suyo" ? enS : NADA)
      }
    } else {
      // Lo borró la otra persona. Si vos no lo tocaste, queda borrado.
      if (iguales(enB, enM)) resultado.set(id, NADA)
      else {
        choques.push({ clave, donde: aqui, campo: null, tipo: "lo-borro", mio: enM, suyo: undefined })
        resultado.set(id, op.elecciones?.[clave] === "suyo" ? NADA : enM)
      }
    }
  }

  // Orden: el de quien reordenó; si nadie, el de la otra persona. Lo nuevo del otro lado, en su lugar.
  const ordenDe = (lista: { id: string }[]) => lista.filter((x) => b.has(x.id)).map((x) => x.id)
  const reordenaste = !iguales(ordenDe(mio), base.filter((x) => m.has(x.id)).map((x) => x.id))
  const [primero, segundo] = reordenaste ? [mio, suyo] : [suyo, mio]
  const ids = primero.map((x) => x.id)
  segundo.forEach((x, i) => {
    if (ids.includes(x.id)) return
    const anterior = i > 0 ? ids.indexOf(segundo[i - 1].id) : -1
    ids.splice(anterior + 1, 0, x.id)
  })
  for (const x of base) if (!ids.includes(x.id)) ids.push(x.id)

  return ids
    .map((id) => resultado.get(id))
    .filter((v): v is { id: string } => v !== undefined && v !== NADA) as { id: string }[]
}
