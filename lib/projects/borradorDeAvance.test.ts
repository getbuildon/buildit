import assert from "node:assert/strict"
import { test } from "node:test"

import { conOtrosLocales, depurarBorrador, tieneAlgoCargado, type BorradorDeAvance } from "@/lib/projects/borradorDeAvance"
import type { CargarAvanceTaskDraft } from "@/lib/projects/cargarAvance"

type Obra = Parameters<typeof depurarBorrador>[1]

const tarea = (cambio: Partial<CargarAvanceTaskDraft> = {}): CargarAvanceTaskDraft => ({
  taskStatus: "in_progress",
  comment: "",
  photos: [],
  targetUnitIds: ["u1", "u2"],
  ...cambio,
})
const obra = (cargadas: string[] = [], unidades = ["u1", "u2"]) =>
  ({
    floors: [{ id: "p1", units: unidades.map((id) => ({ id })) }],
    rubroGroups: [{ rubros: [{ id: "r1", tasks: [{ id: "t1" }, { id: "t2" }] }] }],
    assignmentsByUnit: { u1: ["t1", "t2"], u2: ["t1", "t2"] },
    cargadas: new Set(cargadas),
  }) as unknown as Obra
const borrador = (tareas: Record<string, CargarAvanceTaskDraft>): BorradorDeAvance => ({
  paso: 2,
  pisoId: "p1",
  unidades: ["u1", "u2"],
  rubroId: "r1",
  borradores: { r1: tareas },
})

test("si nada cambió en la obra, vuelve igual", () => {
  const b = borrador({ t1: tarea() })
  assert.deepEqual(depurarBorrador(b, obra()), { valor: b, sacadas: 0 })
})

test("saca la unidad donde otra persona ya completó la tarea", () => {
  const { valor, sacadas } = depurarBorrador(borrador({ t1: tarea() }), obra(["u1:t1"]))
  assert.deepEqual(valor.borradores.r1!.t1!.targetUnitIds, ["u2"])
  assert.equal(sacadas, 0)
})

test("saca la tarea completada en todas sus unidades y la borrada de la obra", () => {
  const { valor, sacadas } = depurarBorrador(borrador({ t1: tarea(), borrada: tarea(), t2: tarea() }), obra(["u1:t1", "u2:t1"]))
  assert.deepEqual(Object.keys(valor.borradores.r1!), ["t2"])
  assert.equal(sacadas, 2)
})

test("si no queda nada cargado, no vuelve a «Revisar»; sin unidades, al principio", () => {
  assert.equal(depurarBorrador(borrador({ t1: tarea() }), obra(["u1:t1", "u2:t1"])).valor.paso, 1)
  const sinUnidades = depurarBorrador(borrador({ t1: tarea() }), obra([], [])).valor
  assert.equal(sinUnidades.paso, 0)
  assert.deepEqual(sinUnidades.unidades, [])
})

test("una nota sin estado cuenta como algo cargado", () => {
  assert.equal(tieneAlgoCargado({ r1: { t1: tarea({ taskStatus: "pending", comment: "falta material" }) } }), true)
  assert.equal(tieneAlgoCargado({ r1: { t1: tarea({ taskStatus: "pending" }) } }), false)
})

test("agregar un local conserva lo cargado y no lo aplica ahí solo", () => {
  const base = { ...borrador({ t1: tarea({ targetUnitIds: ["u1"], comment: "ok" }) }), unidades: ["u1"] }
  const r = conOtrosLocales(base, ["u1", "u2"], obra())
  assert.equal(r.sePierde, false)
  assert.deepEqual(r.borradores.r1!.t1, tarea({ targetUnitIds: ["u1"], comment: "ok" }))
})

test("sacar un local pierde solo lo de ese local, tildes incluidos", () => {
  const base = borrador({
    t1: tarea({ subtareas: { u1: { s1: true }, u2: { s1: true } } }),
    t2: tarea({ targetUnitIds: ["u2"] }),
  })
  const r = conOtrosLocales(base, ["u1"], obra())
  assert.equal(r.sePierde, true)
  assert.deepEqual(r.borradores, { r1: { t1: tarea({ targetUnitIds: ["u1"], subtareas: { u1: { s1: true } } }) } })
  assert.equal(r.sacados.length, 1)
})

test("sacar un local donde no se cargó nada no pregunta", () => {
  const r = conOtrosLocales(borrador({ t1: tarea({ targetUnitIds: ["u1"] }), t2: tarea({ taskStatus: "pending" }) }), ["u1"], obra())
  assert.equal(r.sePierde, false)
  assert.deepEqual(Object.keys(r.borradores.r1!), ["t1"])
})
