import { Fragment, type ReactNode } from "react"

import { Link } from "@/library/atoms/link/Link"
import { Notice } from "@/library/molecules/notice/Notice"
import { cn } from "@/library/lib/cn"

/**
 * El texto de las guías: un Markdown acotado que se arma como elementos de React (nunca HTML
 * crudo, así lo que se escribe en el backoffice no puede meter código en la página).
 *
 * Bloques: `## título`, `### subtítulo`, párrafos, listas `- ` y `1. `, citas `> ` (se ven como
 * aviso «Importante») e imágenes solas en su línea `![texto](url)`.
 * En línea: **negrita**, *cursiva*, `código` y [enlaces](url). Los enlaces a `/ayuda/<guía>` abren
 * esa guía (en el panel, sin salir de la pantalla).
 */

type Bloque =
  | { tipo: "titulo"; nivel: 2 | 3; texto: string }
  | { tipo: "parrafo"; texto: string }
  | { tipo: "lista"; ordenada: boolean; items: string[] }
  | { tipo: "cita"; texto: string }
  | { tipo: "imagen"; alt: string; url: string }

const IMAGEN = /^!\[([^\]]*)\]\(([^)\s]+)\)$/
const ITEM = /^(?:[-*]|\d+\.)\s+(.*)$/

export function bloquesDe(texto: string): Bloque[] {
  const lineas = texto.replace(/\r\n?/g, "\n").split("\n")
  const bloques: Bloque[] = []
  let i = 0
  while (i < lineas.length) {
    const linea = lineas[i].trim()
    if (!linea) {
      i += 1
      continue
    }
    const titulo = /^(#{2,3})\s+(.*)$/.exec(linea)
    if (titulo) {
      bloques.push({ tipo: "titulo", nivel: titulo[1].length as 2 | 3, texto: titulo[2] })
      i += 1
      continue
    }
    const imagen = IMAGEN.exec(linea)
    if (imagen) {
      bloques.push({ tipo: "imagen", alt: imagen[1], url: imagen[2] })
      i += 1
      continue
    }
    if (linea.startsWith(">")) {
      const partes: string[] = []
      while (i < lineas.length && lineas[i].trim().startsWith(">")) {
        partes.push(lineas[i].trim().replace(/^>\s?/, ""))
        i += 1
      }
      bloques.push({ tipo: "cita", texto: partes.join(" ") })
      continue
    }
    if (ITEM.test(linea)) {
      const ordenada = /^\d+\./.test(linea)
      const items: string[] = []
      while (i < lineas.length && ITEM.test(lineas[i].trim()) && /^\d+\./.test(lineas[i].trim()) === ordenada) {
        items.push(ITEM.exec(lineas[i].trim())![1])
        i += 1
      }
      bloques.push({ tipo: "lista", ordenada, items })
      continue
    }
    const partes: string[] = []
    while (i < lineas.length) {
      const l = lineas[i].trim()
      if (!l || /^#{2,3}\s/.test(l) || IMAGEN.test(l) || l.startsWith(">") || ITEM.test(l)) break
      partes.push(l)
      i += 1
    }
    bloques.push({ tipo: "parrafo", texto: partes.join(" ") })
  }
  return bloques
}

/** Solo direcciones conocidas: http(s), mail, WhatsApp o internas de la app. */
export function urlSegura(url: string): string | null {
  // «//sitio» y «/\\sitio» los navegadores los abren como otro sitio.
  if (url.startsWith("/") && !/^\/[/\\]/.test(url)) return url
  if (/^(https?:|mailto:)/i.test(url)) return url
  return null
}

function slugDeGuia(url: string): string | null {
  const m = /^\/ayuda\/([a-z0-9-]+)$/.exec(url)
  return m ? m[1] : null
}

const EN_LINEA = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g

function enLinea(texto: string, alAbrirGuia?: (slug: string) => void): ReactNode[] {
  return texto.split(EN_LINEA).map((parte, indice) => {
    if (!parte) return null
    if (parte.startsWith("**") && parte.endsWith("**")) return <strong key={indice} className="font-semibold">{parte.slice(2, -2)}</strong>
    if (parte.startsWith("`") && parte.endsWith("`")) {
      return <code key={indice} className="rounded-box bg-canvas-sunken px-related font-mono text-meta">{parte.slice(1, -1)}</code>
    }
    const enlace = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(parte)
    if (enlace) {
      const url = urlSegura(enlace[2])
      if (!url) return <Fragment key={indice}>{enlace[1]}</Fragment>
      const slug = slugDeGuia(url)
      if (slug && alAbrirGuia) {
        return (
          <Link
            key={indice}
            href={url}
            tone="ink"
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey) return
              event.preventDefault()
              alAbrirGuia(slug)
            }}
          >
            {enlace[1]}
          </Link>
        )
      }
      return (
        <Link key={indice} href={url} tone="ink" external={/^https?:/i.test(url)}>
          {enlace[1]}
        </Link>
      )
    }
    if (parte.startsWith("*") && parte.endsWith("*") && parte.length > 2) return <em key={indice}>{parte.slice(1, -1)}</em>
    return <Fragment key={indice}>{parte}</Fragment>
  })
}

export function TextoDeGuia({ cuerpo, alAbrirGuia, className }: { cuerpo: string; alAbrirGuia?: (slug: string) => void; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-group text-reading text-ink", className)}>
      {bloquesDe(cuerpo).map((bloque, indice) => {
        switch (bloque.tipo) {
          case "titulo":
            return bloque.nivel === 2 ? (
              <h2 key={indice} className="pt-snug text-section">{enLinea(bloque.texto, alAbrirGuia)}</h2>
            ) : (
              <h3 key={indice} className="text-label">{enLinea(bloque.texto, alAbrirGuia)}</h3>
            )
          case "parrafo":
            return <p key={indice}>{enLinea(bloque.texto, alAbrirGuia)}</p>
          case "lista": {
            const Lista = bloque.ordenada ? "ol" : "ul"
            return (
              <Lista key={indice} className={cn("flex flex-col gap-related pl-group", bloque.ordenada ? "list-decimal" : "list-disc")}>
                {bloque.items.map((item, i) => (
                  <li key={i} className="pl-related">{enLinea(item, alAbrirGuia)}</li>
                ))}
              </Lista>
            )
          }
          case "cita":
            return (
              <Notice key={indice} tone="info" title="Importante">
                {enLinea(bloque.texto, alAbrirGuia)}
              </Notice>
            )
          case "imagen": {
            const url = urlSegura(bloque.url)
            if (!url) return null
            return (
              // Imágenes de las guías: vienen del almacenamiento de la app, con su tamaño.
              // eslint-disable-next-line @next/next/no-img-element
              <img key={indice} src={url} alt={bloque.alt} loading="lazy" className="w-full rounded-control border border-line" />
            )
          }
        }
      })}
    </div>
  )
}
