"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { enTienda } from "@/lib/api/disco"

/**
 * Borradores: lo que alguien está editando y todavía no guardó (Configuración, Portal de
 * clientes, Cargar avance). Se guarda solo en el dispositivo, sin red, mientras se edita; así no se pierde al
 * ir a otra pantalla, cerrar la pestaña o quedarse sin batería. Al guardar o descartar se borra.
 *
 * - Un borrador por persona, obra y pantalla. Va en la tienda de copias de lib/api/disco.ts con
 *   su propia clave, así que también se borra al cerrar sesión (dispositivo compartido).
 * - Las imágenes elegidas y no subidas viajan como Blob (IndexedDB las guarda tal cual); la vista
 *   previa (blob:) no sobrevive a una recarga, así que se rearma al recuperar.
 * - Una copia en memoria hace que volver a la pantalla sin recargar lo encuentre al instante,
 *   aunque el disco todavía no terminó de escribir.
 * - `version`: de qué versión partió la edición (lib/projects/versionDeObra.ts). Si la de la base
 *   cambió, otra persona guardó mientras tanto.
 */

export type PantallaConBorrador = "configuracion" | "portal" | "avance"

export type Borrador<T> = {
  valor: T
  version?: number
  /** Cuándo se tocó por última vez (hora del dispositivo). */
  editado: number
}

/** Lo recuperado al entrar, con el «hace cuánto» ya calculado para el aviso. */
export type Recuperado<T> = Borrador<T> & { hace: string }

const ESPERA_MS = 600

const claveDe = (userId: string, pantalla: PantallaConBorrador, obra: string) => `${userId}|borrador:${pantalla}:${obra}`

const enMemoria = new Map<string, Borrador<unknown> | null>()

/* ------------------------------------------------------------------ Qué obras tienen borradores (para el menú) */

const INDICE = "buildon:borradores"
const oyentes = new Set<() => void>()
let indiceCache: string | null = null

function leerIndice(): string[] {
  if (typeof localStorage === "undefined") return []
  try {
    const crudo = localStorage.getItem(INDICE)
    return crudo ? (JSON.parse(crudo) as string[]) : []
  } catch {
    return []
  }
}

function marcarEnIndice(clave: string, hay: boolean) {
  const actual = leerIndice()
  const tiene = actual.includes(clave)
  if (tiene === hay) return
  const nuevo = hay ? [...actual, clave] : actual.filter((c) => c !== clave)
  try {
    localStorage.setItem(INDICE, JSON.stringify(nuevo))
  } catch {
    /* sin almacenamiento: el menú no muestra el punto */
  }
  indiceCache = null
  for (const oyente of oyentes) oyente()
}

function suscribirIndice(oyente: () => void) {
  oyentes.add(oyente)
  const alCambiarEnOtraPestana = (e: StorageEvent) => {
    if (e.key === INDICE) {
      indiceCache = null
      oyente()
    }
  }
  window.addEventListener("storage", alCambiarEnOtraPestana)
  return () => {
    oyentes.delete(oyente)
    window.removeEventListener("storage", alCambiarEnOtraPestana)
  }
}

function fotoDelIndice(): string {
  if (indiceCache === null) indiceCache = JSON.stringify(leerIndice())
  return indiceCache
}

/** Si la persona tiene cambios sin guardar en esa pantalla de la obra (el punto del menú). */
export function useHayBorrador(userId: string, pantalla: PantallaConBorrador, obra: string): boolean {
  const indice = useSyncExternalStore(suscribirIndice, fotoDelIndice, () => "[]")
  return userId !== "" && (JSON.parse(indice) as string[]).includes(claveDe(userId, pantalla, obra))
}

/* ------------------------------------------------------------------ Disco */

async function leer<T>(clave: string): Promise<Borrador<T> | null> {
  if (enMemoria.has(clave)) return enMemoria.get(clave) as Borrador<T> | null
  try {
    const valor = await enTienda<Borrador<T> | undefined>("readonly", (t) => t.get(clave))
    return valor && typeof valor.editado === "number" ? valor : null
  } catch {
    return null
  }
}

function escribir<T>(clave: string, borrador: Borrador<T> | null) {
  enMemoria.set(clave, borrador as Borrador<unknown> | null)
  marcarEnIndice(clave, borrador !== null)
  const trabajo = borrador
    ? enTienda("readwrite", (t) => t.put(borrador, clave))
    : enTienda("readwrite", (t) => t.delete(clave))
  void trabajo.catch(() => {
    /* sin disco: queda la copia en memoria mientras la pestaña siga abierta */
  })
}

/** Las vistas previas `blob:` mueren con la pestaña: se rearman desde el archivo guardado. */
function revivirVistasPrevias<T>(valor: T): T {
  if (Array.isArray(valor)) return valor.map(revivirVistasPrevias) as T
  if (!valor || typeof valor !== "object" || valor instanceof Blob) return valor
  const objeto = valor as Record<string, unknown>
  const copia: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(objeto)) copia[k] = revivirVistasPrevias(v)
  if (objeto.file instanceof Blob && typeof objeto.previewUrl === "string") {
    copia.previewUrl = URL.createObjectURL(objeto.file)
  }
  return copia as T
}

