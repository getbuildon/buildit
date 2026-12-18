"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronLeft, ExternalLink, ImagePlus, SearchX, Trash2 } from "lucide-react"
import { useRef, useState } from "react"

import { borrarGuia, guardarGuia, subirImagenDeAyuda, type DatosDeGuia } from "@/app/backoffice/ayuda/actions"
import { EsqueletoDeSeccion } from "@/app/backoffice/skeletons/EsqueletoDeSeccion"
import { irEnElBackoffice } from "@/components/backoffice-shell/BackofficeNavigationContext"
import { EnlaceDelBackoffice } from "@/components/backoffice-shell/LinkAFicha"
import { useToast } from "@/components/ui/toast"
import { leerAyudaDelBackoffice } from "@/lib/api/backoffice"
import { TextoDeGuia } from "@/lib/ayuda/markdown"
import { PANTALLAS_DE_AYUDA } from "@/lib/ayuda/pantallas"
import type { Audiencia, GuiaDelBackoffice, TemaDeAyuda } from "@/lib/ayuda/tipos"
import { BACKOFFICE_QUERY_GC_MS, BACKOFFICE_QUERY_STALE_MS, backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { backofficeHref } from "@/lib/backoffice/navigation"
import { formatArgentinaTableDate } from "@/lib/datetime/argentinaDateTime"
import { Badge } from "@/library/atoms/badge/Badge"
import { Button } from "@/library/atoms/button/Button"
import { Checkbox } from "@/library/atoms/checkbox/Checkbox"
import { Icon } from "@/library/atoms/icon/Icon"
import { Input, Textarea } from "@/library/atoms/input/Input"
import { ConfirmDialog } from "@/library/molecules/confirm-dialog/ConfirmDialog"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Field } from "@/library/molecules/field/Field"
import { Notice } from "@/library/molecules/notice/Notice"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { Select, SelectItem } from "@/library/molecules/select/Select"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"

/** Editar una guía: texto con vista previa, a quién va, en qué pantallas aparece y si está publicada. */
export function EditorDeGuia({ id }: { id: string }) {
  const query = useQuery({
    queryKey: backofficeQueryKeys.ayuda,
    queryFn: leerAyudaDelBackoffice,
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
  })
  const guia = query.data?.guias.find((g) => g.id === id)
  if (guia && query.data) return <Formulario key={guia.id + guia.actualizadaEn} guia={guia} temas={query.data.temas} guias={query.data.guias} />
  if (query.isPending) return <EsqueletoDeSeccion />
  if (query.isError) {
    return (
      <Notice
        tone="danger"
        action={
          <Button variant="outline" size="compact" onClick={() => void query.refetch()}>
            Reintentar
          </Button>
        }
      >
        No pudimos cargar la guía.
      </Notice>
    )
  }
  return (
    <EmptyState
      icon={SearchX}
      title="No encontramos esta guía"
      description="Puede que la hayan borrado."
      action={
        <Button variant="outline" onClick={() => irEnElBackoffice(backofficeHref("ayuda"))}>
          Ver todas las guías
        </Button>
      }
    />
  )
}

const AYUDA_DEL_FORMATO = [
  "## Título de sección",
  "**negrita**, *cursiva*",
  "- un punto de una lista",
  "1. un paso numerado",
  "> Importante: un aviso destacado",
  "[texto](/ayuda/otra-guia) para enlazar otra guía",
]

