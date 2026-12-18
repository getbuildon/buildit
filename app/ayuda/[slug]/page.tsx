import type { Metadata } from "next"

import { CentroDeAyuda } from "@/components/ayuda/CentroDeAyuda"

export const metadata: Metadata = { title: "Centro de ayuda — BuildOn" }

export default async function GuiaDeAyudaPagina({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return <CentroDeAyuda vista={{ tipo: "guia", slug }} />
}
