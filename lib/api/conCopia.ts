"use client"

import { guardarCopia, leerCopia } from "@/lib/api/disco"
import { ErrorDeApi } from "@/lib/api/navegador"
import { sesionRecordada } from "@/lib/auth/sesionRecordada"

/**
 * Lee del servidor de datos y guarda la copia en el dispositivo; sin señal (o si el
 * servidor no responde) devuelve lo último guardado. Para las pantallas que leen en un
 * efecto (Mi Perfil, Empresa) en lugar de con useLectura.
 */
export async function conCopia<T>(clave: string, leer: () => Promise<T>): Promise<T> {
  const userId = sesionRecordada()?.id ?? ""
  try {
    const datos = await leer()
    if (userId) void guardarCopia(userId, clave, "local", datos)
    return datos
  } catch (error) {
    const deRed = error instanceof ErrorDeApi && error.esDeRed
    if (deRed && userId) {
      const copia = await leerCopia<T>(userId, clave)
      if (copia) return copia.datos
    }
    throw error
  }
}

/** Un error del servidor de datos como lo devuelven las server actions: { ok: false, error }. */
export function comoResultado(error: unknown): { ok: false; error: string } {
  if (error instanceof ErrorDeApi) {
    return { ok: false, error: error.status === 0 ? "Sin conexión. Probá de nuevo cuando tengas señal." : error.message }
  }
  return { ok: false, error: "Algo salió mal. Probá de nuevo." }
}
