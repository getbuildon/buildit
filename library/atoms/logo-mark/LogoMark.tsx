import { Building2 } from "lucide-react"
import { useEffect, useState, useSyncExternalStore } from "react"
import { cn } from "../../lib/cn"
import { Icon } from "../icon/Icon"

/* ------------------------------------------------------------------------------------
 * El logo de una empresa en un recuadro cuadrado, para cualquier imagen que suban.
 *
 * Antes de mostrarla se mira la imagen (en un canvas, una sola vez por dirección):
 * - foto o imagen que llena todo, casi cuadrada → llena el recuadro (se recorta un poco);
 * - logo sobre un fondo liso → se le sacan los márgenes y va entero, con aire parejo,
 *   sobre ese mismo color de fondo (el recuadro "continúa" el fondo del logo);
 * - logo con fondo transparente → se le sacan los márgenes y va entero sobre blanco, o
 *   sobre oscuro si el logo es claro (un logo blanco sobre blanco no se vería);
 * - foto muy ancha o muy alta → entera, sobre el color de sus bordes.
 * Si el canvas no puede leer la imagen (el servidor no la comparte), va entera sobre
 * blanco con aire, que es lo que menos falla.
 * ---------------------------------------------------------------------------------- */

export const logoMarkSizes = ["sm", "md", "lg"] as const
export type LogoMarkSize = (typeof logoMarkSizes)[number]

const sizeClass: Record<LogoMarkSize, string> = {
  sm: "size-9 rounded-control",
  md: "size-12 rounded-mark",
  lg: "size-16 rounded-control",
}

const iconSize = { sm: "md", md: "lg", lg: "lg" } as const

/**
 * Cuánto del recuadro ocupa un logo que va entero. Uno cuadrado, el 72% (aire parejo de
 * 14% por lado, ~7 px en el de 48); uno muy ancho o muy alto, hasta el 86% de su lado
 * largo, para que no quede diminuto.
 */
function area(proporcion: number) {
  const larga = Math.max(proporcion, 1 / proporcion) // 1 cuadrado, 4 cuatro veces más ancho
  const lado = Math.min(86, 72 + (larga - 1) * 7)
  return proporcion >= 1 ? { width: `${lado}%`, height: `${lado / proporcion}%` } : { height: `${lado}%`, width: `${lado * proporcion}%` }
}

type Vista =
  | { modo: "cubrir"; src: string }
  | { modo: "contener"; src: string; fondo: string; claro: boolean; proporcion: number }
  | { modo: "rota" }

/* -------------------------------------------------------------- Lectura de la imagen */

const LADO_MAXIMO = 768 // lado más largo con que se lee la imagen (y se recorta)
const TOLERANCIA = 28 // diferencia por canal para que dos colores cuenten como iguales
const ALFA_VISIBLE = 24 // desde qué opacidad un pixel es parte del logo
const BLANCO = "#ffffff"
const OSCURO = "#1c1b1a"

const vistas = new Map<string, Vista>()
const pendientes = new Map<string, Promise<Vista>>()
const oyentes = new Set<() => void>()

function suscribir(oyente: () => void) {
  oyentes.add(oyente)
  return () => oyentes.delete(oyente)
}

function cargar(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    // Para poder leer los pixeles de una imagen de otro dominio (el almacenamiento).
    if (!src.startsWith("data:") && !src.startsWith("blob:")) img.crossOrigin = "anonymous"
    img.decoding = "async"
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error("No se pudo cargar el logo"))
    img.src = src
  })
}

function luminancia(r: number, g: number, b: number) {
  const canal = (c: number) => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b)
}

