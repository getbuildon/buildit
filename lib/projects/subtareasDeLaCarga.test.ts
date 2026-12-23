import assert from "node:assert/strict"
import { test } from "node:test"

import type { EscrituraEnCola } from "@/lib/api/cola"
import {
  conLosTildesDeLaCola,
  hechasEnLaCarga,
  tildesParaGuardar,
  unidadesConFaltantes,
  type SubtareasDeLaObra,
} from "@/lib/projects/subtareasDeLaCarga"

// En u1 está hecha «a»; en u2, todas; en u3, ninguna.
const datos: SubtareasDeLaObra = {
  totales: { t: 2 },
  hechas: { "u1:t": 1, "u2:t": 2 },
  lista: { t: [{ id: "a", name: "A" }, { id: "b", name: "B" }] },
  marcadas: { "u1:t": ["a"] },
}
const hechas = (d: SubtareasDeLaObra, u: string, subtareas = {}) => [...hechasEnLaCarga(d, { subtareas }, u, "t")].sort()

test("junta lo guardado con los tildes del borrador", () => {
  assert.deepEqual(hechas(datos, "u1"), ["a"])
  assert.deepEqual(hechas(datos, "u2"), ["a", "b"])
  assert.deepEqual(hechas(datos, "u3"), [])
  assert.deepEqual(hechas(datos, "u1", { u1: { b: true, a: false } }), ["b"])
})

test("manda solo lo que cambió, y nada de una subtarea borrada", () => {
  const subtareas = { u1: { a: true, b: true, borrada: true } }
  assert.deepEqual(tildesParaGuardar(datos, { subtareas }, "u1", "t"), [{ subtareaId: "b", hecha: true }])
  assert.deepEqual(tildesParaGuardar(datos, { subtareas }, "u2", "t"), [])
})

test("dice en qué unidades falta, contando el borrador", () => {
  assert.deepEqual(unidadesConFaltantes(datos, {}, ["u1", "u2", "u3"], "t"), ["u1", "u3"])
  assert.deepEqual(unidadesConFaltantes(datos, { subtareas: { u1: { b: true } } }, ["u1", "u2"], "t"), [])
  assert.deepEqual(unidadesConFaltantes(datos, {}, ["u1"], "sin-subtareas"), [])
})

test("con un servidor viejo (sin la lista) alcanza con el conteo", () => {
  const viejo = { totales: datos.totales, hechas: datos.hechas }
  assert.deepEqual(unidadesConFaltantes(viejo, {}, ["u1", "u2"], "t"), ["u1"])
  assert.deepEqual(tildesParaGuardar(viejo, { subtareas: { u1: { b: true } } }, "u1", "t"), [])
})

test("lo que espera en la cola cuenta como hecho; lo rechazado, no", () => {
  const envio = (error?: string) =>
    [
      {
        tipo: "avance",
        error,
        tareas: [{ tareaId: "t", unidades: [{ unidadId: "u1", subtareas: [{ id: "x", subtareaId: "b", hecha: true }] }] }],
      },
    ] as unknown as EscrituraEnCola[]
  assert.equal(conLosTildesDeLaCola(datos, envio()).hechas["u1:t"], 2)
  assert.deepEqual(hechas(conLosTildesDeLaCola(datos, envio()), "u1"), ["a", "b"])
  assert.deepEqual(conLosTildesDeLaCola(datos, envio("no")), datos)
})
