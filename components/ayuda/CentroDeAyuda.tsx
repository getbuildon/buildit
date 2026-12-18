"use client"

import { ArrowLeft, CircleHelp, LifeBuoy, Mail, MessageCircle, SearchX } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, type ReactNode } from "react"

import { useAuth } from "@/context/AuthContextSupabase"
import { iconoDeTema } from "@/lib/ayuda/iconos"
import { etiquetaDePantalla, pantallaDe } from "@/lib/ayuda/pantallas"
import type { CentroDeAyuda as Centro, GuiaDeAyuda } from "@/lib/ayuda/tipos"
import { useCentroDeAyuda } from "@/lib/ayuda/useCentroDeAyuda"
import { getLoginAudienceFromDocument, loginPathForAudience } from "@/lib/auth/loginAudience"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Logo } from "@/library/atoms/logo/Logo"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { Breadcrumbs } from "@/library/molecules/breadcrumbs/Breadcrumbs"
import { Card } from "@/library/molecules/card/Card"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { LinkCard } from "@/library/molecules/link-card/LinkCard"
import { LinkList, type LinkListItem } from "@/library/molecules/link-list/LinkList"
import { Notice } from "@/library/molecules/notice/Notice"
import { FormularioDeContacto } from "./FormularioDeContacto"
import { enlaceDeMail, enlaceDeWhatsApp, hrefDeContacto, origenValido } from "./contacto"
import { CampoDeBusqueda, useBusquedaDeGuias, VistaDeGuia } from "./PartesDeAyuda"

/**
 * El centro de ayuda como sección propia: encabezado con el logo, de lo general a lo particular
 * (portada con temas y destacadas → un tema → una guía) y siempre el contacto al final.
 * Solo con sesión: sin ella, al ingreso y de vuelta acá.
 */
export type VistaDeAyuda =
  | { tipo: "portada" }
  | { tipo: "tema"; slug: string }
  | { tipo: "guia"; slug: string }
  | { tipo: "contacto"; desde?: string | null }

const hrefDeTema = (slug: string) => `/ayuda/tema/${slug}`
const hrefDeGuia = (slug: string) => `/ayuda/${slug}`

export function CentroDeAyuda({ vista }: { vista: VistaDeAyuda }) {
  const { user, loading } = useAuth()
  const router = useRouter()
  const aca =
    vista.tipo === "portada"
      ? "/ayuda"
      : vista.tipo === "tema"
        ? hrefDeTema(vista.slug)
        : vista.tipo === "guia"
          ? hrefDeGuia(vista.slug)
          : hrefDeContacto(vista.desde)

  useEffect(() => {
    if (loading || user) return
    const audiencia = getLoginAudienceFromDocument() ?? "equipo"
    router.replace(`${loginPathForAudience(audiencia)}?next=${encodeURIComponent(aca)}`)
  }, [loading, user, router, aca])

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      <Encabezado />
      <main className="flex-1 px-(--layout-margin) pb-chapter">
        <div className="mx-auto w-full max-w-page">{user ? <Contenido vista={vista} /> : <Esqueleto />}</div>
      </main>
      <Pie />
    </div>
  )
}

/* ------------------------------------------------------------------ Encabezado y pie */

function Encabezado() {
  const destino = getLoginAudienceFromDocument() === "cliente" ? "/portal-cliente" : "/home"
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-canvas-raised/90 px-(--layout-margin) backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-page items-center justify-between gap-group">
        <div className="flex min-w-0 items-center gap-snug text-ink">
          <Link href={destino} className="focus-ring shrink-0 rounded-control" aria-label="BuildOn: ir al inicio de la app">
            <Logo size="sm" />
          </Link>
          <Link href="/ayuda" className="focus-ring border-l border-line pl-snug text-label hover:text-action-text max-sm:sr-only">
            Centro de ayuda
          </Link>
        </div>
        <nav aria-label="Centro de ayuda" className="flex items-center gap-related">
          <Button variant="ghost" size="compact" asChild>
            <Link href="/ayuda/contacto">Contacto</Link>
          </Button>
          <Button variant="outline" size="compact" asChild>
            <Link href={destino}>
              <Icon icon={ArrowLeft} size="xs" /> Volver a la app
            </Link>
          </Button>
        </nav>
      </div>
    </header>
  )
}

function Pie() {
  return (
    <footer className="border-t border-line px-(--layout-margin) py-group">
      <div className="mx-auto flex w-full max-w-page flex-wrap items-center justify-between gap-snug text-meta text-ink-muted">
        <span>© {new Date().getFullYear()} BuildOn</span>
        <span className="flex gap-group">
          <Link href="/ayuda" className="focus-ring rounded-control hover:text-ink">
            Centro de ayuda
          </Link>
          <Link href="/ayuda/contacto" className="focus-ring rounded-control hover:text-ink">
            Contacto
          </Link>
        </span>
      </div>
    </footer>
  )
}

