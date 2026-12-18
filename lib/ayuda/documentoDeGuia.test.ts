import assert from "node:assert/strict"
import { test } from "node:test"

import { documentoDesdeMarkdown, markdownDesdeDocumento } from "./documentoDeGuia"

const ida = (md: string) => markdownDesdeDocumento(documentoDesdeMarkdown(md))

test("una guía con todo el formato vuelve igual", () => {
  const md = [
    "## Antes de empezar",
    "Entrá a **Trabajo diario** y tocá *Nuevo*. Mirá `Ctrl` y [la otra guía](/ayuda/otra-guia).",
    "### Paso a paso",
    "1. Elegí la torre\n2. Elegí el piso",
    "- Uno\n- Dos",
    "> Importante: no se puede deshacer.",
    "![El botón Nuevo](https://x.supabase.co/storage/v1/object/public/ayuda/a.png)",
    "Fin.",
  ].join("\n\n")
  assert.equal(ida(md), md)
})

test("vacía queda vacía", () => {
  assert.equal(ida(""), "")
})

test("un enlace partido en varias marcas sale como uno solo", () => {
  const doc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Ver " },
          { type: "text", text: "la ", marks: [{ type: "link", attrs: { href: "/ayuda/x" } }] },
          { type: "text", text: "guía", marks: [{ type: "link", attrs: { href: "/ayuda/x" } }, { type: "bold" }] },
        ],
      },
    ],
  }
  assert.equal(markdownDesdeDocumento(doc), "Ver [la guía](/ayuda/x)")
})

test("la negrita no se traga los espacios", () => {
  const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hola " }, { type: "text", text: "mundo ", marks: [{ type: "bold" }] }, { type: "text", text: "lindo" }] }] }
  assert.equal(markdownDesdeDocumento(doc), "Hola **mundo** lindo")
})

test("la imagen queda en su lugar, entre párrafos", () => {
  const doc = {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Antes" }] },
      { type: "image", attrs: { src: "/img.png", alt: "Pantalla [1]" } },
      { type: "paragraph", content: [{ type: "text", text: "Después" }] },
    ],
  }
  assert.equal(markdownDesdeDocumento(doc), "Antes\n\n![Pantalla 1](/img.png)\n\nDespués")
})
