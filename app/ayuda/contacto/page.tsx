import type { Metadata } from "next"

import { CentroDeAyuda } from "@/components/ayuda/CentroDeAyuda"

export const metadata: Metadata = { title: "Contacto — Centro de ayuda — BuildOn" }

export default async function ContactoDeAyudaPagina({ searchParams }: { searchParams: Promise<{ desde?: string | string[] }> }) {
  const { desde } = await searchParams
  return <CentroDeAyuda vista={{ tipo: "contacto", desde: typeof desde === "string" ? desde : null }} />
}