/** «¿No encontraste lo que buscabas?»: al final de cada página, con el paso a la página de contacto. */
function Cierre() {
  return (
    <section aria-labelledby="cierre-contacto">
      <Card variant="hint" className="flex-row flex-wrap items-center justify-between gap-group p-group">
        <div className="flex items-center gap-group">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-action-soft text-action-text" aria-hidden>
            <Icon icon={MessageCircle} size="sm" />
          </span>
          <div className="flex flex-col gap-related">
            <h2 id="cierre-contacto" className="text-label">
              ¿No encontraste lo que buscabas?
            </h2>
            <p className="text-meta text-ink-muted">Escribinos y te ayudamos.</p>
          </div>
        </div>
        <Button asChild>
          <Link href="/ayuda/contacto">Contactanos</Link>
        </Button>
      </Card>
    </section>
  )
}

/* ------------------------------------------------------------------ Contenido */

function Contenido({ vista }: { vista: VistaDeAyuda }) {
  const { datos, audiencia, isError, error } = useCentroDeAyuda()
  if (!datos) {
    if (!isError) return <Esqueleto />
    return (
      <div className="pt-block">
        <Notice tone={error?.status === 0 ? "caution" : "danger"} title={error?.status === 0 ? "Sin conexión" : "No pudimos cargar la ayuda"}>
          {error?.status === 0 ? "Cuando vuelva la señal vas a poder leer las guías." : "Probá de nuevo en un momento."}
        </Notice>
      </div>
    )
  }
  if (vista.tipo === "tema") return <PaginaDeTema centro={datos} slug={vista.slug} />
  if (vista.tipo === "guia") return <PaginaDeGuia centro={datos} slug={vista.slug} />
  if (vista.tipo === "contacto") return <PaginaDeContacto centro={datos} desde={vista.desde ?? null} />
  return <Portada centro={datos} audiencia={audiencia} />
}

function Portada({ centro, audiencia }: { centro: Centro; audiencia: string }) {
  const busqueda = useBusquedaDeGuias(centro.guias, audiencia, null)
  const destacadas = centro.guias.filter((g) => g.destacada !== null).sort((a, b) => (a.destacada ?? 0) - (b.destacada ?? 0))

  return (
    <div className="flex flex-col gap-chapter">
      <section
        className="mt-block flex flex-col items-center gap-group rounded-panel border border-line bg-canvas-raised px-group py-chapter text-center shadow-hint"
        aria-labelledby="titulo-ayuda"
      >
        <span className="flex size-12 items-center justify-center rounded-mark bg-action-soft text-action-text" aria-hidden>
          <Icon icon={LifeBuoy} size="md" />
        </span>
        <div className="flex flex-col gap-related">
          <h1 id="titulo-ayuda" className="text-display">
            ¿En qué podemos ayudarte?
          </h1>
          <p className="text-body text-ink-muted">Guías cortas para resolver lo de todos los días en la obra.</p>
        </div>
        <div className="w-full max-w-reading text-left">
          <CampoDeBusqueda texto={busqueda.texto} alCambiar={busqueda.setTexto} autoFocus />
        </div>
        {destacadas.length > 0 && !busqueda.buscando ? (
          <div className="flex max-w-reading flex-wrap items-center justify-center gap-related text-meta">
            <span className="text-ink-muted">Lo más consultado:</span>
            {destacadas.slice(0, 3).map((g) => (
              <Link
                key={g.id}
                href={hrefDeGuia(g.slug)}
                className="focus-ring state-veil motion-color rounded-pill border border-line px-snug py-0.5 text-ink"
              >
                {g.titulo}
              </Link>
            ))}
          </div>
        ) : null}
      </section>

      {busqueda.buscando ? (
        <section className="mx-auto flex w-full max-w-reading flex-col gap-related" aria-label="Resultados">
          <p className="text-meta text-ink-muted" aria-live="polite">
            {busqueda.resultados.length === 0
              ? `No encontramos guías con «${busqueda.texto.trim()}». Probá con otra palabra o escribinos.`
              : busqueda.resultados.length === 1
                ? "1 guía"
                : `${busqueda.resultados.length} guías`}
          </p>
          {busqueda.resultados.length > 0 ? (
            <Card className="p-snug">
              <LinkList link={Link} items={busqueda.resultados.map((g) => itemDe(g))} />
            </Card>
          ) : null}
        </section>
      ) : centro.temas.length === 0 ? (
        <EmptyState icon={CircleHelp} title="Todavía no hay guías" description="Mientras tanto, escribinos y te ayudamos." />
      ) : (
        <div className="grid gap-chapter lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section className="flex flex-col gap-group" aria-labelledby="titulo-temas">
            <h2 id="titulo-temas" className="text-section">
              Temas
            </h2>
            <ul className="grid gap-snug sm:grid-cols-2">
              {centro.temas.map((tema) => {
                const cantidad = centro.guias.filter((g) => g.temaId === tema.id).length
                return (
                  <li key={tema.id}>
                    <LinkCard asChild icon={iconoDeTema(tema.icono)} title={tema.titulo} description={tema.descripcion} meta={cantidad === 1 ? "1 guía" : `${cantidad} guías`}>
                      <Link href={hrefDeTema(tema.slug)} />
                    </LinkCard>
                  </li>
                )
              })}
            </ul>
          </section>
          {destacadas.length > 0 ? (
            <section className="flex flex-col gap-group" aria-labelledby="titulo-destacadas">
              <h2 id="titulo-destacadas" className="text-section">
                Destacadas
              </h2>
              <Card className="p-snug">
                <LinkList link={Link} items={destacadas.map((g) => itemDe(g))} />
              </Card>
            </section>
          ) : null}
        </div>
      )}
      <Cierre />
    </div>
  )
}

