"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { ChevronLeft, ExternalLink, SearchX, Trash2 } from "lucide-react"
import dynamic from "next/dynamic"
import { useState } from "react"

import { borrarGuia, guardarGuia, subirImagenDeAyuda, type DatosDeGuia } from "@/app/backoffice/ayuda/actions"
import { EsqueletoDeSeccion } from "@/app/backoffice/skeletons/EsqueletoDeSeccion"
import { irEnElBackoffice } from "@/components/backoffice-shell/BackofficeNavigationContext"
import { EnlaceDelBackoffice } from "@/components/backoffice-shell/LinkAFicha"
import { useToast } from "@/components/ui/toast"
import { leerAyudaDelBackoffice } from "@/lib/api/backoffice"
import { documentoDesdeMarkdown, markdownDesdeDocumento, type Nodo } from "@/lib/ayuda/documentoDeGuia"
import { PANTALLAS_DE_AYUDA } from "@/lib/ayuda/pantallas"
import type { Audiencia, GuiaDelBackoffice, TemaDeAyuda } from "@/lib/ayuda/tipos"
import { BACKOFFICE_QUERY_GC_MS, BACKOFFICE_QUERY_STALE_MS, backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { backofficeHref } from "@/lib/backoffice/navigation"
import { formatArgentinaTableDate } from "@/lib/datetime/argentinaDateTime"
import { Badge } from "@/library/atoms/badge/Badge"
import { Button } from "@/library/atoms/button/Button"
import { Checkbox } from "@/library/atoms/checkbox/Checkbox"
import { Icon } from "@/library/atoms/icon/Icon"
import { Input } from "@/library/atoms/input/Input"
import { ConfirmDialog } from "@/library/molecules/confirm-dialog/ConfirmDialog"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Field } from "@/library/molecules/field/Field"
import { Notice } from "@/library/molecules/notice/Notice"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { Select, SelectItem } from "@/library/molecules/select/Select"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"

/** El editor visual solo se baja al abrir una guía. */
const RichTextEditor = dynamic(() => import("@/library/organisms/rich-text-editor/RichTextEditor").then((m) => m.RichTextEditor), {
  ssr: false,
  loading: () => <Skeleton className="h-[28rem] w-full rounded-surface" />,
})

/** Editar una guía: texto con formato visual, a quién va, en qué pantallas aparece y si está publicada. */
export function EditorDeGuia({ id }: { id: string }) {
  const query = useQuery({
    queryKey: backofficeQueryKeys.ayuda,
    queryFn: leerAyudaDelBackoffice,
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
    // Al abrir una guía se vuelve a leer: si se acaba de crear, la lista guardada todavía no la tiene.
    refetchOnMount: "always",
  })
  const guia = query.data?.guias.find((g) => g.id === id)
  if (guia && query.data) return <Formulario key={guia.id + guia.actualizadaEn} guia={guia} temas={query.data.temas} guias={query.data.guias} />
  if (query.isPending || query.isFetching) return <EsqueletoDeSeccion />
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

function Formulario({ guia, temas, guias }: { guia: GuiaDelBackoffice; temas: TemaDeAyuda[]; guias: GuiaDelBackoffice[] }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  // El documento del editor sale una vez del texto guardado; después manda el editor.
  const [documento] = useState(() => documentoDesdeMarkdown(guia.cuerpo))
  // El texto guardado, pasado por el editor: así abrir y no tocar nada no cuenta como cambio.
  const [cuerpoOriginal] = useState(() => markdownDesdeDocumento(documentoDesdeMarkdown(guia.cuerpo)))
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
  const [borrar, setBorrar] = useState(false)

  const cambiado =
    d.titulo !== guia.titulo ||
    d.resumen !== (guia.resumen ?? "") ||
    d.cuerpo !== cuerpoOriginal ||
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

  const subir = async (archivo: File): Promise<string | null> => {
    const formulario = new FormData()
    formulario.set("archivo", archivo)
    const resultado = await subirImagenDeAyuda(formulario)
    if (!resultado.ok) {
      toast.error(resultado.error)
      return null
    }
    return resultado.url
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
            <span className="text-label">Texto de la guía</span>
            <RichTextEditor
              label="Texto de la guía"
              defaultValue={documento}
              onChange={(doc) => setD((actual) => ({ ...actual, cuerpo: markdownDesdeDocumento(doc as Nodo) }))}
              onUploadImage={subir}
              placeholder="Contá en pasos cortos cómo se hace. Arrastrá o pegá imágenes donde quieras."
            />
            <p className="text-meta text-ink-muted">
              Escribí «## » para un título, «- » para una lista o «1. » para pasos. Las imágenes van entre párrafos: arrastralas para moverlas.
            </p>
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
