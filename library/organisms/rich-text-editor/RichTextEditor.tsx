"use client"

import Image from "@tiptap/extension-image"
import { Placeholder } from "@tiptap/extensions"
import type { EditorView } from "@tiptap/pm/view"
import { EditorContent, NodeViewWrapper, ReactNodeViewRenderer, useEditor, useEditorState, type JSONContent, type ReactNodeViewProps } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  ImagePlus,
  Info,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  Redo2,
  Trash2,
  Undo2,
  type LucideIcon,
} from "lucide-react"
import { useRef, useState } from "react"

import { Button } from "../../atoms/button/Button"
import { IconButton } from "../../atoms/button/IconButton"
import { Input } from "../../atoms/input/Input"
import { Spinner } from "../../atoms/spinner/Spinner"
import { Popover, PopoverAnchor, PopoverContent } from "../../molecules/popover/Popover"
import { cn } from "../../lib/cn"

export type RichTextEditorProps = {
  /** Documento inicial. El editor no es controlado: cambiarlo después no reemplaza el texto. */
  defaultValue: JSONContent
  onChange: (doc: JSONContent) => void
  /** Sube una imagen y devuelve su dirección (o null si falló: quien sube avisa el error). */
  onUploadImage?: (file: File) => Promise<string | null>
  placeholder?: string
  /** Lo lee el lector de pantalla. */
  label: string
  className?: string
}

const TIPOS_DE_IMAGEN = ["image/jpeg", "image/png", "image/webp", "image/gif"]

/** Direcciones que acepta un enlace: web, mail o internas de la app. */
const enlaceValido = (url: string) => /^(https?:|mailto:)/i.test(url) || (url.startsWith("/") && !/^\/[/\\]/.test(url))

/**
 * Editor de texto con formato, al estilo de un CMS: se escribe y se ve como queda en el mismo
 * lugar. Títulos, negrita, cursiva, código, listas, aviso «Importante», enlaces e imágenes entre
 * párrafos (con el botón, pegándolas o arrastrándolas; cada una con su descripción).
 *
 * Trabaja con el documento de Tiptap (JSON): guardarlo en otro formato es cosa de quien lo usa.
 */