const itemDe = (g: GuiaDeAyuda, actual?: string, conResumen = true): LinkListItem => ({
  id: g.id,
  href: hrefDeGuia(g.slug),
  title: g.titulo,
  description: conResumen ? g.resumen : undefined,
  current: g.id === actual,
})

function NoEncontrada({ que }: { que: "tema" | "guía" }) {
  return (
    <div className="pt-chapter">
      <EmptyState
        icon={SearchX}
        title={`No encontramos ${que === "tema" ? "este tema" : "esta guía"}`}
        description="Puede que lo hayan movido o que no sea para tu tipo de cuenta."
        action={
          <Button asChild>
            <Link href="/ayuda">Ir al centro de ayuda</Link>
          </Button>
        }
      />
    </div>
  )
}

function PaginaDeTema({ centro, slug }: { centro: Centro; slug: string }) {
  const tema = centro.temas.find((t) => t.slug === slug)
  if (!tema) return <NoEncontrada que="tema" />
  const guias = centro.guias.filter((g) => g.temaId === tema.id)
  return (
    <Columnas
      principal={
        <>
          <header className="flex flex-col gap-group">
            <Breadcrumbs link={Link} items={[{ label: "Centro de ayuda", href: "/ayuda" }, { label: tema.titulo }]} />
            <div className="flex items-start gap-group">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-mark bg-action-soft text-action-text" aria-hidden>
                <Icon icon={iconoDeTema(tema.icono)} size="md" />
              </span>
              <div className="flex flex-col gap-related">
                <h1 className="text-display">{tema.titulo}</h1>
                {tema.descripcion ? <p className="text-body text-ink-muted">{tema.descripcion}</p> : null}
              </div>
            </div>
          </header>
          <Card className="p-snug">
            <LinkList link={Link} items={guias.map((g) => itemDe(g))} />
          </Card>
          <Cierre />
        </>
      }
      costado={<OtrosTemas centro={centro} actual={tema.id} />}
    />
  )
}

function PaginaDeGuia({ centro, slug }: { centro: Centro; slug: string }) {
  const router = useRouter()
  const guia = centro.guias.find((g) => g.slug === slug)
  if (!guia) return <NoEncontrada que="guía" />
  const tema = centro.temas.find((t) => t.id === guia.temaId)
  const delTema = centro.guias.filter((g) => g.temaId === guia.temaId)
  return (
    <Columnas
      principal={
        <>
          <Breadcrumbs
            link={Link}
            items={[
              { label: "Centro de ayuda", href: "/ayuda" },
              ...(tema ? [{ label: tema.titulo, href: hrefDeTema(tema.slug) }] : []),
              { label: guia.titulo },
            ]}
          />
          <div className="max-w-reading">
            <VistaDeGuia key={guia.id} guia={guia} centro={centro} pantalla={null} alAbrirGuia={(s) => router.push(hrefDeGuia(s))} enPagina />
          </div>
          <Cierre />
        </>
      }
      costado={
        delTema.length > 1 ? (
          <section className="flex flex-col gap-snug" aria-labelledby="en-este-tema">
            <h2 id="en-este-tema" className="px-snug text-label text-ink-muted">
              En este tema
            </h2>
            <LinkList link={Link} density="compact" items={delTema.map((g) => itemDe(g, guia.id, false))} />
          </section>
        ) : null
      }
    />
  )
}

