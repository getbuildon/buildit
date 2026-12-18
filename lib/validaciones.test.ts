import assert from "node:assert/strict"
import test from "node:test"
import { filtrarAlEscribir, ordenarAlSalir } from "../library/lib/formatos"
import {
  cuitValido,
  errorDeIdentificacion,
  errorDeMail,
  errorDeNumero,
  errorDePorcentaje,
  errorDeTelefono,
  errorDeWhatsApp,
  escribirImporte,
  leerNumero,
  ordenarIdentificacion,
  ordenarTelefono,
} from "./validaciones"

test("números como se escriben acá", () => {
  assert.equal(leerNumero("2.500"), 2500)
  assert.equal(leerNumero("2.500,50"), 2500.5)
  assert.equal(leerNumero("2,5"), 2.5)
  assert.equal(leerNumero("2.5"), 2.5)
  assert.equal(leerNumero("1.234.567"), 1234567)
  assert.equal(leerNumero("12a"), null)
  assert.equal(leerNumero(""), null)
  assert.equal(errorDeNumero("abc"), "Escribí solo números, por ejemplo 2500 o 2500,50.")
  assert.equal(errorDeNumero("0", { mayorACero: true }), "Tiene que ser mayor a cero.")
  assert.equal(errorDeNumero("", { obligatorio: true }), "Completá este dato.")
})

test("importes con separador de miles, y vuelven a leerse igual", () => {
  assert.equal(escribirImporte(2500.5), "2.500,5")
  assert.equal(escribirImporte(1234567), "1.234.567")
  assert.equal(escribirImporte(0.125), "0,13")
  for (const n of [2500.5, 12345, 1.5, 999, 1000]) assert.equal(leerNumero(escribirImporte(n)), n)
})

test("porcentajes entre 0 y 100", () => {
  assert.equal(errorDePorcentaje("12,5"), undefined)
  assert.equal(errorDePorcentaje("101"), "Tiene que estar entre 0 y 100.")
  assert.equal(errorDePorcentaje(""), undefined)
})

test("correo", () => {
  assert.equal(errorDeMail("ana@obra.com.ar"), undefined)
  assert.equal(errorDeMail(""), "El correo electrónico es requerido.")
  assert.equal(errorDeMail("", { obligatorio: false }), undefined)
  assert.equal(filtrarAlEscribir("email", "askd38y##$%%^^@obra.com"), "askd38y@obra.com")
  for (const malo of ["a#b@obra.com", "josé@obra.com", "ana@obra", "ana..b@obra.com", "ana@obra.c", "ana@obra.com, beto@obra.com", "@obra.com"]) {
    assert.equal(errorDeMail(malo), "Ingresá un correo electrónico válido.", malo)
  }
  assert.equal(ordenarAlSalir("email", " Ana@Obra.COM "), "ana@obra.com")
})

test("teléfono", () => {
  assert.equal(errorDeTelefono("+54 11 1234-5678"), undefined)
  assert.equal(errorDeTelefono(""), undefined)
  assert.ok(errorDeTelefono("1234"))
  assert.ok(errorDeTelefono("11 1234 abcd"))
  assert.equal(ordenarTelefono("  +54   11 1234-5678 "), "+54 11 1234-5678")
  assert.equal(ordenarTelefono("54+11"), "5411")
  assert.equal(filtrarAlEscribir("phone", "+54 (11) abc"), "+54 (11) ")
})

test("WhatsApp con código de país", () => {
  assert.equal(errorDeWhatsApp("+54 9 11 1234 5678"), undefined)
  assert.equal(errorDeWhatsApp("5491112345678"), undefined)
  assert.ok(errorDeWhatsApp("11 1234"))
  assert.ok(errorDeWhatsApp("54 11 abc 5678"))
  assert.equal(errorDeWhatsApp(""), undefined)
  assert.equal(errorDeWhatsApp("", { obligatorio: true }), "Completá el WhatsApp.")
})

test("CUIT", () => {
  assert.equal(cuitValido("20-12345678-6"), true)
  assert.equal(cuitValido("20-12345678-5"), false)
  assert.equal(errorDeIdentificacion("20123456785", "Argentina"), "El CUIT no es válido. Revisá los 11 números.")
  assert.equal(errorDeIdentificacion("cualquier cosa", "Uruguay"), undefined)
  assert.equal(ordenarIdentificacion("20123456786", "argentina"), "20-12345678-6")
  assert.equal(ordenarAlSalir("cuit", "20123456786"), "20-12345678-6")
  assert.equal(ordenarAlSalir("cuit", "2012"), "2012")
  assert.equal(filtrarAlEscribir("cuit", "20-1234x5678-6"), "20-12345678-6")
})

test("números al salir del campo", () => {
  assert.equal(ordenarAlSalir("number", "2500,5"), "2.500,5")
  assert.equal(ordenarAlSalir("number", "2.5"), "2,5")
  assert.equal(ordenarAlSalir("number", "12,,3"), "12,,3")
  assert.equal(ordenarAlSalir("percent", "33,333", 1), "33,3")
  assert.equal(ordenarAlSalir("number", "  "), "")
})
