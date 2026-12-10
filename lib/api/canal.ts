"use client"

import { useEffect, useSyncExternalStore } from "react"
import { useQueryClient, type QueryClient } from "@tanstack/react-query"
import { apiDisponible, datosDelCanal } from "@/lib/api/navegador"

/**
 * Canal en vivo de la obra abierta (Durable Object del servidor de datos, src/canal.ts).
 * Solo trae avisos: «cambió trabajo». Al recibirlo, las lecturas de esa parte se marcan
 * viejas; las que están en pantalla se vuelven a pedir (con `?desde`: si ya estaban al día,
 * no viaja nada). Sin señal no se conecta y la app sigue con su copia; al volver, se
 * reconecta y pregunta qué cambió mientras tanto.
 *
 * También dice quién está editando Configuración o el Portal (presencia).
 */

export type PersonaEnLaObra = { conexion: string; userId: string; nombre: string; editando: string | null }

type Estado = { personas: PersonaEnLaObra[]; conectado: boolean }

const PING_MS = 45_000
const ESPERA_MAXIMA_MS = 30_000

class Canal {
  private ws: WebSocket | null = null
  private numero: number | null = null
  private intentos = 0
  private reintento: ReturnType<typeof setTimeout> | null = null
  private latido: ReturnType<typeof setInterval> | null = null
  private cerrado = false
  private abiertoEn = 0
  private editando: string | null = null
  estado: Estado = { personas: [], conectado: false }
  private oyentes = new Set<() => void>()

  constructor(
    readonly obraId: string,
    private readonly userId: string,
    private readonly queryClient: QueryClient,
  ) {}

  suscribir = (oyente: () => void) => {
    this.oyentes.add(oyente)
    return () => this.oyentes.delete(oyente)
  }

  private cambiarEstado(cambio: Partial<Estado>) {
    this.estado = { ...this.estado, ...cambio }
    for (const oyente of this.oyentes) oyente()
  }

  async abrir() {
    if (this.cerrado || this.ws || !navigator.onLine) return
    let datos: { url: string; token: string }
    try {
      datos = await datosDelCanal(this.obraId)
    } catch {
      this.programarReintento()
      return
    }
    if (this.cerrado || this.ws) return
    const ws = new WebSocket(datos.url, ["buildon", `bearer.${datos.token}`])
    this.ws = ws
    ws.onopen = () => {
      this.abiertoEn = Date.now()
      this.intentos = 0
      this.cambiarEstado({ conectado: true })
      ws.send(JSON.stringify(this.numero === null ? { tipo: "hola" } : { tipo: "hola", desde: this.numero }))
      if (this.editando) ws.send(JSON.stringify({ tipo: "editando", pantalla: this.editando }))
      this.latido = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send("ping"), PING_MS)
    }
    ws.onmessage = (evento) => this.recibir(evento.data)
    ws.onclose = () => {
      if (this.latido) clearInterval(this.latido)
      this.latido = null
      if (this.ws === ws) this.ws = null
      this.cambiarEstado({ conectado: false, personas: [] })
      this.programarReintento()
    }
  }

  private programarReintento() {
    if (this.cerrado || this.reintento || !navigator.onLine) return
    // 1 s, 2 s, 4 s… hasta 30 s, con algo de azar para que no vuelvan todos juntos.
    const espera = Math.min(ESPERA_MAXIMA_MS, 1000 * 2 ** this.intentos) * (0.75 + Math.random() / 2)
    this.intentos += 1
    this.reintento = setTimeout(() => {
      this.reintento = null
      void this.abrir()
    }, espera)
  }

  /** Volvió la señal o la pestaña: reconectar ya, sin esperar el reintento. */
  despertar() {
    if (this.reintento) clearTimeout(this.reintento)
    this.reintento = null
    this.intentos = 0
    void this.abrir()
  }

  /** Sin señal: se suelta la conexión (la reconexión espera a que vuelva). */
  soltar() {
    this.ws?.close()
  }

  private recibir(texto: unknown) {
    if (typeof texto !== "string" || texto === "pong") return
    let mensaje: { tipo?: string; numero?: number; cambios?: string[]; personas?: PersonaEnLaObra[] }
    try {
      mensaje = JSON.parse(texto)
    } catch {
      return
    }
    if (mensaje.tipo === "al-dia" && this.numero === null) {
      // Primera conexión: no se sabe qué pasó antes. Lo leído antes de conectar se revalida una
      // vez (solo lo que está en pantalla viaja, y con `?desde`); de ahí en más, avisa el canal.
      const desde = this.abiertoEn
      void this.queryClient.invalidateQueries({
        queryKey: ["api", this.userId, "obras", this.obraId],
        predicate: (query) => query.state.dataUpdatedAt < desde,
      })
    }
    if (mensaje.tipo === "al-dia" || mensaje.tipo === "cambio") {
      if (typeof mensaje.numero === "number") this.numero = mensaje.numero
      for (const parte of mensaje.cambios ?? []) this.refrescar(parte)
    } else if (mensaje.tipo === "presencia") {
      this.cambiarEstado({ personas: mensaje.personas ?? [] })
    }
  }

  /** Marca viejas las lecturas de esa parte de la obra; las que están en pantalla se piden de nuevo. */
  private refrescar(parte: string) {
    const queryKey =
      parte === "inicio" ? ["api", this.userId, "inicio"] : ["api", this.userId, "obras", this.obraId, parte]
    void this.queryClient.invalidateQueries({ queryKey })
  }

  avisarQueEdito(pantalla: string | null) {
    if (this.editando === pantalla) return
    this.editando = pantalla
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ tipo: "editando", pantalla }))
  }

  cerrar() {
    this.cerrado = true
    if (this.reintento) clearTimeout(this.reintento)
    if (this.latido) clearInterval(this.latido)
    this.ws?.close(1000)
    this.ws = null
  }
}

