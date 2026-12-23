import assert from "node:assert/strict"
import { test } from "node:test"

import { dondeVaLaTarea, textoDeLocales } from "@/lib/projects/textoDeLocales"

test("nombra los locales elegidos, y con muchos los resume", () => {
  assert.equal(textoDeLocales(["13"]), "Local 13")
  assert.equal(textoDeLocales(["13", "14", "15"]), "Locales 13, 14 y 15")
  assert.equal(textoDeLocales(Array.from({ length: 12 }, (_, i) => String(i + 13))), "12 locales: 13, 14, 15 y 9 más")
})

test("aclara cuando una tarea no va en todos los elegidos", () => {
  assert.equal(dondeVaLaTarea(["13"], 3), "solo en el local 13")
  assert.equal(dondeVaLaTarea(["13", "14"], 3), "solo en los locales 13 y 14")
  assert.equal(dondeVaLaTarea(["13", "14", "15"], 3), "en los 3 locales")
  assert.equal(dondeVaLaTarea(["13"], 1), "")
})
