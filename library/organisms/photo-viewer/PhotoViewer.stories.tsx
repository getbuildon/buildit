import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { Button } from "../../atoms/button/Button"
import { DocRules, DocSection, FoundationDoc } from "../../foundations/docs/FoundationDoc"
import { PhotoViewer, type ViewerPhoto } from "./PhotoViewer"

const dibujo = (color: string, ancho: number, alto: number) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ancho} ${alto}"><rect width="100%" height="100%" fill="${color}"/><path d="M0 ${alto} L${ancho / 2} ${alto / 3} L${ancho} ${alto} Z" fill="white" opacity=".35"/></svg>`)}`

const fotos: ViewerPhoto[] = [
  { id: "1", src: dibujo("steelblue", 1600, 1200), alt: "Foto apaisada" },
  { id: "2", src: dibujo("sienna", 1200, 1600), alt: "Foto vertical" },
  { id: "3", src: dibujo("seagreen", 1600, 900), alt: "Foto panorámica" },
]

function Ejemplo({ photos, children }: { photos: ViewerPhoto[]; children: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {children}
      </Button>
      <PhotoViewer open={open} onOpenChange={setOpen} photos={photos} title="Fotografías del avance" description="104 • Unidad 14" />
    </>
  )
}

const rules = [
  { title: "Manda la foto", body: "Pantalla completa y fondo oscuro en los dos modos." },
  { title: "Pasar de foto", body: "Flechas, teclado, miniaturas o deslizando. Con una sola no aparece nada de eso." },
  { title: "Ampliar", body: "Un clic amplía en ese punto; otro muestra la foto entera." },
  { title: "Si una falla", body: "Lo dice en su lugar y avisa con onPhotoError, para pedir un enlace nuevo." },
] as const

function PhotoViewerDoc() {
  return (
    <FoundationDoc kicker="Organismos" title="PhotoViewer" lede="Para mirar fotos en grande.">
      <DocSection title="Ejemplos">
        <div className="flex flex-wrap gap-snug">
          <Ejemplo photos={fotos}>Varias fotos</Ejemplo>
          <Ejemplo photos={fotos.slice(0, 1)}>Una foto</Ejemplo>
          <Ejemplo photos={[{ id: "x", src: "/no-existe.jpg", alt: "Foto que falta" }, ...fotos]}>Una que no carga</Ejemplo>
        </div>
      </DocSection>
      <DocSection title="Reglas">
        <DocRules rules={rules} />
      </DocSection>
    </FoundationDoc>
  )
}

const meta = { title: "Organismos/PhotoViewer", parameters: { layout: "fullscreen" } } satisfies Meta

export default meta

export const Ejemplos: StoryObj = { render: () => <PhotoViewerDoc /> }