/* ------------------------------------------------------------------ Uno por obra abierta */

let actual: Canal | null = null
const oyentesDelActual = new Set<() => void>()

function suscribirAlActual(oyente: () => void) {
  oyentesDelActual.add(oyente)
  const desuscribir = actual?.suscribir(oyente)
  return () => {
    oyentesDelActual.delete(oyente)
    desuscribir?.()
  }
}

const SIN_ESTADO: Estado = { personas: [], conectado: false }

/** Abre el canal de la obra mientras la obra está abierta. Va una vez, en el marco de la obra. */
export function useCanalDeObra(obraId: string, userId: string, activo: boolean) {
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!activo || !obraId || !userId || !apiDisponible() || typeof WebSocket === "undefined") return
    const canal = new Canal(obraId, userId, queryClient)
    actual = canal
    for (const oyente of oyentesDelActual) {
      canal.suscribir(oyente)
      oyente()
    }
    void canal.abrir()
    const alVolverLaSenal = () => canal.despertar()
    const alPerderLaSenal = () => canal.soltar()
    const alVolverALaPestana = () => {
      if (document.visibilityState === "visible") canal.despertar()
    }
    window.addEventListener("online", alVolverLaSenal)
    window.addEventListener("offline", alPerderLaSenal)
    document.addEventListener("visibilitychange", alVolverALaPestana)
    return () => {
      window.removeEventListener("online", alVolverLaSenal)
      window.removeEventListener("offline", alPerderLaSenal)
      document.removeEventListener("visibilitychange", alVolverALaPestana)
      canal.cerrar()
      if (actual === canal) actual = null
      for (const oyente of oyentesDelActual) oyente()
    }
  }, [obraId, userId, activo, queryClient])
}

/**
 * Las otras personas que tienen cambios sin guardar en esa pantalla de la obra abierta, y
 * avisa al canal si esta persona también (`sucio`). Sin canal (sin señal, producción hoy):
 * lista vacía.
 */
export function useOtrosEditando(pantalla: "configuracion" | "portal", userId: string, sucio: boolean): string[] {
  const estado = useSyncExternalStore(
    suscribirAlActual,
    () => actual?.estado ?? SIN_ESTADO,
    () => SIN_ESTADO,
  )
  useEffect(() => {
    actual?.avisarQueEdito(sucio ? pantalla : null)
  }, [pantalla, sucio, estado.conectado])
  useEffect(
    () => () => {
      actual?.avisarQueEdito(null)
    },
    [],
  )
  const nombres = estado.personas
    .filter((p) => p.editando === pantalla && p.userId !== userId)
    .map((p) => p.nombre || "Otra persona")
  return [...new Set(nombres)]
}

/**
 * ¿Esta lectura está cubierta por el canal en vivo? Mientras el canal de su obra está
 * conectado, cualquier cambio llega como aviso: lo descargado vale sin límite y navegar no
 * pide nada. Si el canal se corta, vuelve a valer el tiempo de cada lectura (FRESCO_MS).
 */
export function cubiertaPorElCanal(clave: readonly unknown[]): boolean {
  return Boolean(
    actual?.estado.conectado &&
      clave[0] === "api" &&
      clave[2] === "obras" &&
      clave[3] === actual.obraId &&
      // El detalle de un avance trae enlaces de fotos que vencen: sigue con su tiempo.
      clave[4] !== "avances",
  )
}

/** Tiempo de frescura de una lectura: sin límite si la cubre el canal, si no el de siempre. */
export function frescuraCon(clave: readonly unknown[], frescoMs: number): () => number {
  return () => (cubiertaPorElCanal(clave) ? Number.POSITIVE_INFINITY : frescoMs)
}

/** «Ana», «Ana y Pedro», «Ana, Pedro y 2 más». */
export function nombresJuntos(nombres: string[]): string {
  if (nombres.length <= 1) return nombres[0] ?? ""
  if (nombres.length === 2) return `${nombres[0]} y ${nombres[1]}`
  return `${nombres[0]}, ${nombres[1]} y ${nombres.length - 2} más`
}
