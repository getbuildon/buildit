"use client"

import { ChevronRight, Search, ThumbsDown, ThumbsUp } from "lucide-react"
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react"

import { registrarBusqueda, registrarVista, votarGuia } from "@/lib/api/ayuda"
import { buscarGuias } from "@/lib/ayuda/buscar"
import { TextoDeGuia } from "@/lib/ayuda/markdown"
import type { CentroDeAyuda, GuiaDeAyuda } from "@/lib/ayuda/tipos"
import { Button } from "@/library/atoms/button/Button"
import { Icon } from "@/library/atoms/icon/Icon"
import { Textarea } from "@/library/atoms/input/Input"
import { cn } from "@/library/lib/cn"
import { InputGroup } from "@/library/molecules/input-group/InputGroup"

/* ------------------------------------------------------------------ Lista */

/** Guías en filas: título y resumen. Son enlaces (se pueden abrir en otra pestaña); en el panel, abren adentro. */
export function ListaDeGuias({
  guias,
  alElegir,
  conResumen = true,
  className,
}: {
  guias: GuiaDeAyuda[]
  alElegir?: (guia: GuiaDeAyuda) => void
  conResumen?: boolean
  className?: string
}) {
  return (
    <ul className={cn("flex flex-col", className)}>
      {guias.map((guia) => {
        const ir = (event: MouseEvent<HTMLAnchorElement>) => {
          if (!alElegir || event.metaKey || event.ctrlKey || event.shiftKey) return
          event.preventDefault()
          alElegir(guia)
        }
        return (
          <li key={guia.id}>
            <a
              href={`/ayuda/${guia.slug}`}
              onClick={ir}
              className="focus-ring state-veil motion-color flex items-center gap-snug rounded-control px-snug py-snug"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-related">
                <span className="text-label text-ink">{guia.titulo}</span>
                {conResumen && guia.resumen ? <span className="text-meta text-ink-muted">{guia.resumen}</span> : null}
              </span>
              <Icon icon={ChevronRight} size="xs" className="shrink-0 text-ink-muted" />
            </a>
          </li>
        )
      })}
    </ul>
  )
}

/* ------------------------------------------------------------------ Búsqueda */

/**
 * El texto buscado y sus resultados. La búsqueda se anota para las métricas cuando la persona
 * deja de escribir (así «cert», «certi», «certificar» cuentan como una sola).
 */
export function useBusquedaDeGuias(guias: GuiaDeAyuda[], audiencia: string, pantalla: string | null) {
  const [texto, setTexto] = useState("")
  const resultados = useMemo(() => buscarGuias(guias, texto), [guias, texto])
  const anotada = useRef("")
  useEffect(() => {
    const limpio = texto.trim()
    if (limpio.length < 2 || limpio === anotada.current) return
    const reloj = setTimeout(() => {
      anotada.current = limpio
      registrarBusqueda(limpio, resultados.length, audiencia, pantalla)
    }, 1500)
    return () => clearTimeout(reloj)
  }, [texto, resultados.length, audiencia, pantalla])
  return { texto, setTexto, resultados, buscando: texto.trim().length >= 2 }
}

export function CampoDeBusqueda({ texto, alCambiar, autoFocus }: { texto: string; alCambiar: (texto: string) => void; autoFocus?: boolean }) {
  return (
    <InputGroup
      type="search"
      aria-label="Buscar en la ayuda"
      placeholder="Buscá una guía: certificar, invitar, fotos…"
      start={<Icon icon={Search} size="xs" />}
      value={texto}
      onChange={(event) => alCambiar(event.target.value)}
      onClear={texto ? () => alCambiar("") : undefined}
      autoFocus={autoFocus}
    />
  )
}

/* ------------------------------------------------------------------ Guía */

