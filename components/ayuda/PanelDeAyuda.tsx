"use client"

import { ArrowLeft, ExternalLink, MessageCircle, WifiOff } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState, type MouseEvent, type ReactNode } from "react"

import { useAuth } from "@/context/AuthContextSupabase"
import { iconoDeTema } from "@/lib/ayuda/iconos"
import { etiquetaDePantalla, pantallaDe } from "@/lib/ayuda/pantallas"
import type { CentroDeAyuda, GuiaDeAyuda } from "@/lib/ayuda/tipos"
import { useCentroDeAyuda } from "@/lib/ayuda/useCentroDeAyuda"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { LinkCard } from "@/library/molecules/link-card/LinkCard"
import { LinkList, type LinkListItem } from "@/library/molecules/link-list/LinkList"
import { Notice } from "@/library/molecules/notice/Notice"
import { Sheet, SheetContent } from "@/library/organisms/sheet/Sheet"
import { cerrarAyuda, usePanelDeAyuda } from "./abrirAyuda"
import { hrefDeContacto } from "./contacto"
import { CampoDeBusqueda, useBusquedaDeGuias, VistaDeGuia } from "./PartesDeAyuda"

/**
 * El panel de ayuda: se abre de costado sin salir de la pantalla. De a un paso por vez:
 * buscar o elegir (guías de esta pantalla y temas) → un tema → una guía. Abajo, siempre
 * «¿Necesitás más ayuda?».
 */
export function PanelDeAyuda() {
  const { abierto, slug, vez } = usePanelDeAyuda()
  const { user } = useAuth()
  if (!user) return null
  return (
    <Sheet open={abierto} onOpenChange={(abrir) => (abrir ? undefined : cerrarAyuda())}>
      <SheetContent title="Ayuda" side="right" className="w-[min(100vw,28rem)]">
        {/* La clave reinicia el panel cada vez que se abre (y en la guía pedida). */}
        {abierto ? <Contenido key={vez} slugInicial={slug} /> : null}
      </SheetContent>
    </Sheet>
  )
}

/** Dónde está la persona dentro del panel. «Volver» lleva un paso atrás. */
type Paso = { tipo: "inicio" } | { tipo: "tema"; id: string } | { tipo: "guia"; slug: string; desde: Paso }

type PropsDeEnlace = { href: string; className?: string; children: ReactNode; "aria-current"?: "page" }

const MAXIMO_DE_LA_PANTALLA = 3

