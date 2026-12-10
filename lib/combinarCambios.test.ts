import assert from "node:assert/strict"
import test from "node:test"
import { combinar } from "./combinarCambios"

const piso = (id: string, name: string, units: { id: string; code: string; squareMeters: string }[] = []) => ({ id, name, units })

test("cambios en cosas distintas se suman sin choques", () => {
  const base = { nombre: "Obra", floors: [piso("p1", "Nivel 1", [{ id: "u1", code: "1A", squareMeters: "50" }])] }
  const mio = { nombre: "Obra Norte", floors: base.floors }
  const suyo = {
    nombre: "Obra",
    floors: [piso("p1", "Nivel 1", [{ id: "u1", code: "1A", squareMeters: "55" }]), piso("p2", "Nivel 2")],
  }
  const r = combinar(base, mio, suyo)
  assert.equal(r.choques.length, 0)
  assert.equal(r.valor.nombre, "Obra Norte")
  assert.equal(r.valor.floors.length, 2)
  assert.equal(r.valor.floors[0].units[0].squareMeters, "55")
})

test("el mismo campo cambiado distinto es un choque; se elige un lado", () => {
  const base = { floors: [piso("p1", "Nivel 1", [{ id: "u1", code: "3B", squareMeters: "80" }])] }
  const mio = { floors: [piso("p1", "Nivel 1", [{ id: "u1", code: "3B", squareMeters: "85" }])] }
  const suyo = { floors: [piso("p1", "Nivel 1", [{ id: "u1", code: "3B", squareMeters: "90" }])] }
  const r = combinar(base, mio, suyo, { campos: { squareMeters: "Superficie (m²)" } })
  assert.equal(r.choques.length, 1)
  assert.deepEqual(r.choques[0].donde, ["Nivel 1", "3B"])
  assert.equal(r.choques[0].campo, "Superficie (m²)")
  assert.equal(r.valor.floors[0].units[0].squareMeters, "85")
  const elegido = combinar(base, mio, suyo, { elecciones: { [r.choques[0].clave]: "suyo" } })
  assert.equal(elegido.valor.floors[0].units[0].squareMeters, "90")
})

test("borrar algo que el otro editó choca; borrar algo intacto no", () => {
  const base = { floors: [piso("p1", "A"), piso("p2", "B")] }
  const mio = { floors: [piso("p2", "B")] } // borré A y B quedó igual
  const suyo = { floors: [piso("p1", "A"), piso("p2", "B editado")] }
  const r = combinar(base, mio, suyo)
  assert.equal(r.choques.length, 0)
  assert.deepEqual(r.valor.floors.map((f) => f.name), ["B editado"])

  const suyo2 = { floors: [piso("p1", "A editado"), piso("p2", "B")] }
  const r2 = combinar(base, mio, suyo2)
  assert.equal(r2.choques.length, 1)
  assert.equal(r2.choques[0].tipo, "lo-borraste")
  assert.deepEqual(r2.valor.floors.map((f) => f.id), ["p2"])
})

test("listas de textos se combinan como conjuntos", () => {
  const base = { excl: { u1: ["t1", "t2"] } }
  const mio = { excl: { u1: ["t1", "t3"] } }
  const suyo = { excl: { u1: ["t1", "t2", "t4"] } }
  const r = combinar(base, mio, suyo)
  assert.equal(r.choques.length, 0)
  assert.deepEqual([...r.valor.excl.u1].sort(), ["t1", "t3", "t4"])
})

test("lo agregado por cada uno queda en su lugar", () => {
  const base = { l: [{ id: "a" }, { id: "b" }] }
  const mio = { l: [{ id: "a" }, { id: "m" }, { id: "b" }] }
  const suyo = { l: [{ id: "a" }, { id: "b" }, { id: "s" }] }
  const r = combinar(base, mio, suyo)
  assert.deepEqual(r.valor.l.map((x) => x.id), ["a", "m", "b", "s"])
})