/** Una guía entera: texto, «¿Te sirvió?» y otras del mismo tema. Anota la vista una vez. */
export function VistaDeGuia({
  guia,
  centro,
  pantalla,
  alAbrirGuia,
  enPagina = false,
}: {
  guia: GuiaDeAyuda
  centro: CentroDeAyuda
  pantalla: string | null
  alAbrirGuia?: (slug: string) => void
  /** En la página de la guía: el tema ya está en las migas y las otras guías, al costado. */
  enPagina?: boolean
}) {
  useEffect(() => registrarVista(guia.id, pantalla), [guia.id, pantalla])
  const tema = centro.temas.find((t) => t.id === guia.temaId)
  const otras = centro.guias.filter((g) => g.temaId === guia.temaId && g.id !== guia.id).slice(0, 4)
  return (
    <article className="flex flex-col gap-block">
      <header className="flex flex-col gap-related">
        {tema && !enPagina ? <p className="text-micro tracking-wide text-action-text uppercase">{tema.titulo}</p> : null}
        <h1 className={enPagina ? "text-display" : "text-title"}>{guia.titulo}</h1>
        {guia.resumen ? <p className="text-body text-ink-muted">{guia.resumen}</p> : null}
      </header>
      <TextoDeGuia cuerpo={guia.cuerpo} alAbrirGuia={alAbrirGuia} />
      <Votos key={guia.id} guiaId={guia.id} voto={centro.votos[guia.id]} />
      {otras.length > 0 && !enPagina ? (
        <section className="flex flex-col gap-related" aria-labelledby={`otras-${guia.id}`}>
          <h2 id={`otras-${guia.id}`} className="text-micro tracking-wide text-ink-muted uppercase">
            Más sobre {tema?.titulo.toLowerCase() ?? "este tema"}
          </h2>
          <ListaDeGuias guias={otras} conResumen={false} alElegir={alAbrirGuia ? (g) => alAbrirGuia(g.slug) : undefined} className="-mx-snug" />
        </section>
      ) : null}
    </article>
  )
}

/** «¿Te sirvió esta guía?»: Sí, o No con qué faltó (opcional). Se puede cambiar. */
function Votos({ guiaId, voto }: { guiaId: string; voto: boolean | undefined }) {
  const [elegido, setElegido] = useState<boolean | undefined>(voto)
  const [paso, setPaso] = useState<"preguntar" | "comentar" | "gracias">(voto === undefined ? "preguntar" : "gracias")
  const [comentario, setComentario] = useState("")
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const votar = async (util: boolean, texto: string | null) => {
    setEnviando(true)
    setError(null)
    const resultado = await votarGuia(guiaId, util, texto)
    setEnviando(false)
    if (!resultado.ok) return setError(resultado.error)
    setElegido(util)
    setPaso("gracias")
  }

  return (
    <section className="flex flex-col gap-snug rounded-surface border border-line bg-canvas-raised p-group" aria-live="polite">
      {paso === "preguntar" ? (
        <div className="flex flex-wrap items-center gap-snug">
          <p className="mr-auto text-label">¿Te sirvió esta guía?</p>
          <Button variant="outline" size="compact" disabled={enviando} onClick={() => void votar(true, null)}>
            <Icon icon={ThumbsUp} size="xs" /> Sí
          </Button>
          <Button variant="outline" size="compact" disabled={enviando} onClick={() => setPaso("comentar")}>
            <Icon icon={ThumbsDown} size="xs" /> No
          </Button>
        </div>
      ) : null}
      {paso === "comentar" ? (
        <form
          className="flex flex-col gap-snug"
          onSubmit={(event) => {
            event.preventDefault()
            void votar(false, comentario.trim() || null)
          }}
        >
          <label htmlFor={`comentario-${guiaId}`} className="text-label">
            ¿Qué te faltó? <span className="text-meta text-ink-muted">(opcional)</span>
          </label>
          <Textarea id={`comentario-${guiaId}`} value={comentario} maxLength={1000} onChange={(event) => setComentario(event.target.value)} />
          <div className="flex justify-end gap-snug">
            <Button variant="ghost" size="compact" onClick={() => setPaso("preguntar")}>
              Cancelar
            </Button>
            <Button type="submit" size="compact" loading={enviando} loadingLabel="Enviando">
              Enviar
            </Button>
          </div>
        </form>
      ) : null}
      {paso === "gracias" ? (
        <div className="flex flex-wrap items-center gap-snug">
          <p className="mr-auto text-body text-ink-muted">
            {elegido ? "¡Gracias! Nos alegra que te sirva." : "Gracias por contarnos: la vamos a mejorar."}
          </p>
          <Button variant="ghost" size="compact" onClick={() => setPaso("preguntar")}>
            Cambiar respuesta
          </Button>
        </div>
      ) : null}
      {error ? <p className="text-meta text-fn-danger">{error}</p> : null}
    </section>
  )
}