const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`

function mediana(valores: number[]) {
  const orden = [...valores].sort((a, b) => a - b)
  return orden[Math.floor(orden.length / 2)] ?? 0
}

function recortar(base: HTMLCanvasElement, x: number, y: number, w: number, h: number): string {
  const salida = document.createElement("canvas")
  salida.width = w
  salida.height = h
  salida.getContext("2d")!.drawImage(base, x, y, w, h, 0, 0, w, h)
  return salida.toDataURL("image/png")
}

async function analizar(src: string): Promise<Vista> {
  const img = await cargar(src)

  // Los SVG sin tamaño propio llegan con 0×0: se dibujan a 512.
  const nw = img.naturalWidth || 512
  const nh = img.naturalHeight || 512
  const esSvg = /\.svg(\?|#|$)/i.test(src) || src.startsWith("data:image/svg")
  const escala = esSvg ? LADO_MAXIMO / Math.max(nw, nh) : Math.min(1, LADO_MAXIMO / Math.max(nw, nh))
  const w = Math.max(1, Math.round(nw * escala))
  const h = Math.max(1, Math.round(nh * escala))

  const base = document.createElement("canvas")
  base.width = w
  base.height = h
  const ctx = base.getContext("2d", { willReadFrequently: true })!
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(img, 0, 0, w, h)
  const datos = ctx.getImageData(0, 0, w, h).data // falla si el servidor no comparte la imagen

  // 1. Los bordes: ¿transparentes, de un color liso o variados (foto)?
  const borde: number[] = []
  const paso = Math.max(1, Math.floor(Math.max(w, h) / 200))
  for (let x = 0; x < w; x += paso) borde.push(x, (h - 1) * w + x)
  for (let y = 0; y < h; y += paso) borde.push(y * w, y * w + w - 1)

  const transparentes = borde.filter((i) => datos[i * 4 + 3] < 250).length
  const transparente = transparentes / borde.length > 0.1

  const opacos = borde.filter((i) => datos[i * 4 + 3] >= 250)
  const fondo = [0, 1, 2].map((c) => mediana(opacos.map((i) => datos[i * 4 + c])))
  const parecido = (i: number) =>
    Math.abs(datos[i * 4] - fondo[0]) <= TOLERANCIA &&
    Math.abs(datos[i * 4 + 1] - fondo[1]) <= TOLERANCIA &&
    Math.abs(datos[i * 4 + 2] - fondo[2]) <= TOLERANCIA
  const liso = !transparente && opacos.filter(parecido).length / opacos.length >= 0.9

  // 2. Foto o imagen que llena todo: sin márgenes que sacar.
  if (!transparente && !liso) {
    const proporcion = w / h
    if (proporcion >= 0.7 && proporcion <= 1 / 0.7) return { modo: "cubrir", src }
    return {
      modo: "contener",
      src,
      fondo: hex(fondo[0], fondo[1], fondo[2]),
      claro: luminancia(fondo[0], fondo[1], fondo[2]) > 0.8,
      proporcion,
    }
  }

  // 3. Dónde está el logo de verdad (sin el fondo ni los márgenes).
  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  let suma = 0
  let peso = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const a = datos[i * 4 + 3]
      if (a < ALFA_VISIBLE) continue
      if (liso && parecido(i)) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      if (transparente) {
        suma += luminancia(datos[i * 4], datos[i * 4 + 1], datos[i * 4 + 2]) * a
        peso += a
      }
    }
  }

  const color = transparente
    ? peso > 0 && suma / peso > 0.75
      ? OSCURO // logo claro sobre transparente: va sobre oscuro
      : BLANCO
    : hex(fondo[0], fondo[1], fondo[2])
  const claro = color === BLANCO || (!transparente && luminancia(fondo[0], fondo[1], fondo[2]) > 0.8)

  if (x1 < 0) return { modo: "contener", src, fondo: color, claro, proporcion: w / h } // imagen vacía: tal cual

  // Un pixel de margen para no comerse el borde suavizado del logo.
  x0 = Math.max(0, x0 - 1)
  y0 = Math.max(0, y0 - 1)
  x1 = Math.min(w - 1, x1 + 1)
  y1 = Math.min(h - 1, y1 + 1)
  const sinRecorte = x0 === 0 && y0 === 0 && x1 === w - 1 && y1 === h - 1
  const recortada = sinRecorte && !esSvg ? src : recortar(base, x0, y0, x1 - x0 + 1, y1 - y0 + 1)

  return { modo: "contener", src: recortada, fondo: color, claro, proporcion: (x1 - x0 + 1) / (y1 - y0 + 1) }
}

/**
 * Si no se pudo leer: o la imagen no existe (va el edificio), o el servidor no deja leer
 * sus pixeles; en ese caso va entera sobre blanco, que es lo que menos falla.
 */
function sinLeer(src: string): Promise<Vista> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () =>
      resolve({ modo: "contener", src, fondo: BLANCO, claro: true, proporcion: (img.naturalWidth || 1) / (img.naturalHeight || 1) })
    img.onerror = () => resolve({ modo: "rota" })
    img.src = src
  })
}

/** Lee la imagen una sola vez por dirección y avisa a todos los recuadros que la usan. */
function leer(src: string) {
  if (pendientes.has(src)) return
  pendientes.set(
    src,
    analizar(src)
      .catch(() => sinLeer(src))
      .then((vista) => {
        vistas.set(src, vista)
        oyentes.forEach((oyente) => oyente())
        return vista
      }),
  )
}

/* -------------------------------------------------------------------------- Pieza */

export type LogoMarkProps = {
  /** La imagen subida. Sin imagen (o si no carga): el edificio sobre naranja. */
  src?: string | null
  /** Texto alternativo. Vacío si el nombre ya está escrito al lado. */
  alt?: string
  /** sm 36, md 48, lg 64. */
  size?: LogoMarkSize
  className?: string
}

/** El logo de una empresa en un cuadrado, entero y prolijo sea cual sea la imagen. */
export function LogoMark({ src, alt = "", size = "md", className }: LogoMarkProps) {
  const [rota, setRota] = useState<string | null>(null)
  const vista = useSyncExternalStore(
    suscribir,
    () => (src ? (vistas.get(src) ?? null) : null),
    () => null, // en el servidor todavía no se leyó
  )

  useEffect(() => {
    if (src) leer(src)
  }, [src])

  const lista = !src || rota === src || !vista || vista.modo === "rota" ? null : vista
  const sinLogo = !src || rota === src || vista?.modo === "rota"
  const nombrada = Boolean(alt) && !lista // sin imagen a la vista, el recuadro dice qué es

  return (
    <span
      data-slot="logo-mark"
      role={nombrada ? "img" : undefined}
      aria-label={nombrada ? alt : undefined}
      className={cn(
        "relative isolate flex shrink-0 items-center justify-center overflow-hidden",
        sizeClass[size],
        sinLogo ? "bg-action text-action-ink" : !lista ? "bg-canvas-sunken" : null,
        className,
      )}
      style={lista?.modo === "contener" ? { backgroundColor: lista.fondo } : undefined}
    >
      {sinLogo ? (
        <Icon icon={Building2} size={iconSize[size]} />
      ) : lista ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- la librería no depende de Next */}
          <img
            src={lista.src}
            alt={alt}
            draggable={false}
            onError={() => setRota(src ?? null)}
            className={cn("select-none", lista.modo === "cubrir" ? "size-full object-cover" : "object-contain")}
            style={lista.modo === "contener" ? area(lista.proporcion) : undefined}
          />
          {/* Un filo apenas marcado, para que un fondo blanco no se pierda contra la card. */}
          {lista.modo === "cubrir" || lista.claro ? (
            <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-line ring-inset" />
          ) : null}
        </>
      ) : null}
    </span>
  )
}