function Formulario({ guia, temas, guias }: { guia: GuiaDelBackoffice; temas: TemaDeAyuda[]; guias: GuiaDelBackoffice[] }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const cuerpoRef = useRef<HTMLTextAreaElement>(null)
  const archivoRef = useRef<HTMLInputElement>(null)
  const [d, setD] = useState<DatosDeGuia>({
    titulo: guia.titulo,
    resumen: guia.resumen ?? "",
    cuerpo: guia.cuerpo,
    temaId: guia.temaId,
    audiencia: guia.audiencia,
    pantallas: guia.pantallas,
    orden: guia.orden,
    estado: guia.estado,
    destacada: guia.destacada,
  })
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState<"guardar" | "publicar" | "despublicar" | null>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [borrar, setBorrar] = useState(false)
  const [vista, setVista] = useState<"escribir" | "vista">("escribir")

  const cambiado =
    d.titulo !== guia.titulo ||
    d.resumen !== (guia.resumen ?? "") ||
    d.cuerpo !== guia.cuerpo ||
    d.temaId !== guia.temaId ||
    d.audiencia !== guia.audiencia ||
    d.orden !== guia.orden ||
    d.destacada !== guia.destacada ||
    d.pantallas.join() !== guia.pantallas.join()

  const guardar = async (estado: DatosDeGuia["estado"], cual: "guardar" | "publicar" | "despublicar") => {
    setGuardando(cual)
    setError(null)
    const resultado = await guardarGuia(guia.id, { ...d, estado })
    setGuardando(null)
    if (!resultado.ok) return setError(resultado.error)
    toast.success(cual === "publicar" ? "Guía publicada: ya se ve en la ayuda." : cual === "despublicar" ? "La guía volvió a borrador." : "Guía guardada.")
    void queryClient.invalidateQueries({ queryKey: backofficeQueryKeys.ayuda })
  }

  /** Inserta texto donde está el cursor del cuerpo. */
  const insertar = (texto: string) => {
    const campo = cuerpoRef.current
    const inicio = campo?.selectionStart ?? d.cuerpo.length
    const fin = campo?.selectionEnd ?? d.cuerpo.length
    const antes = d.cuerpo.slice(0, inicio)
    const separador = antes && !antes.endsWith("\n\n") ? (antes.endsWith("\n") ? "\n" : "\n\n") : ""
    setD({ ...d, cuerpo: `${antes}${separador}${texto}\n\n${d.cuerpo.slice(fin).replace(/^\n+/, "")}` })
  }

  const subir = async (archivo: File) => {
    setSubiendo(true)
    const formulario = new FormData()
    formulario.set("archivo", archivo)
    const resultado = await subirImagenDeAyuda(formulario)
    setSubiendo(false)
    if (!resultado.ok) return toast.error(resultado.error)
    insertar(`![Describí la imagen](${resultado.url})`)
    toast.success("Imagen agregada al texto. Cambiá «Describí la imagen» por lo que muestra.")
  }

  const publicada = guia.estado === "published"
  const util = guia.utiles + guia.noUtiles > 0 ? `${Math.round((guia.utiles / (guia.utiles + guia.noUtiles)) * 100)}% le sirvió` : "Sin votos"

  return (
    <div className="flex flex-col gap-block pb-chapter">
      <PageHeader
        title={d.titulo || "Guía sin título"}
        back={
          <EnlaceDelBackoffice href={backofficeHref("ayuda")}>
            <Icon icon={ChevronLeft} /> Centro de ayuda
          </EnlaceDelBackoffice>
        }
        meta={
          <span className="flex flex-wrap items-center gap-snug text-meta text-ink-muted">
            {publicada ? (
              <Badge tone="ok" size="compact">
                Publicada
              </Badge>
            ) : (
              <Badge tone="neutral" size="compact">
                Borrador
              </Badge>
            )}
            <span>{guia.vistas} vistas en 30 días</span>
            <span>· {util}</span>
            <span>· Último cambio {formatArgentinaTableDate(guia.actualizadaEn)}</span>
          </span>
        }
        actions={
          <>
            {publicada ? (
              <Button variant="outline" asChild>
                <a href={`/ayuda/${guia.slug}`} target="_blank" rel="noreferrer">
                  <Icon icon={ExternalLink} /> Ver en la app
                </a>
              </Button>
            ) : null}
            <Button variant="ghost" onClick={() => setBorrar(true)}>
              <Icon icon={Trash2} /> Borrar
            </Button>
          </>
        }
      />
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <div className="grid gap-chapter lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col gap-group">
          <Field label="Título" required description="Como lo buscaría alguien: «Cómo certificar tareas», no «Certificaciones».">
            <Input value={d.titulo} maxLength={120} onChange={(e) => setD({ ...d, titulo: e.target.value })} />
          </Field>
          <Field label="Resumen" optional description="Una línea: se ve en la lista y ayuda a la búsqueda.">
            <Input value={d.resumen} maxLength={240} onChange={(e) => setD({ ...d, resumen: e.target.value })} />
          </Field>

          <div className="flex flex-col gap-snug">
            <div className="flex flex-wrap items-center justify-between gap-snug">
              <span className="text-label">Texto de la guía</span>
              <span className="flex items-center gap-snug">
                <Button variant="outline" size="compact" loading={subiendo} loadingLabel="Subiendo" onClick={() => archivoRef.current?.click()}>
                  <Icon icon={ImagePlus} size="xs" /> Imagen
                </Button>
                <input
                  ref={archivoRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden
                  onChange={(e) => {
                    const archivo = e.target.files?.[0]
                    e.target.value = ""
                    if (archivo) void subir(archivo)
                  }}
                />
                <span className="lg:hidden">
                  <Segmented
                    label="Ver"
                    size="compact"
                    value={vista}
                    onValueChange={(v) => setVista(v as "escribir" | "vista")}
                    options={[
                      { value: "escribir", label: "Escribir" },
                      { value: "vista", label: "Vista previa" },
                    ]}
                  />
                </span>
              </span>
            </div>
            <div className="grid gap-group lg:grid-cols-2">
              <Textarea
                ref={cuerpoRef}
                aria-label="Texto de la guía"
                value={d.cuerpo}
                rows={22}
                onChange={(e) => setD({ ...d, cuerpo: e.target.value })}
                className={vista === "vista" ? "max-lg:hidden font-mono text-meta" : "font-mono text-meta"}
                placeholder={"Contá en pasos cortos cómo se hace.\n\n1. Entrá a …\n2. Tocá …"}
              />
              <div
                className={`${vista === "escribir" ? "max-lg:hidden" : ""} min-h-64 overflow-auto rounded-surface border border-line bg-canvas-raised p-group`}
                aria-label="Vista previa"
              >
                {d.cuerpo.trim() ? (
                  <TextoDeGuia cuerpo={d.cuerpo} />
                ) : (
                  <p className="text-body text-ink-muted">Acá vas a ver cómo queda.</p>
                )}
              </div>
            </div>
            <details className="text-meta text-ink-muted">
              <summary className="cursor-pointer">Cómo dar formato</summary>
              <ul className="mt-related flex flex-col gap-related font-mono">
                {AYUDA_DEL_FORMATO.map((linea) => (
                  <li key={linea}>{linea}</li>
                ))}
              </ul>
            </details>
          </div>
        </div>

        <aside className="flex flex-col gap-group">
          <Field label="Tema" required>
            <Select value={d.temaId} onValueChange={(v) => setD({ ...d, temaId: v })}>
              {temas.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.titulo}
                </SelectItem>
              ))}
            </Select>
          </Field>
          <div className="flex flex-col gap-related">
            <span className="text-label">Para quién</span>
            <Segmented
              label="Para quién"
              value={d.audiencia}
              onValueChange={(v) => setD({ ...d, audiencia: v as Audiencia })}
              options={[
                { value: "equipo", label: "Equipo" },
                { value: "cliente", label: "Clientes" },
                { value: "todos", label: "Todos" },
              ]}
            />
          </div>
          <fieldset className="flex flex-col gap-related">
            <legend className="text-label">Aparece primero en</legend>
            <p className="text-meta text-ink-muted">Al abrir «Ayuda» desde estas pantallas, la guía sale arriba.</p>
            <div className="mt-related flex flex-col gap-related">
              {PANTALLAS_DE_AYUDA.map((p) => {
                const marcada = d.pantallas.includes(p.clave)
                return (
                  <label key={p.clave} className="flex items-center gap-snug text-body">
                    <Checkbox
                      checked={marcada}
                      onCheckedChange={(v) =>
                        setD({ ...d, pantallas: v === true ? [...d.pantallas, p.clave] : d.pantallas.filter((x) => x !== p.clave) })
                      }
                    />
                    {p.etiqueta}
                  </label>
                )
              })}
            </div>
          </fieldset>
          <Field label="Destacada en la portada" description="Hasta 4 guías, en este orden. Si el lugar estaba ocupado, la otra deja de estar destacada.">
            <Select value={d.destacada ? String(d.destacada) : "no"} onValueChange={(v) => setD({ ...d, destacada: v === "no" ? null : Number(v) })}>
              <SelectItem value="no">No</SelectItem>
              {[1, 2, 3, 4].map((n) => {
                const ocupada = guias.find((g) => g.destacada === n && g.id !== guia.id)
                return (
                  <SelectItem key={n} value={String(n)}>
                    {`Lugar ${n}${ocupada ? ` (hoy: ${ocupada.titulo})` : ""}`}
                  </SelectItem>
                )
              })}
            </Select>
          </Field>
          <Field label="Orden dentro del tema" description="De menor a mayor.">
            <Input type="number" value={d.orden} onChange={(e) => setD({ ...d, orden: Number(e.target.value) })} className="w-32" />
          </Field>

          <div className="flex flex-col gap-snug border-t border-line pt-group">
            {publicada ? (
              <>
                <Button loading={guardando === "guardar"} disabled={!cambiado || guardando !== null} onClick={() => void guardar("published", "guardar")}>
                  Guardar cambios
                </Button>
                <Button variant="outline" loading={guardando === "despublicar"} disabled={guardando !== null} onClick={() => void guardar("draft", "despublicar")}>
                  Pasar a borrador
                </Button>
                <p className="text-meta text-ink-muted">Los cambios se ven en la ayuda apenas los guardás.</p>
              </>
            ) : (
              <>
                <Button loading={guardando === "publicar"} disabled={guardando !== null} onClick={() => void guardar("published", "publicar")}>
                  Publicar
                </Button>
                <Button variant="outline" loading={guardando === "guardar"} disabled={!cambiado || guardando !== null} onClick={() => void guardar("draft", "guardar")}>
                  Guardar borrador
                </Button>
                <p className="text-meta text-ink-muted">En borrador no la ve nadie fuera del backoffice.</p>
              </>
            )}
            {cambiado ? <p className="text-meta text-ink-muted">Tenés cambios sin guardar.</p> : null}
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={borrar}
        onOpenChange={setBorrar}
        title={`¿Borrar «${guia.titulo}»?`}
        description="Se borra la guía con sus vistas y votos. No se puede deshacer. Si solo querés ocultarla, pasala a borrador."
        confirmLabel="Borrar guía"
        tone="danger"
        onConfirm={async () => {
          const resultado = await borrarGuia(guia.id)
          if (!resultado.ok) return void toast.error(resultado.error)
          toast.success("Guía borrada.")
          await queryClient.invalidateQueries({ queryKey: backofficeQueryKeys.ayuda })
          irEnElBackoffice(backofficeHref("ayuda"))
        }}
      />
    </div>
  )
}
