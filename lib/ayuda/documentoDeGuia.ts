import { bloquesDe } from "@/lib/ayuda/markdown"

/**
 * El editor visual de guías (backoffice) trabaja con un documento de Tiptap; la guía se sigue
 * guardando en el Markdown acotado de siempre (lib/ayuda/markdown), que es lo que leen el panel
 * de ayuda y la búsqueda. Acá se pasa de uno a otro, en los dos sentidos.
 */

export type Marca = { type: string; attrs?: Record<string, unknown> }
export type Nodo = { type: string; attrs?: Record<string, unknown>; content?: Nodo[]; text?: string; marks?: Marca[] }

/* ----------------------------------------------------------- Markdown → documento */

const EN_LINEA = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g

function textoConMarcas(texto: string): Nodo[] {
  const nodos: Nodo[] = []
  for (const parte of texto.split(EN_LINEA)) {
    if (!parte) continue
    const enlace = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(parte)
    if (enlace) nodos.push({ type: "text", text: enlace[1], marks: [{ type: "link", attrs: { href: enlace[2] } }] })
    else if (parte.startsWith("**") && parte.endsWith("**") && parte.length > 4) nodos.push({ type: "text", text: parte.slice(2, -2), marks: [{ type: "bold" }] })
    else if (parte.startsWith("`") && parte.endsWith("`") && parte.length > 2) nodos.push({ type: "text", text: parte.slice(1, -1), marks: [{ type: "code" }] })
    else if (parte.startsWith("*") && parte.endsWith("*") && parte.length > 2) nodos.push({ type: "text", text: parte.slice(1, -1), marks: [{ type: "italic" }] })
    else nodos.push({ type: "text", text: parte })
  }
  return nodos
}

function parrafo(texto: string): Nodo {
  const content = textoConMarcas(texto)
  return content.length ? { type: "paragraph", content } : { type: "paragraph" }
}

export function documentoDesdeMarkdown(cuerpo: string): Nodo {
  const content: Nodo[] = bloquesDe(cuerpo).map((b): Nodo => {
    switch (b.tipo) {
      case "titulo":
        return { type: "heading", attrs: { level: b.nivel }, content: textoConMarcas(b.texto) }
      case "parrafo":
        return parrafo(b.texto)
      case "lista":
        return { type: b.ordenada ? "orderedList" : "bulletList", content: b.items.map((item) => ({ type: "listItem", content: [parrafo(item)] })) }
      case "cita":
        return { type: "blockquote", content: [parrafo(b.texto)] }
      case "imagen":
        return { type: "image", attrs: { src: b.url, alt: b.alt } }
    }
  })
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] }
}

/* ----------------------------------------------------------- documento → Markdown */

/** El texto de un bloque, en una sola línea (el formato no tiene saltos dentro de un párrafo). */
function enLinea(nodos: Nodo[] | undefined): string {
  let salida = ""
  let enlace: { href: string; texto: string } | null = null
  const cerrar = () => {
    if (enlace) salida += enlace.texto.trim() ? `[${enlace.texto}](${enlace.href})` : enlace.texto
    enlace = null
  }
  for (const n of nodos ?? []) {
    if (n.type === "hardBreak") {
      cerrar()
      salida += " "
      continue
    }
    if (n.type !== "text" || !n.text) continue
    const texto = n.text.replace(/\s*\n\s*/g, " ")
    const marcas = new Set((n.marks ?? []).map((m) => m.type))
    const href = n.marks?.find((m) => m.type === "link")?.attrs?.href
    if (typeof href === "string" && href) {
      // Dentro de un enlace el formato no admite negrita ni cursiva: queda el texto del enlace.
      if (enlace && enlace.href === href) enlace.texto += texto
      else {
        cerrar()
        enlace = { href, texto }
      }
      continue
    }
    cerrar()
    salida += conMarca(texto, marcas)
  }
  cerrar()
  return salida.trim()
}

/** Pone la marca sin tragarse los espacios de los bordes («**hola **» no se lee como negrita). */
function conMarca(texto: string, marcas: Set<string>): string {
  const marca = marcas.has("code") ? "`" : marcas.has("bold") ? "**" : marcas.has("italic") ? "*" : ""
  if (!marca || !texto.trim()) return texto
  const [, antes, medio, despues] = /^(\s*)([\s\S]*?)(\s*)$/.exec(texto)!
  return `${antes}${marca}${medio}${marca}${despues}`
}

/** El texto de un ítem de lista o de un aviso: sus párrafos, unidos en una línea. */
function textoDeBloques(nodos: Nodo[] | undefined): string {
  return (nodos ?? [])
    .map((n) => (n.type === "paragraph" || n.type === "heading" ? enLinea(n.content) : textoDeBloques(n.content)))
    .filter(Boolean)
    .join(" ")
}

export function markdownDesdeDocumento(doc: Nodo): string {
  const bloques: string[] = []
  for (const n of doc.content ?? []) {
    switch (n.type) {
      case "heading": {
        const texto = enLinea(n.content)
        if (texto) bloques.push(`${n.attrs?.level === 3 ? "###" : "##"} ${texto}`)
        break
      }
      case "paragraph": {
        const texto = enLinea(n.content)
        if (texto) bloques.push(texto)
        break
      }
      case "bulletList":
      case "orderedList": {
        const items = (n.content ?? []).map((item) => textoDeBloques(item.content)).filter(Boolean)
        if (items.length) bloques.push(items.map((item, i) => (n.type === "orderedList" ? `${i + 1}. ${item}` : `- ${item}`)).join("\n"))
        break
      }
      case "blockquote": {
        const texto = textoDeBloques(n.content)
        if (texto) bloques.push(`> ${texto}`)
        break
      }
      case "image": {
        const src = n.attrs?.src
        if (typeof src === "string" && src) bloques.push(`![${String(n.attrs?.alt ?? "").replace(/[[\]]/g, "")}](${src})`)
        break
      }
    }
  }
  return bloques.join("\n\n")
}
