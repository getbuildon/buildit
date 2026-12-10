"use client"

import { Monitor, Smartphone, X } from "lucide-react"
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { createPortal } from "react-dom"

import { IconButton } from "@/library/atoms/button/IconButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { PIE_ID } from "@/library/layouts/workspace/WorkspaceLayout"
import { cn } from "@/library/lib/cn"
import { Segmented } from "@/library/molecules/segmented/Segmented"

/* ------------------------------------------------------------------ Abierto o cerrado, recordado */

const CLAVE = "buildon:portal-clientes:vista-previa"
const avisos = new Set<() => void>()

function suscribir(avisar: () => void) {
  avisos.add(avisar)
  window.addEventListener("storage", avisar)
  return () => {
    avisos.delete(avisar)
    window.removeEventListener("storage", avisar)
  }
}

function leer(): boolean {
  try {
    return window.localStorage.getItem(CLAVE) === "abierta"
  } catch {
    return false
  }
}

/** Si la vista del cliente quedó abierta la última vez, vuelve abierta. */
export function useVistaDelClienteAbierta(): [boolean, (abierta: boolean) => void] {
  const abierta = useSyncExternalStore(suscribir, leer, () => false)
  const cambiar = (valor: boolean) => {
    try {
      window.localStorage.setItem(CLAVE, valor ? "abierta" : "cerrada")
    } catch {
      // Sin almacenamiento (modo privado): igual se abre o cierra, solo no se recuerda.
    }
    for (const avisar of avisos) avisar()
  }
  return [abierta, cambiar]
}

/* ------------------------------------------------------------------ Panel */

type Dispositivo = "celular" | "computadora"

/** Ancho con el que se dibuja la pantalla en modo computadora (después se achica para que entre). */
const ANCHO_COMPUTADORA = 1100

/** Mide el alto de la barra de guardar al pie, para que el panel termine justo encima. */
function useAltoDelPie(): number {
  const [alto, setAlto] = useState(0)
  useEffect(() => {
    const pie = document.getElementById(PIE_ID)
    if (!pie) return
    const medir = () => setAlto(pie.getBoundingClientRect().height)
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(pie)
    return () => observador.disconnect()
  }, [])
  return alto
}

/**
 * La pantalla del cliente en un panel al costado derecho, en vivo mientras se edita. No bloquea:
 * se sigue escribiendo en el resto de la pantalla. Se ve como celular o como computadora, y al
 * cambiar de sección se mueve sola hasta lo que se está editando (`seccion`).
 */
export function PanelDelCliente({
  abierto,
  alCerrar,
  seccion,
  sinPublicar,
  children,
}: {
  abierto: boolean
  alCerrar: () => void
  seccion: "novedades" | "etapas" | "clima"
  sinPublicar: boolean
  children: ReactNode
}) {
  const [dispositivo, setDispositivo] = useState<Dispositivo>("celular")
  const altoDelPie = useAltoDelPie()

  if (!abierto || typeof document === "undefined") return null

  return createPortal(
    <aside
      aria-label="Así lo ven tus clientes"
      style={{ bottom: altoDelPie }}
      className={cn(
        "fixed top-0 right-0 z-(--z-sticky) flex w-full animate-enter flex-col border-l border-line bg-canvas-raised shadow-overlay",
        dispositivo === "celular" ? "sm:w-md" : "sm:w-[min(46rem,100%)]",
      )}
    >
      <header className="flex shrink-0 items-center gap-snug border-b border-line py-snug pr-snug pl-group">
        <div className="min-w-0 flex-1">
          <h2 className="text-label">Así lo ven tus clientes</h2>
          <p className="text-meta text-ink-muted">
            {sinPublicar ? "Con los cambios que todavía no publicaste." : "Igual a lo que está publicado."}
          </p>
        </div>
        <Segmented
          label="Ver como"
          size="compact"
          value={dispositivo}
          onValueChange={(valor) => setDispositivo(valor as Dispositivo)}
          options={[
            {
              value: "celular",
              label: (
                <>
                  <Icon icon={Smartphone} size="xs" />
                  <span className="sr-only">Celular</span>
                </>
              ),
            },
            {
              value: "computadora",
              label: (
                <>
                  <Icon icon={Monitor} size="xs" />
                  <span className="sr-only">Computadora</span>
                </>
              ),
            },
          ]}
        />
        <IconButton icon={X} label="Cerrar la vista del cliente" variant="ghost" onClick={alCerrar} />
      </header>

      <div className="flex min-h-0 flex-1 flex-col items-center overflow-hidden bg-canvas-sunken sm:p-group">
        {dispositivo === "celular" ? (
          <MarcoDeCelular seccion={seccion}>{children}</MarcoDeCelular>
        ) : (
          <MarcoDeComputadora seccion={seccion}>{children}</MarcoDeComputadora>
        )}
      </div>
    </aside>,
    document.body,
  )
}

/** Al cambiar de sección, el contenido scrollea solo hasta ella (o arriba de todo, para el clima). */
function useIrALaSeccion(seccion: string, zoom = 1) {
  const marco = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const contenedor = marco.current
    if (!contenedor) return
    const selector =
      seccion === "novedades"
        ? "[aria-labelledby='novedades-titulo']"
        : seccion === "etapas"
          ? "[aria-labelledby='hitos-titulo']"
          : null
    const objetivo = selector ? contenedor.querySelector<HTMLElement>(selector) : null
    const arriba = objetivo
      ? objetivo.getBoundingClientRect().top - contenedor.getBoundingClientRect().top + contenedor.scrollTop - 12 * zoom
      : 0
    contenedor.scrollTo({ top: arriba, behavior: "smooth" })
  }, [seccion, zoom])
  return marco
}

function MarcoDeCelular({ seccion, children }: { seccion: string; children: ReactNode }) {
  const marco = useIrALaSeccion(seccion)
  return (
    // En un celular el marco sobra: la pantalla ya es un celular.
    <div className="flex h-full w-full min-w-0 flex-col sm:max-w-sm sm:rounded-[2rem] sm:border sm:border-line-strong sm:bg-ink/90 sm:p-1.5 sm:shadow-hint">
      <div
        ref={marco}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-canvas px-group sm:rounded-[1.6rem] sm:[scrollbar-width:none]"
      >
        {children}
      </div>
    </div>
  )
}

/** La pantalla dibujada al ancho de una computadora y achicada para que entre en el panel. */
function MarcoDeComputadora({ seccion, children }: { seccion: string; children: ReactNode }) {
  const [zoom, setZoom] = useState(0.5)
  const medida = useRef<HTMLDivElement>(null)
  const marco = useIrALaSeccion(seccion, zoom)

  useEffect(() => {
    const caja = medida.current
    if (!caja) return
    const medir = () => setZoom(Math.min(1, caja.clientWidth / ANCHO_COMPUTADORA))
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(caja)
    return () => observador.disconnect()
  }, [])

  return (
    <div ref={medida} className="flex h-full w-full min-w-0 flex-col overflow-hidden border-line-strong sm:rounded-control sm:border sm:shadow-hint">
      <div aria-hidden className="flex shrink-0 items-center gap-1 border-b border-line bg-canvas-raised px-snug py-related">
        <span className="size-2 rounded-full bg-line-strong" />
        <span className="size-2 rounded-full bg-line-strong" />
        <span className="size-2 rounded-full bg-line-strong" />
      </div>
      <div ref={marco} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-canvas">
        <div style={{ width: ANCHO_COMPUTADORA, zoom }} className="px-block">
          {children}
        </div>
      </div>
    </div>
  )
}