function Contenido({ slugInicial }: { slugInicial: string | null }) {
  const pathname = usePathname()
  const pantalla = pantallaDe(pathname)
  const etiqueta = etiquetaDePantalla(pantalla)
  const { datos, audiencia, isPending, isError, error } = useCentroDeAyuda()
  const [paso, setPaso] = useState<Paso>(slugInicial ? { tipo: "guia", slug: slugInicial, desde: { tipo: "inicio" } } : { tipo: "inicio" })
  const busqueda = useBusquedaDeGuias(datos?.guias ?? [], audiencia, pantalla)

  // Volver arriba al cambiar de paso.
  useEffect(() => {
    document.getElementById("ayuda-arriba")?.scrollIntoView({ block: "start" })
  }, [paso])

  if (!datos) {
    if (isPending) return <Esqueleto />
    return (
      <div className="p-group">
        <Notice tone={error?.status === 0 ? "caution" : "danger"} title={error?.status === 0 ? "Sin conexión" : "No pudimos cargar la ayuda"}>
          {error?.status === 0 ? "Cuando vuelva la señal vas a poder leer las guías." : "Probá de nuevo en un momento."}
        </Notice>
      </div>
    )
  }

  const sinConexion = isError && error?.status === 0
  const abrirGuia = (slug: string) => setPaso({ tipo: "guia", slug, desde: paso })

  // Las guías son enlaces de verdad (se pueden abrir en otra pestaña con Cmd/Ctrl); con un clic, abren adentro del panel.
  const EnlaceDelPanel = ({ href, children, ...props }: PropsDeEnlace) => (
    <a
      href={href}
      {...props}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return
        event.preventDefault()
        const slug = /^\/ayuda\/(.+)$/.exec(href)?.[1]
        if (slug) abrirGuia(slug)
      }}
    >
      {children}
    </a>
  )

  return (
    <div className="flex min-h-full flex-col">
      <span id="ayuda-arriba" />
      {sinConexion ? (
        <p className="flex items-center gap-related border-b border-line px-group py-snug text-meta text-ink-muted">
          <Icon icon={WifiOff} size="xs" /> Sin conexión: estás viendo las guías guardadas en este dispositivo.
        </p>
      ) : null}
      <div className="flex flex-1 flex-col">
        {paso.tipo === "guia" ? (
          <PasoGuia centro={datos} slug={paso.slug} pantalla={pantalla} alVolver={() => setPaso(paso.desde)} alAbrirGuia={abrirGuia} />
        ) : paso.tipo === "tema" ? (
          <PasoTema centro={datos} id={paso.id} enlace={EnlaceDelPanel} alVolver={() => setPaso({ tipo: "inicio" })} />
        ) : (
          <PasoInicio
            centro={datos}
            pantalla={pantalla}
            etiqueta={etiqueta}
            busqueda={busqueda}
            enlace={EnlaceDelPanel}
            alElegirTema={(id) => setPaso({ tipo: "tema", id })}
          />
        )}
      </div>
      <footer className="sticky bottom-0 flex items-center justify-between gap-snug border-t border-line bg-canvas-overlay px-group py-snug">
        <span className="text-meta text-ink-muted">¿Necesitás más ayuda?</span>
        <span className="flex items-center gap-related">
          <Button asChild variant="ghost" size="compact">
            <Link href="/ayuda" onClick={cerrarAyuda}>
              Centro de ayuda
            </Link>
          </Button>
          <Button asChild variant="outline" size="compact">
            <Link href={hrefDeContacto(pathname)} onClick={cerrarAyuda}>
              <Icon icon={MessageCircle} size="xs" /> Contactanos
            </Link>
          </Button>
        </span>
      </footer>
    </div>
  )
}

const itemDe = (g: GuiaDeAyuda, conResumen = false): LinkListItem => ({
  id: g.id,
  href: `/ayuda/${g.slug}`,
  title: g.titulo,
  description: conResumen && g.resumen ? <span className="line-clamp-1">{g.resumen}</span> : undefined,
})

function Seccion({ titulo, vivo = false, children }: { titulo: string; vivo?: boolean; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-snug" aria-label={titulo}>
      <h2 className="text-micro tracking-wide text-ink-muted uppercase" aria-live={vivo ? "polite" : undefined}>
        {titulo}
      </h2>
      {children}
    </section>
  )
}

/* ------------------------------------------------------------------ Inicio */

