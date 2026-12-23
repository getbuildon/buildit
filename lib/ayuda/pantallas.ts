import { parseProjectPath } from "@/lib/project/routes"

/**
 * Las pantallas a las que se puede asociar una guía (se sugiere ahí, en «Para esta pantalla»).
 * Las de la obra son su segmento en la dirección; la portada de la obra es «resumen».
 */
export const PANTALLAS_DE_AYUDA = [
  { clave: "inicio", etiqueta: "Inicio" },
  { clave: "crear-obra", etiqueta: "Crear obra" },
  { clave: "perfil", etiqueta: "Mi perfil" },
  { clave: "resumen", etiqueta: "Dashboard de la obra" },
  { clave: "configuracion", etiqueta: "Configuración" },
  { clave: "equipo", etiqueta: "Equipo" },
  { clave: "clientes", etiqueta: "Clientes" },
  { clave: "trabajo-diario", etiqueta: "Trabajo diario" },
  { clave: "certificaciones", etiqueta: "Certificaciones" },
  { clave: "portal-clientes", etiqueta: "Portal de clientes" },
  { clave: "mi-unidad", etiqueta: "Mi unidad" },
] as const

export type PantallaDeAyuda = (typeof PANTALLAS_DE_AYUDA)[number]["clave"]

const CLAVES = new Set<string>(PANTALLAS_DE_AYUDA.map((p) => p.clave))

export function etiquetaDePantalla(clave: string | null): string | null {
  return PANTALLAS_DE_AYUDA.find((p) => p.clave === clave)?.etiqueta ?? null
}

/** La pantalla en la que está la persona, según la dirección. null si no es ninguna de la lista. */
export function pantallaDe(pathname: string): PantallaDeAyuda | null {
  if (pathname === "/home" || pathname.startsWith("/home/")) return "inicio"
  if (pathname.startsWith("/projects/new")) return "crear-obra"
  if (pathname === "/perfil") return "perfil"
  const obra = parseProjectPath(pathname)
  if (obra) {
    const segmento = obra.rest.split("/")[0] ?? ""
    const clave = segmento === "" ? "resumen" : segmento
    return CLAVES.has(clave) ? (clave as PantallaDeAyuda) : null
  }
  return null
}
