import type { Meta, StoryObj } from "@storybook/react-vite"
import { DocExamples, DocRules, DocSection, FoundationDoc } from "../../foundations/docs/FoundationDoc"
import { LogoMark } from "./LogoMark"

const svg = (viewBox: string, body: string) => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`)

const ejemplos = [
  { name: "Ancho, transparente", src: svg("0 0 600 160", '<text x="10" y="115" font-size="110" font-family="sans-serif" font-weight="bold" fill="#222">ARAUJO</text>') },
  { name: "Ancho, fondo blanco y márgenes", src: svg("0 0 800 300", '<rect width="800" height="300" fill="#fff"/><text x="150" y="190" font-size="120" font-family="serif" font-weight="bold" fill="#0a4f8c">Barros</text>') },
  { name: "Sobre color liso", src: svg("0 0 400 400", '<rect width="400" height="400" fill="#1e7a4c"/><text x="60" y="270" font-size="200" font-family="sans-serif" font-weight="bold" fill="#fff">GA</text>') },
  { name: "Alto", src: svg("0 0 150 500", '<circle cx="75" cy="120" r="60" fill="#c0392b"/><rect x="30" y="220" width="90" height="260" fill="#c0392b"/>') },
  { name: "Claro, transparente", src: svg("0 0 500 200", '<text x="20" y="150" font-size="120" font-family="sans-serif" font-weight="bold" fill="#fff">NUBE</text>') },
  {
    name: "Foto",
    src: svg("0 0 500 480", '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f39c12"/><stop offset="1" stop-color="#8e44ad"/></linearGradient></defs><rect width="500" height="480" fill="url(#g)"/><circle cx="250" cy="240" r="120" fill="#fff8"/>'),
  },
  { name: "Sin logo", src: null },
] as const

const rules = [
  { title: "Entero, nunca cortado", body: "Un logo ancho o alto va completo, con aire parejo. Solo una foto casi cuadrada llena el recuadro." },
  { title: "Sin márgenes de más", body: "Se le sacan los márgenes vacíos que traiga la imagen, así un logo chico en una imagen grande se ve del tamaño justo." },
  { title: "El fondo del propio logo", body: "Si el logo viene sobre un color liso, el recuadro sigue ese color. Si es transparente, va sobre blanco; si además es claro, sobre oscuro." },
  { title: "Tres tamaños", body: "sm 36 (menús), md 48 (card de obra), lg 64 (Información de la empresa). Sin imagen o si no carga: el edificio sobre naranja." },
] as const

function LogoMarkDoc() {
  return (
    <FoundationDoc kicker="Átomos" title="LogoMark" lede="El logo de una empresa en un cuadrado, prolijo con cualquier imagen que suban.">
      <DocSection title="Variantes">
        <DocExamples
          items={ejemplos.map(({ name, src }) => ({
            name,
            node: (
              <>
                <LogoMark src={src} size="sm" />
                <LogoMark src={src} size="md" />
                <LogoMark src={src} size="lg" />
              </>
            ),
          }))}
        />
      </DocSection>
      <DocSection title="Reglas">
        <DocRules rules={rules} />
      </DocSection>
    </FoundationDoc>
  )
}

const meta = { title: "Átomos/LogoMark" } satisfies Meta

export default meta

export const Variantes: StoryObj = { render: () => <LogoMarkDoc /> }
