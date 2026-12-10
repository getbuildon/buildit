"use client"

import { createClient } from "@/utils/supabase/client"

/**
 * Cliente del servidor de datos (Worker de Cloudflare, repo getbuildon/buildon-api).
 * Las lecturas y escrituras con sesión van directo ahí con el token de la persona;
 * el Worker lee la base con ese token, así que aplica la RLS por rol.
 *
 * La dirección sale de NEXT_PUBLIC_API_URL. Si no está definida (hoy: producción),
 * `apiDisponible()` da false y cada pantalla sigue con su camino anterior.
 */
const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "")

/** Cuánto se espera una respuesta antes de darla por perdida. */
const CORTE_MS = 12_000

export function apiDisponible(): boolean {
  return API_URL.length > 0
}

/** Dirección del canal en vivo de una obra (WebSocket) y el token para abrirlo. */
export async function datosDelCanal(obraId: string): Promise<{ url: string; token: string }> {
  const token = await tokenDeLaSesion()
  const url = `${API_URL.replace(/^http/, "ws")}/obras/${encodeURIComponent(obraId)}/canal`
  return { url, token }
}

export class ErrorDeApi extends Error {
  constructor(
    /** 0 = no hubo respuesta (sin señal, corte por tiempo). */
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = "ErrorDeApi"
  }

  /** No llegó al servidor o el servidor no pudo: vale la copia del dispositivo y reintentar. */
  get esDeRed(): boolean {
    return this.status === 0 || this.status >= 500
  }
}

/** La cuenta ya no existe: cerrar la sesión (import tardío para no cruzar módulos). */
function avisarCuentaEliminada() {
  void import("@/lib/auth/cuentaEliminada").then((m) => m.salirPorCuentaEliminada())
}

const SIN_SENAL = new ErrorDeApi(0, "red", "No pudimos conectarnos. Revisá tu conexión.")

/**
 * Cuántas veces se reintenta solo una lectura que falló. Lo que no se arregla solo (sesión,
 * permisos, no existe) no se reintenta. Lo de red sí, hasta `maximo` veces: un corte corto,
 * la red que recién vuelve o el servidor que tarda en responder. Si el dispositivo está sin
 * señal no se insiste: queda la copia guardada y se vuelve a probar al reconectarse.
 */
export function reintentarLectura(intentos: number, error: ErrorDeApi, maximo = 2): boolean {
  if (!error.esDeRed) return false
  if (error.status === 0 && typeof navigator !== "undefined" && navigator.onLine === false) return false
  return intentos < maximo
}

async function tokenDeLaSesion(): Promise<string> {
  // Sin señal no se puede renovar el token y supabase reintenta ~30 s: se corta acá.
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw SIN_SENAL
  // getSession lee la sesión guardada (y la renueva si venció): no viaja si no hace falta.
  const resultado = await Promise.race([
    createClient().auth.getSession(),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 8_000)),
  ])
  if (!resultado) throw SIN_SENAL
  const token = resultado.data.session?.access_token
  if (token) return token
  if (resultado.error?.name === "AuthRetryableFetchError") throw SIN_SENAL
  throw new ErrorDeApi(401, "sin_sesion", "Tu sesión venció. Volvé a iniciar sesión.")
}

export async function pedirALaApi<T>(
  ruta: string,
  opciones: {
    signal?: AbortSignal
    /**
     * Versión que ya se tiene: si no cambió, el servidor contesta «sin cambios». Va en un
     * encabezado (no en la dirección) para que la dirección sea siempre la misma y el navegador
     * reuse el permiso de CORS 2 h en vez de pedirlo de nuevo por cada versión.
     */
    desde?: string
  } = {},
): Promise<T> {
  if (!apiDisponible()) throw new ErrorDeApi(0, "sin_api", "El servidor de datos no está configurado.")
  const corte = new AbortController()
  const reloj = setTimeout(() => corte.abort(), CORTE_MS)
  const alCancelar = () => corte.abort()
  opciones.signal?.addEventListener("abort", alCancelar)

  let respuesta: Response
  try {
    const token = await tokenDeLaSesion()
    respuesta = await fetch(`${API_URL}${ruta}`, {
      headers: {
        authorization: `Bearer ${token}`,
        ...(opciones.desde ? { "x-buildon-desde": encodeURIComponent(opciones.desde) } : {}),
      },
      signal: corte.signal,
      cache: "no-store",
    })
  } catch (error) {
    if (error instanceof ErrorDeApi) throw error
    throw SIN_SENAL
  } finally {
    clearTimeout(reloj)
    opciones.signal?.removeEventListener("abort", alCancelar)
  }

  const cuerpo = (await respuesta.json().catch(() => null)) as
    | (T & { code?: string; message?: string })
    | null
  if (!respuesta.ok) {
    if (cuerpo?.code === "cuenta_eliminada") avisarCuentaEliminada()
    throw new ErrorDeApi(
      respuesta.status,
      cuerpo?.code ?? "error",
      cuerpo?.message ?? "Algo salió mal. Probá de nuevo.",
    )
  }
  if (cuerpo == null) throw new ErrorDeApi(502, "respuesta", "Algo salió mal. Probá de nuevo.")
  return cuerpo
}

/** Una escritura puede tardar más (fotos, muchas filas): se espera más antes de cortar. */
const CORTE_DE_ESCRITURA_MS = 30_000

/**
 * POST al servidor de datos. Las escrituras de la app llevan ids propios: si se corta y se
 * repite, el servidor no duplica. Sin respuesta: ErrorDeApi con status 0 (reintentar luego).
 */
export async function enviarALaApi<T>(ruta: string, cuerpo: unknown): Promise<T> {
  if (!apiDisponible()) throw new ErrorDeApi(0, "sin_api", "El servidor de datos no está configurado.")
  const corte = new AbortController()
  const reloj = setTimeout(() => corte.abort(), CORTE_DE_ESCRITURA_MS)
  let respuesta: Response
  try {
    const token = await tokenDeLaSesion()
    respuesta = await fetch(`${API_URL}${ruta}`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(cuerpo),
      signal: corte.signal,
      cache: "no-store",
    })
  } catch (error) {
    if (error instanceof ErrorDeApi) throw error
    throw SIN_SENAL
  } finally {
    clearTimeout(reloj)
  }
  const datos = (await respuesta.json().catch(() => null)) as (T & { code?: string; message?: string }) | null
  if (!respuesta.ok) {
    if (datos?.code === "cuenta_eliminada") avisarCuentaEliminada()
    throw new ErrorDeApi(respuesta.status, datos?.code ?? "error", datos?.message ?? "Algo salió mal. Probá de nuevo.")
  }
  if (datos == null) throw new ErrorDeApi(502, "respuesta", "Algo salió mal. Probá de nuevo.")
  return datos
}