function PaginaDeContacto({ centro, desde }: { centro: Centro; desde: string | null }) {
  const { user } = useAuth()
  const origen = origenValido(desde)
  const pantalla = origen ? etiquetaDePantalla(pantallaDe(origen)) : null
  const direccion = origen && typeof window !== "undefined" ? `${window.location.origin}${origen}` : null
  const email = user?.email ?? null
  const whatsapp = enlaceDeWhatsApp(centro.contacto, pantalla, email, direccion)
  const mail = enlaceDeMail(centro.contacto, pantalla, email, direccion)
  const sugeridas = centro.guias
    .filter((g) => g.destacada !== null || g.slug === "ingresar-y-recuperar-la-contrasena")
    .sort((a, b) => (a.destacada ?? 9) - (b.destacada ?? 9))
    .slice(0, 3)
  return (
    <Columnas
      principal={
        <>
          <header className="flex flex-col gap-group">
            <Breadcrumbs link={Link} items={[{ label: "Centro de ayuda", href: "/ayuda" }, { label: "Contacto" }]} />
            <div className="flex flex-col gap-related">
              <h1 className="text-display">Hablá con el equipo de BuildOn</h1>
              <p className="text-body text-ink-muted">{centro.contacto.horario ?? "Escribinos y te respondemos lo antes posible."}</p>
            </div>
          </header>
          <FormularioDeContacto desde={origen} pantalla={pantalla} email={email} />
          {whatsapp || mail ? (
            <section className="flex flex-col gap-snug" aria-labelledby="otros-canales">
              <h2 id="otros-canales" className="text-label text-ink-muted">
                O si preferís
              </h2>
              <ul className="grid gap-snug sm:grid-cols-2">
                {whatsapp ? (
                  <li>
                    <LinkCard href={whatsapp} target="_blank" rel="noopener noreferrer" icon={MessageCircle} title="WhatsApp" description="Para una consulta corta." meta="Se abre con el mensaje listo" />
                  </li>
                ) : null}
                {mail ? (
                  <li>
                    <LinkCard href={mail} icon={Mail} title="Mail" description={centro.contacto.email} meta="Para mandar capturas" />
                  </li>
                ) : null}
              </ul>
            </section>
          ) : null}
          <Card className="gap-related bg-canvas-sunken p-group">
            <h2 className="text-label">Para ayudarte más rápido, contanos</h2>
            <ul className="flex list-disc flex-col gap-related pl-group text-body text-ink-muted">
              <li>Qué querías hacer y qué pasó.</li>
              <li>Si se repite siempre o pasó una vez.</li>
              <li>Si es de una unidad o tarea puntual, cuál.</li>
            </ul>
          </Card>
        </>
      }
      costado={
        sugeridas.length > 0 ? (
          <section className="flex flex-col gap-snug" aria-labelledby="antes-de-escribir">
            <h2 id="antes-de-escribir" className="px-snug text-label text-ink-muted">
              Antes de escribir, quizás te sirve
            </h2>
            <LinkList link={Link} density="compact" items={sugeridas.map((g) => itemDe(g, undefined, false))} />
          </section>
        ) : null
      }
    />
  )
}

function OtrosTemas({ centro, actual }: { centro: Centro; actual: string }) {
  const otros = centro.temas.filter((t) => t.id !== actual)
  if (otros.length === 0) return null
  return (
    <nav className="flex flex-col gap-snug" aria-labelledby="otros-temas">
      <h2 id="otros-temas" className="px-snug text-label text-ink-muted">
        Otros temas
      </h2>
      <LinkList
        link={Link}
        density="compact"
        items={otros.map((t) => ({ id: t.id, href: hrefDeTema(t.slug), title: t.titulo, icon: iconoDeTema(t.icono) }))}
      />
    </nav>
  )
}

/** Contenido a la izquierda y, en pantallas anchas, una columna al costado (abajo en el celular). */
function Columnas({ principal, costado }: { principal: ReactNode; costado: ReactNode }) {
  return (
    <div className="grid gap-chapter pt-block lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="flex min-w-0 flex-col gap-block">{principal}</div>
      {costado ? <aside className="lg:sticky lg:top-block lg:self-start">{costado}</aside> : null}
    </div>
  )
}

function Esqueleto() {
  return (
    <div className="flex flex-col items-center gap-group pt-chapter" role="status" aria-label="Cargando la ayuda">
      <Skeleton className="h-12 w-80 max-w-full" />
      <Skeleton className="h-11 w-full max-w-reading" />
      <div className="grid w-full gap-snug pt-block sm:grid-cols-2">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
    </div>
  )
}