/* ------------------------------------------------------------------ Hook */

/**
 * Guarda `valor` en el dispositivo mientras `sucio` (con una espera corta, y al salir de la
 * pantalla o esconder la pestaña sin esperar) y lo borra cuando deja de estarlo. Al montar
 * busca un borrador anterior y, si hay, llama a `alRecuperar` una sola vez.
 * Devuelve el borrador recuperado (para avisar «tenés cambios sin guardar de hace…»).
 */
export function useBorrador<T>({
  userId,
  pantalla,
  obra,
  valor,
  sucio,
  obtenerVersion,
  alRecuperar,
}: {
  userId: string
  pantalla: PantallaConBorrador
  obra: string
  valor: T
  sucio: boolean
  /** La versión de la que parte la edición en este momento (cambia después de cada guardado). */
  obtenerVersion: () => number | undefined
  alRecuperar: (borrador: Borrador<T>) => void
}): { recuperado: Recuperado<T> | null; listo: boolean; olvidar: () => void } {
  const clave = userId ? claveDe(userId, pantalla, obra) : null
  const [recuperado, setRecuperado] = useState<Recuperado<T> | null>(null)
  const [listo, setListo] = useState(false)

  const alRecuperarRef = useRef(alRecuperar)
  const obtenerVersionRef = useRef(obtenerVersion)
  useEffect(() => {
    alRecuperarRef.current = alRecuperar
    obtenerVersionRef.current = obtenerVersion
  })

  // Al entrar: ¿había algo sin guardar?
  useEffect(() => {
    if (!clave) return
    let vigente = true
    void leer<T>(clave).then((borrador) => {
      if (!vigente) return
      if (borrador) {
        const vivo = { ...borrador, valor: revivirVistasPrevias(borrador.valor) }
        setRecuperado({ ...vivo, hace: haceCuanto(vivo.editado, Date.now()) })
        alRecuperarRef.current(vivo)
      }
      setListo(true)
    })
    return () => {
      vigente = false
    }
  }, [clave])

  // Lo último para escribir: la espera y la salida lo leen de acá.
  const pendiente = useRef<Borrador<T> | null | undefined>(undefined)
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Después de olvidar (por ejemplo, «Ver lo último»), esta pantalla ya no escribe nada.
  const olvidado = useRef(false)
  const volcar = useRef(() => {})
  useEffect(() => {
    volcar.current = () => {
      if (temporizador.current) clearTimeout(temporizador.current)
      temporizador.current = null
      if (clave && !olvidado.current && pendiente.current !== undefined) escribir(clave, pendiente.current)
      pendiente.current = undefined
    }
  }, [clave])

  // Mientras se edita: con espera, para no escribir en cada tecla.
  useEffect(() => {
    if (!clave || !listo) return
    pendiente.current = sucio ? { valor, version: obtenerVersionRef.current(), editado: Date.now() } : null
    if (!sucio) {
      // Guardado o descartado: se borra enseguida (y deja de verse el aviso).
      volcar.current()
      return
    }
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => volcar.current(), ESPERA_MS)
  }, [clave, listo, sucio, valor])

  // Al ir a otra pantalla, esconder la pestaña o cerrarla: se escribe sin esperar.
  useEffect(() => {
    const alEsconder = () => {
      if (document.visibilityState === "hidden") volcar.current()
    }
    const alSalir = () => volcar.current()
    document.addEventListener("visibilitychange", alEsconder)
    window.addEventListener("pagehide", alSalir)
    const salida = volcar
    return () => {
      document.removeEventListener("visibilitychange", alEsconder)
      window.removeEventListener("pagehide", alSalir)
      salida.current()
    }
  }, [])

  const olvidar = () => {
    olvidado.current = true
    if (temporizador.current) clearTimeout(temporizador.current)
    pendiente.current = undefined
    if (clave) escribir(clave, null)
    setRecuperado(null)
  }

  // Guardado o descartado: el aviso de «cambios sin guardar» ya no corresponde (ni vuelve si se
  // edita de nuevo). Se ajusta durante el render, como recomienda React.
  if (listo && !sucio && recuperado) setRecuperado(null)

  return { recuperado: sucio ? recuperado : null, listo, olvidar }
}

/** «hace 15 minutos», para el aviso del borrador. */
export function haceCuanto(desde: number, ahora: number): string {
  const minutos = Math.round((ahora - desde) / 60_000)
  if (minutos < 1) return "recién"
  if (minutos < 60) return `hace ${minutos} ${minutos === 1 ? "minuto" : "minutos"}`
  const horas = Math.round(minutos / 60)
  if (horas < 24) return `hace ${horas} ${horas === 1 ? "hora" : "horas"}`
  const dias = Math.round(horas / 24)
  return `hace ${dias} ${dias === 1 ? "día" : "días"}`
}
