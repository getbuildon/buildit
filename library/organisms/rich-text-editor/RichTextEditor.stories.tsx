import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"
import type { JSONContent } from "@tiptap/react"
import { RichTextEditor } from "./RichTextEditor"

const ejemplo: JSONContent = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Cómo cargar un avance" }] },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Entrá a " },
        { type: "text", text: "Trabajo diario", marks: [{ type: "bold" }] },
        { type: "text", text: " y tocá " },
        { type: "text", text: "Nuevo", marks: [{ type: "italic" }] },
        { type: "text", text: "." },
      ],
    },
    {
      type: "orderedList",
      content: ["Elegí la torre y el piso", "Marcá las tareas", "Guardá"].map((text) => ({ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })),
    },
    { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "Lo que guardás lo ve todo el equipo." }] }] },
    { type: "image", attrs: { src: "https://placehold.co/960x480/png", alt: "La pantalla de Trabajo diario" } },
    { type: "paragraph", content: [{ type: "text", text: "Listo." }] },
  ],
}

/** Sube «de mentira»: devuelve la imagen como dirección local. */
const subir = async (archivo: File) => {
  await new Promise((r) => setTimeout(r, 800))
  return URL.createObjectURL(archivo)
}

const meta = {
  title: "Organismos/RichTextEditor",
  component: RichTextEditor,
  parameters: { layout: "padded" },
} satisfies Meta<typeof RichTextEditor>

export default meta
type Story = StoryObj<typeof meta>

function ConJson(props: { defaultValue: JSONContent; conImagenes?: boolean }) {
  const [doc, setDoc] = useState<JSONContent>(props.defaultValue)
  return (
    <div className="flex max-w-3xl flex-col gap-group">
      <RichTextEditor label="Texto" defaultValue={props.defaultValue} onChange={setDoc} onUploadImage={props.conImagenes ? subir : undefined} placeholder="Escribí acá…" />
      <details className="text-meta text-ink-muted">
        <summary className="cursor-pointer">Documento</summary>
        <pre className="overflow-auto">{JSON.stringify(doc, null, 2)}</pre>
      </details>
    </div>
  )
}

export const ConContenido: Story = {
  args: { label: "Texto", defaultValue: ejemplo, onChange: () => {} },
  render: () => <ConJson defaultValue={ejemplo} conImagenes />,
}

export const Vacio: Story = {
  args: { label: "Texto", defaultValue: { type: "doc", content: [{ type: "paragraph" }] }, onChange: () => {} },
  render: () => <ConJson defaultValue={{ type: "doc", content: [{ type: "paragraph" }] }} conImagenes />,
}

export const SinImagenes: Story = {
  args: { label: "Texto", defaultValue: ejemplo, onChange: () => {} },
  render: () => <ConJson defaultValue={ejemplo} />,
}
