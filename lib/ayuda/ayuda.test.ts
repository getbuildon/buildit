import assert from "node:assert/strict"
import test from "node:test"

import { buscarGuias, normalizar, textoPlano } from "./buscar"
import { bloquesDe, urlSegura } from "./markdown"
import { pantallaDe } from "./pantallas"
import type { GuiaDeAyuda } from "./tipos"

const guia = (slug: string, titulo: string, cuerpo = "", resumen: string | null = null, orden = 0): GuiaDeAyuda => ({
  id: slug,
  temaId: "t",
  slug,
  titulo,
  resumen,
  cuerpo,
  audiencia: "equipo",
  pantallas: [],
  orden,
  destacada: null,
  actualizadaEn: "2026-12-18T00:00:00Z",
})

test("normalizar saca tildes y mayúsculas", () => {
  assert.equal(normalizar("Certificación ÑANDÚ"), "certificacion nandu")
})

test("textoPlano saca formato e imágenes", () => {
  assert.equal(textoPlano("## Hola\n\n**negrita** y [enlace](/x)\n![foto](https://a/b.png)\n- item"), "Hola negrita y enlace item")
})

test("buscarGuias pide todas las palabras y prioriza el título", () => {
  const guias = [guia("a", "Cargar avance", "certificar después"), guia("b", "Certificar tareas", "el avance cuenta"), guia("c", "Perfil", "nada")]
  assert.deepEqual(buscarGuias(guias, "certificacion").map((g) => g.slug), [])
  assert.deepEqual(buscarGuias(guias, "certificar").map((g) => g.slug), ["b", "a"])
  assert.deepEqual(buscarGuias(guias, "avance certificar").map((g) => g.slug).sort(), ["a", "b"])
  assert.deepEqual(buscarGuias(guias, "a"), [])
})

test("bloquesDe arma títulos, listas, avisos e imágenes", () => {
  const bloques = bloquesDe("## Título\n\nUn párrafo\nque sigue\n\n1. uno\n2. dos\n\n> Importante: ojo\n\n![alt](https://x/y.png)")
  assert.deepEqual(
    bloques.map((b) => b.tipo),
    ["titulo", "parrafo", "lista", "cita", "imagen"],
  )
  const lista = bloques[2]
  assert.ok(lista.tipo === "lista" && lista.ordenada && lista.items.length === 2)
})

test("urlSegura deja pasar solo direcciones conocidas", () => {
  assert.equal(urlSegura("/ayuda/cargar-avance"), "/ayuda/cargar-avance")
  assert.equal(urlSegura("https://getbuildon.com"), "https://getbuildon.com")
  assert.equal(urlSegura("mailto:hola@getbuildon.com"), "mailto:hola@getbuildon.com")
  assert.equal(urlSegura("javascript:alert(1)"), null)
  assert.equal(urlSegura("JavaScript:alert(1)"), null)
  assert.equal(urlSegura("data:text/html,hola"), null)
  assert.equal(urlSegura("//otro.com"), null)
  assert.equal(urlSegura("/\\otro.com"), null)
})

test("pantallaDe reconoce las pantallas de la app", () => {
  assert.equal(pantallaDe("/home"), "inicio")
  assert.equal(pantallaDe("/projects/new"), "crear-obra")
  assert.equal(pantallaDe("/perfil"), "perfil")
  assert.equal(pantallaDe("/ayuda"), null)
})

test("hrefDeContacto recuerda solo pantallas de la app", async () => {
  const { hrefDeContacto, origenValido } = await import("../../components/ayuda/contacto")
  assert.equal(hrefDeContacto("/project/abc/trabajo-diario"), "/ayuda/contacto?desde=%2Fproject%2Fabc%2Ftrabajo-diario")
  assert.equal(hrefDeContacto("/ayuda/cargar-avance"), "/ayuda/contacto")
  assert.equal(hrefDeContacto(null), "/ayuda/contacto")
  assert.equal(origenValido("https://otro.com"), null)
  assert.equal(origenValido("//otro.com"), null)
  assert.equal(origenValido("/\\otro.com"), null)
})
