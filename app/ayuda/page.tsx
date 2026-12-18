import type { Metadata } from "next"

import { CentroDeAyuda } from "@/components/ayuda/CentroDeAyuda"

export const metadata: Metadata = { title: "Centro de ayuda — BuildOn" }

export default function PaginaDeAyuda() {
  return <CentroDeAyuda vista={{ tipo: "portada" }} />
}