export function RichTextEditor({ defaultValue, onChange, onUploadImage, placeholder, label, className }: RichTextEditorProps) {
  const archivoRef = useRef<HTMLInputElement>(null)
  const [subiendo, setSubiendo] = useState(0)
  const [enlace, setEnlace] = useState<string | null>(null)

  /** Sube las imágenes de a una y las pone donde estaba el cursor (o donde se soltaron). */
  const subir = async (view: EditorView, archivos: File[], posicion?: number) => {
    if (!onUploadImage) return
    let lugar = posicion
    for (const archivo of archivos.filter((a) => TIPOS_DE_IMAGEN.includes(a.type))) {
      setSubiendo((n) => n + 1)
      const src = await onUploadImage(archivo).catch(() => null)
      setSubiendo((n) => n - 1)
      if (!src || view.isDestroyed) continue
      const nodo = view.state.schema.nodes.image.create({ src, alt: "" })
      const tr = lugar != null ? view.state.tr.insert(Math.min(lugar, view.state.doc.content.size), nodo) : view.state.tr.replaceSelectionWith(nodo)
      view.dispatch(tr.scrollIntoView())
      if (lugar != null) lugar += nodo.nodeSize
      view.focus()
    }
  }

  const editor = useEditor({
    immediatelyRender: false,
    content: defaultValue,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: "https", isAllowedUri: (url) => enlaceValido(url) },
      }),
      ImagenConDescripcion.configure({ inline: false, allowBase64: false }),
      Placeholder.configure({ placeholder: placeholder ?? "" }),
    ],
    editorProps: {
      attributes: { "aria-label": label, "aria-multiline": "true", role: "textbox" },
      handlePaste: (view, event) => {
        const archivos = Array.from(event.clipboardData?.files ?? [])
        if (!onUploadImage || !archivos.some((a) => TIPOS_DE_IMAGEN.includes(a.type))) return false
        void subir(view, archivos)
        return true
      },
      handleDrop: (view, event, _slice, moved) => {
        const archivos = Array.from(event.dataTransfer?.files ?? [])
        if (moved || !onUploadImage || !archivos.some((a) => TIPOS_DE_IMAGEN.includes(a.type))) return false
        const lugar = view.posAtCoords({ left: event.clientX, top: event.clientY })
        event.preventDefault()
        void subir(view, archivos, lugar?.pos)
        return true
      },
    },
    onUpdate: ({ editor }) => onChange(editor.getJSON()),
  })
  const estado = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            parrafo: e.isActive("paragraph") && !e.isActive("bulletList") && !e.isActive("orderedList") && !e.isActive("blockquote"),
            h2: e.isActive("heading", { level: 2 }),
            h3: e.isActive("heading", { level: 3 }),
            negrita: e.isActive("bold"),
            cursiva: e.isActive("italic"),
            codigo: e.isActive("code"),
            puntos: e.isActive("bulletList"),
            pasos: e.isActive("orderedList"),
            aviso: e.isActive("blockquote"),
            enlace: e.isActive("link"),
            deshacer: e.can().undo(),
            rehacer: e.can().redo(),
          }
        : null,
  })

  const abrirEnlace = () => {
    if (!editor) return
    setEnlace(String(editor.getAttributes("link").href ?? ""))
  }
  const aplicarEnlace = (url: string) => {
    if (!editor) return
    const limpio = url.trim()
    if (!limpio) editor.chain().focus().extendMarkRange("link").unsetLink().run()
    else if (enlaceValido(limpio) || !/^[a-z]+:/i.test(limpio)) {
      const href = enlaceValido(limpio) ? limpio : `https://${limpio}`
      if (editor.state.selection.empty && !editor.isActive("link")) {
        editor.chain().focus().insertContent({ type: "text", text: limpio, marks: [{ type: "link", attrs: { href } }] }).run()
      } else editor.chain().focus().extendMarkRange("link").setLink({ href }).run()
    }
    setEnlace(null)
  }

  const boton = (icon: LucideIcon, texto: string, activo: boolean | undefined, accion: () => void, deshabilitado = false) => (
    <IconButton
      icon={icon}
      label={texto}
      size="compact"
      aria-pressed={activo}
      disabled={!editor || deshabilitado}
      onMouseDown={(e) => e.preventDefault()}
      onClick={accion}
      className="aria-pressed:bg-action-soft aria-pressed:text-action-text"
    />
  )
  const c = () => editor!.chain().focus()

  return (
    <div className={cn("flex flex-col overflow-hidden rounded-surface border border-line bg-canvas-raised focus-within:border-line-strong", className)}>
      <div role="toolbar" aria-label="Formato" className="sticky top-0 z-10 flex flex-wrap items-center gap-related border-b border-line bg-canvas-raised p-related">
        {boton(Pilcrow, "Texto", estado?.parrafo, () => c().setParagraph().run())}
        {boton(Heading2, "Título", estado?.h2, () => c().toggleHeading({ level: 2 }).run())}
        {boton(Heading3, "Subtítulo", estado?.h3, () => c().toggleHeading({ level: 3 }).run())}
        <Separador />
        {boton(Bold, "Negrita", estado?.negrita, () => c().toggleBold().run())}
        {boton(Italic, "Cursiva", estado?.cursiva, () => c().toggleItalic().run())}
        {boton(Code, "Código o tecla", estado?.codigo, () => c().toggleCode().run())}
        <Popover open={enlace !== null} onOpenChange={(abierto) => (abierto ? abrirEnlace() : setEnlace(null))}>
          <PopoverAnchor asChild>
            <span>{boton(Link2, "Enlace", estado?.enlace, abrirEnlace)}</span>
          </PopoverAnchor>
          <PopoverContent align="start" className="w-80">
            <form
              className="flex flex-col gap-related"
              onSubmit={(e) => {
                e.preventDefault()
                aplicarEnlace(enlace ?? "")
              }}
            >
              <label className="text-label" htmlFor="rte-enlace">
                Dirección del enlace
              </label>
              <Input id="rte-enlace" autoFocus value={enlace ?? ""} onChange={(e) => setEnlace(e.target.value)} placeholder="/ayuda/otra-guia o https://…" size="compact" />
              <p className="text-meta text-ink-muted">Para enlazar otra guía: /ayuda/ y su dirección.</p>
              <span className="flex justify-end gap-related">
                {estado?.enlace ? (
                  <Button type="button" variant="ghost" size="compact" onClick={() => aplicarEnlace("")}>
                    Quitar enlace
                  </Button>
                ) : null}
                <Button type="submit" size="compact">
                  Aplicar
                </Button>
              </span>
            </form>
          </PopoverContent>
        </Popover>
        <Separador />
        {boton(List, "Lista con puntos", estado?.puntos, () => c().toggleBulletList().run())}
        {boton(ListOrdered, "Pasos numerados", estado?.pasos, () => c().toggleOrderedList().run())}
        {boton(Info, "Aviso «Importante»", estado?.aviso, () => c().toggleBlockquote().run())}
        {onUploadImage ? (
          <>
            <Separador />
            <IconButton
              icon={ImagePlus}
              label="Imagen"
              size="compact"
              disabled={!editor || subiendo > 0}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => archivoRef.current?.click()}
            />
            <input
              ref={archivoRef}
              type="file"
              accept={TIPOS_DE_IMAGEN.join(",")}
              multiple
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => {
                const archivos = Array.from(e.target.files ?? [])
                e.target.value = ""
                if (editor && archivos.length) void subir(editor.view, archivos)
              }}
            />
          </>
        ) : null}
        <span className="ml-auto flex items-center gap-related">
          {subiendo > 0 ? (
            <span className="flex items-center gap-related text-meta text-ink-muted" aria-live="polite">
              <Spinner size="sm" /> Subiendo imagen…
            </span>
          ) : null}
          {boton(Undo2, "Deshacer", false, () => c().undo().run(), !estado?.deshacer)}
          {boton(Redo2, "Rehacer", false, () => c().redo().run(), !estado?.rehacer)}
        </span>
      </div>
      <EditorContent editor={editor} className={estilosDelContenido} />
    </div>
  )
}