function PasoInicio({
  centro,
  pantalla,
  etiqueta,
  busqueda,
  enlace,
  alElegirTema,
}: {
  centro: CentroDeAyuda
  pantalla: string | null
  etiqueta: string | null
  busqueda: ReturnType<typeof useBusquedaDeGuias>
  enlace: (props: PropsDeEnlace) => ReactNode
  alElegirTema: (id: string) => void
}) {
  const deEstaPantalla = pantalla ? centro.guias.filter((g) => g.pantallas.includes(pantalla)).slice(0, MAXIMO_DE_LA_PANTALLA) : []
  return (
    <>
      <div className="flex flex-col gap-block p-group">
        <CampoDeBusqueda texto={busqueda.texto} alCambiar={busqueda.setTexto} autoFocus />
        {centro.guias.length === 0 ? (
          <EmptyState icon={MessageCircle} title="Todavía no hay guías" description="Mientras tanto, escribinos y te ayudamos." size="compact" />
        ) : busqueda.buscando ? (
          busqueda.resultados.length > 0 ? (
            <Seccion titulo={busqueda.resultados.length === 1 ? "1 guía" : `${busqueda.resultados.length} guías`} vivo>
              <LinkList link={enlace} items={busqueda.resultados.map((g) => itemDe(g, true))} className="-mx-snug" />
            </Seccion>
          ) : (
            <p className="text-body text-ink-muted" aria-live="polite">
              No encontramos guías con «{busqueda.texto.trim()}». Probá con otra palabra o escribinos.
            </p>
          )
        ) : (
          <>
            {deEstaPantalla.length > 0 ? (
              <Seccion titulo={etiqueta ? `En ${etiqueta}` : "En esta pantalla"}>
                <div className="rounded-surface border border-line bg-canvas-raised p-related">
                  <LinkList link={enlace} items={deEstaPantalla.map((g) => itemDe(g))} />
                </div>
              </Seccion>
            ) : null}
            <Seccion titulo="Temas">
              <ul className="grid grid-cols-2 gap-snug">
                {centro.temas.map((tema) => {
                  const cantidad = centro.guias.filter((g) => g.temaId === tema.id).length
                  if (cantidad === 0) return null
                  return (
                    <li key={tema.id}>
                      <LinkCard
                        asChild
                        size="compact"
                        icon={iconoDeTema(tema.icono)}
                        title={tema.titulo}
                        meta={cantidad === 1 ? "1 guía" : `${cantidad} guías`}
                      >
                        <button type="button" onClick={() => alElegirTema(tema.id)} />
                      </LinkCard>
                    </li>
                  )
                })}
              </ul>
            </Seccion>
          </>
        )}
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ Tema y guía */

function Volver({ texto, alVolver }: { texto: string; alVolver: () => void }) {
  return (
    <Button variant="ghost" size="compact" className="-ml-snug self-start" onClick={alVolver}>
      <Icon icon={ArrowLeft} size="xs" /> {texto}
    </Button>
  )
}

function PasoTema({ centro, id, enlace, alVolver }: { centro: CentroDeAyuda; id: string; enlace: (props: PropsDeEnlace) => ReactNode; alVolver: () => void }) {
  const tema = centro.temas.find((t) => t.id === id)
  if (!tema) return null
  const guias = centro.guias.filter((g) => g.temaId === tema.id)
  return (
    <div className="flex flex-col gap-group p-group">
      <Volver texto="Temas" alVolver={alVolver} />
      <div className="flex items-center gap-snug">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-action-soft text-action-text" aria-hidden>
          <Icon icon={iconoDeTema(tema.icono)} size="sm" />
        </span>
        <div className="flex min-w-0 flex-col">
          <h2 className="text-title">{tema.titulo}</h2>
          {tema.descripcion ? <p className="text-meta text-ink-muted">{tema.descripcion}</p> : null}
        </div>
      </div>
      <LinkList link={enlace} items={guias.map((g) => itemDe(g))} className="-mx-snug" />
    </div>
  )
}

function PasoGuia({
  centro,
  slug,
  pantalla,
  alVolver,
  alAbrirGuia,
}: {
  centro: CentroDeAyuda
  slug: string
  pantalla: string | null
  alVolver: () => void
  alAbrirGuia: (slug: string) => void
}) {
  const guia = centro.guias.find((g) => g.slug === slug)
  return (
    <div className="flex flex-col gap-group p-group">
      <div className="flex items-center justify-between gap-snug">
        <Volver texto="Volver" alVolver={alVolver} />
        {guia ? (
          <Button asChild variant="ghost" size="compact" className="-mr-snug">
            <a href={`/ayuda/${guia.slug}`} target="_blank" rel="noopener noreferrer">
              <Icon icon={ExternalLink} size="xs" /> Pestaña nueva
            </a>
          </Button>
        ) : null}
      </div>
      {guia ? (
        <VistaDeGuia guia={guia} centro={centro} pantalla={pantalla} alAbrirGuia={alAbrirGuia} />
      ) : (
        <EmptyState icon={MessageCircle} title="No encontramos esta guía" description="Puede que la hayan movido o despublicado." size="compact" />
      )}
    </div>
  )
}

function Esqueleto() {
  return (
    <div className="flex flex-col gap-group" role="status" aria-label="Cargando la ayuda">
      <div className="flex flex-col gap-snug p-group">
        <Skeleton className="h-10" />
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-28" />
        <div className="grid grid-cols-2 gap-snug">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      </div>
    </div>
  )
}