function Separador() {
  return <span aria-hidden className="mx-related h-5 w-px bg-line" />
}

/** El texto se ve como en la ayuda: mismos tamaños, listas, aviso e imágenes. */
const estilosDelContenido = cn(
  "min-h-96 max-w-none text-reading text-ink",
  "[&_.ProseMirror]:flex [&_.ProseMirror]:min-h-96 [&_.ProseMirror]:flex-col [&_.ProseMirror]:gap-group [&_.ProseMirror]:p-group [&_.ProseMirror]:outline-none",
  "[&_h2]:pt-snug [&_h2]:text-section [&_h3]:text-label",
  "[&_strong]:font-semibold [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-4",
  "[&_code]:rounded-box [&_code]:bg-canvas-sunken [&_code]:px-related [&_code]:font-mono [&_code]:text-meta",
  "[&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-related [&_ul]:pl-group [&_ol]:flex [&_ol]:list-decimal [&_ol]:flex-col [&_ol]:gap-related [&_ol]:pl-group [&_li]:pl-related",
  "[&_blockquote]:rounded-surface [&_blockquote]:border [&_blockquote]:border-fn-info-line [&_blockquote]:bg-fn-info-canvas [&_blockquote]:p-group",
  "[&_blockquote]:before:mb-related [&_blockquote]:before:block [&_blockquote]:before:text-label [&_blockquote]:before:text-fn-info [&_blockquote]:before:content-['Importante']",
  "[&_p.is-editor-empty:first-child]:before:pointer-events-none [&_p.is-editor-empty:first-child]:before:float-left [&_p.is-editor-empty:first-child]:before:h-0 [&_p.is-editor-empty:first-child]:before:text-ink-muted [&_p.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]",
)

/* ----------------------------------------------------------------- Imágenes */

const ImagenConDescripcion = Image.extend({
  draggable: true,
  addNodeView() {
    return ReactNodeViewRenderer(VistaDeImagen)
  },
})

function VistaDeImagen({ node, updateAttributes, deleteNode, selected }: ReactNodeViewProps) {
  const src = String(node.attrs.src ?? "")
  const alt = String(node.attrs.alt ?? "")
  return (
    <NodeViewWrapper className="flex flex-col gap-related" data-drag-handle>
      <div className={cn("group relative overflow-hidden rounded-control border border-line", selected && "ring-2 ring-action")}>
        {/* Imagen del propio contenido: no pasa por la optimización de Next. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="w-full cursor-grab" draggable={false} />
        <span contentEditable={false} className="absolute top-related right-related opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <IconButton icon={Trash2} label="Quitar imagen" variant="outline" size="compact" onClick={() => deleteNode()} />
        </span>
      </div>
      <span contentEditable={false}>
        <Input
          aria-label="Descripción de la imagen"
          size="compact"
          value={alt}
          onChange={(e) => updateAttributes({ alt: e.target.value })}
          placeholder="Describí qué muestra la imagen (la leen quienes no la ven)"
          className={cn(!alt.trim() && "border-fn-caution-line")}
        />
      </span>
    </NodeViewWrapper>
  )
}
