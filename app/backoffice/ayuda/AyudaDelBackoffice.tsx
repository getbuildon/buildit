"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { CircleHelp, FilePlus2, MessageSquareWarning, Pencil, Plus, SearchX, Trash2 } from "lucide-react"
import { useMemo, useState } from "react"

import { borrarTema, crearGuia, leerConsultasDeAyuda, guardarContactoDeAyuda, guardarTema, type DatosDeTema } from "@/app/backoffice/ayuda/actions"
import { irEnElBackoffice } from "@/components/backoffice-shell/BackofficeNavigationContext"
import { LinkAFicha } from "@/components/backoffice-shell/LinkAFicha"
import { useToast } from "@/components/ui/toast"
import { leerAyudaDelBackoffice, leerMetricasDeAyuda } from "@/lib/api/backoffice"
import { normalizar } from "@/lib/ayuda/buscar"
import { ICONOS_DE_TEMA, iconoDeTema } from "@/lib/ayuda/iconos"
import { ETIQUETAS_DE_AUDIENCIA, type Audiencia, type AyudaDelBackoffice as Datos, type GuiaDelBackoffice, type TemaDeAyuda } from "@/lib/ayuda/tipos"
import { BACKOFFICE_QUERY_GC_MS, BACKOFFICE_QUERY_STALE_MS, backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import { fichaHref } from "@/lib/backoffice/navigation"
import { formatArgentinaTableDate } from "@/lib/datetime/argentinaDateTime"
import { Badge } from "@/library/atoms/badge/Badge"
import { Button } from "@/library/atoms/button/Button"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { Input, Textarea } from "@/library/atoms/input/Input"
import { FormattedInput } from "@/library/molecules/formatted-input/FormattedInput"
import { errorDeMail, errorDeWhatsApp } from "@/lib/validaciones"
import { ConfirmDialog } from "@/library/molecules/confirm-dialog/ConfirmDialog"
import { Dialog, DialogContent } from "@/library/molecules/dialog/Dialog"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Field } from "@/library/molecules/field/Field"
import { Notice } from "@/library/molecules/notice/Notice"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { Select, SelectItem } from "@/library/molecules/select/Select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/library/molecules/tabs/Tabs"
import { DataTable, type DataTableColumn } from "@/library/organisms/data-table/DataTable"
import { ListToolbar } from "@/library/organisms/list-toolbar/ListToolbar"
import { MetricCard, MetricStrip } from "@/library/organisms/metric/Metric"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"

/** Centro de ayuda en el backoffice: las guías, sus temas, el contacto y lo que dicen los números. */
export function AyudaDelBackoffice() {
  const query = useQuery({
    queryKey: backofficeQueryKeys.ayuda,
    queryFn: leerAyudaDelBackoffice,
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
  })
  const [pestana, setPestana] = useState("guias")

  return (
    <div className="flex flex-col gap-block">
      <PageHeader
        title="Centro de ayuda"
        description="Las guías que ven el equipo y los clientes desde «Ayuda». Solo se ve lo publicado."
        actions={query.data ? <NuevaGuia temaId={undefined} /> : null}
      />
      {query.isError ? (
        <Notice
          tone="danger"
          action={
            <Button variant="outline" size="compact" onClick={() => void query.refetch()}>
              Reintentar
            </Button>
          }
        >
          No pudimos cargar el centro de ayuda.
        </Notice>
      ) : null}
      <Tabs value={pestana} onValueChange={setPestana}>
        <TabsList>
          <TabsTrigger value="guias">Guías</TabsTrigger>
          <TabsTrigger value="temas">Temas</TabsTrigger>
          <TabsTrigger value="contacto">Contacto</TabsTrigger>
          <TabsTrigger value="consultas">Consultas</TabsTrigger>
          <TabsTrigger value="metricas">Métricas</TabsTrigger>
        </TabsList>
        <TabsContent value="guias" className="pt-block">
          <Guias datos={query.data} cargando={query.isPending} />
        </TabsContent>
        <TabsContent value="temas" className="pt-block">
          {query.data ? <Temas datos={query.data} /> : null}
        </TabsContent>
        <TabsContent value="contacto" className="pt-block">
          {query.data ? <Contacto key={JSON.stringify(query.data.contacto)} datos={query.data} /> : null}
        </TabsContent>
        <TabsContent value="consultas" className="pt-block">
          <Consultas />
        </TabsContent>
        <TabsContent value="metricas" className="pt-block">
          <Metricas />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function NuevaGuia({ temaId, variante = "action" }: { temaId?: string; variante?: "action" | "outline" }) {
  const toast = useToast()
  const [creando, setCreando] = useState(false)
  return (
    <Button
      variant={variante}
      loading={creando}
      loadingLabel="Creando"
      onClick={async () => {
        setCreando(true)
        const resultado = await crearGuia(temaId)
        setCreando(false)
        if (!resultado.ok) return toast.error(resultado.error)
        irEnElBackoffice(fichaHref("ayuda", resultado.id))
      }}
    >
      <Icon icon={FilePlus2} /> Nueva guía
    </Button>
  )
}

/* ------------------------------------------------------------------ Guías */

function Guias({ datos, cargando }: { datos: Datos | undefined; cargando: boolean }) {
  const [texto, setTexto] = useState("")
  const [estado, setEstado] = useState("todas")
  const [tema, setTema] = useState("todos")
  const nombreDeTema = useMemo(() => new Map((datos?.temas ?? []).map((t) => [t.id, t.titulo])), [datos])

  const filas = (datos?.guias ?? []).filter((g) => {
    if (estado !== "todas" && g.estado !== estado) return false
    if (tema !== "todos" && g.temaId !== tema) return false
    if (texto.trim() && !normalizar(`${g.titulo} ${g.resumen ?? ""}`).includes(normalizar(texto.trim()))) return false
    return true
  })
  const cuantas = (e: string) => (datos?.guias ?? []).filter((g) => e === "todas" || g.estado === e).length

  const columnas: DataTableColumn<GuiaDelBackoffice>[] = [
    {
      key: "titulo",
      header: "Guía",
      sortValue: (g) => g.titulo,
      cell: (g) => (
        <span className="flex min-w-0 flex-col">
          <LinkAFicha tipo="ayuda" id={g.id}>
            {g.titulo}
          </LinkAFicha>
          {g.resumen ? <span className="text-meta text-ink-muted">{g.resumen}</span> : null}
        </span>
      ),
    },
    {
      key: "tema",
      header: "Tema",
      sortValue: (g) => nombreDeTema.get(g.temaId) ?? "",
      cell: (g) => nombreDeTema.get(g.temaId) ?? "—",
      hideBelow: "md",
    },
    {
      key: "para",
      header: "Para",
      sortValue: (g) => g.audiencia,
      cell: (g) => ETIQUETAS_DE_AUDIENCIA[g.audiencia],
      hideBelow: "lg",
    },
    {
      key: "estado",
      header: "Estado",
      sortValue: (g) => g.estado,
      cell: (g) =>
        g.estado === "published" ? (
          <Badge tone="ok" size="compact">
            Publicada
          </Badge>
        ) : (
          <Badge tone="neutral" size="compact">
            Borrador
          </Badge>
        ),
    },
    {
      key: "destacada",
      header: "Destacada",
      align: "end",
      sortValue: (g) => g.destacada ?? 99,
      cell: (g) => (g.destacada ? `Lugar ${g.destacada}` : <span className="text-ink-muted">—</span>),
      hideBelow: "lg",
    },
    {
      key: "vistas",
      header: "Vistas (30 días)",
      align: "end",
      sortValue: (g) => g.vistas,
      cell: (g) => g.vistas,
      hideBelow: "md",
    },
    {
      key: "util",
      header: "Le sirvió",
      align: "end",
      sortValue: (g) => (g.utiles + g.noUtiles > 0 ? g.utiles / (g.utiles + g.noUtiles) : -1),
      cell: (g) =>
        g.utiles + g.noUtiles > 0 ? (
          <span title={`${g.utiles} sí · ${g.noUtiles} no`}>{Math.round((g.utiles / (g.utiles + g.noUtiles)) * 100)}%</span>
        ) : (
          <span className="text-ink-muted">—</span>
        ),
      hideBelow: "sm",
    },
    {
      key: "cambio",
      header: "Último cambio",
      sortValue: (g) => g.actualizadaEn,
      cell: (g) => formatArgentinaTableDate(g.actualizadaEn),
      hideBelow: "lg",
    },
  ]

  return (
    <div className="flex flex-col gap-group">
      <ListToolbar
        search={{
          value: texto,
          onChange: setTexto,
          placeholder: "Buscar guía",
          label: "Buscar guía",
        }}
        count={`${filas.length} ${filas.length === 1 ? "guía" : "guías"}`}
        filters={
          <>
            <Segmented
              label="Estado"
              value={estado}
              onValueChange={setEstado}
              options={[
                { value: "todas", label: "Todas", count: cuantas("todas") },
                {
                  value: "published",
                  label: "Publicadas",
                  count: cuantas("published"),
                },
                {
                  value: "draft",
                  label: "Borradores",
                  count: cuantas("draft"),
                },
              ]}
            />
            <Select aria-label="Tema" value={tema} onValueChange={setTema} size="compact" className="w-48">
              <SelectItem value="todos">Todos los temas</SelectItem>
              {(datos?.temas ?? []).map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.titulo}
                </SelectItem>
              ))}
            </Select>
          </>
        }
      />
      <DataTable
        caption="Guías del centro de ayuda"
        columns={columnas}
        rows={filas}
        getRowId={(g) => g.id}
        loading={cargando}
        defaultSort={{ key: "titulo", direction: "asc" }}
        empty={
          <EmptyState
            icon={CircleHelp}
            title={datos?.guias.length ? "No hay guías con esos filtros" : "Todavía no hay guías"}
            description={datos?.temas.length ? undefined : "Empezá creando un tema en la pestaña «Temas»."}
            action={datos?.temas.length ? <NuevaGuia variante="outline" /> : null}
            size="compact"
          />
        }
      />
    </div>
  )
}

/* ------------------------------------------------------------------ Temas */

const OPCIONES_DE_AUDIENCIA: { value: Audiencia; label: string }[] = [
  { value: "equipo", label: "Equipo" },
  { value: "cliente", label: "Clientes" },
  { value: "todos", label: "Todos" },
]

function Temas({ datos }: { datos: Datos }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [editando, setEditando] = useState<TemaDeAyuda | "nuevo" | null>(null)
  const [borrando, setBorrando] = useState<TemaDeAyuda | null>(null)
  const cuantas = (id: string) => datos.guias.filter((g) => g.temaId === id).length
  const releer = () => queryClient.invalidateQueries({ queryKey: backofficeQueryKeys.ayuda })

  const columnas: DataTableColumn<TemaDeAyuda>[] = [
    {
      key: "titulo",
      header: "Tema",
      cell: (t) => (
        <span className="flex items-start gap-snug">
          <Icon icon={iconoDeTema(t.icono)} size="sm" className="mt-0.5 shrink-0 text-ink-muted" />
          <span className="flex flex-col">
            <span className="text-label">{t.titulo}</span>
            {t.descripcion ? <span className="text-meta text-ink-muted">{t.descripcion}</span> : null}
          </span>
        </span>
      ),
    },
    {
      key: "para",
      header: "Para",
      cell: (t) => ETIQUETAS_DE_AUDIENCIA[t.audiencia],
      hideBelow: "sm",
    },
    { key: "guias", header: "Guías", align: "end", cell: (t) => cuantas(t.id) },
    {
      key: "orden",
      header: "Orden",
      align: "end",
      cell: (t) => t.orden,
      hideBelow: "md",
    },
  ]

  return (
    <div className="flex flex-col gap-group">
      <ListToolbar
        count={`${datos.temas.length} ${datos.temas.length === 1 ? "tema" : "temas"}`}
        actions={
          <Button variant="outline" onClick={() => setEditando("nuevo")}>
            <Icon icon={Plus} /> Nuevo tema
          </Button>
        }
      />
      <DataTable
        caption="Temas del centro de ayuda"
        columns={columnas}
        rows={datos.temas}
        getRowId={(t) => t.id}
        rowActions={(t) => (
          <span className="flex gap-related">
            <IconButton icon={Pencil} label={`Editar ${t.titulo}`} size="compact" onClick={() => setEditando(t)} />
            <IconButton icon={Trash2} label={`Borrar ${t.titulo}`} size="compact" onClick={() => setBorrando(t)} />
          </span>
        )}
        empty={
          <EmptyState icon={CircleHelp} title="Todavía no hay temas" description="Los temas agrupan las guías: «Primeros pasos», «En obra»…" size="compact" />
        }
      />
      {editando ? (
        <DialogoDeTema
          tema={editando === "nuevo" ? null : editando}
          ordenSugerido={(datos.temas.at(-1)?.orden ?? 0) + 10}
          alCerrar={() => setEditando(null)}
          alGuardar={() => {
            setEditando(null)
            void releer()
          }}
        />
      ) : null}
      <ConfirmDialog
        open={borrando !== null}
        onOpenChange={(abierto) => (abierto ? undefined : setBorrando(null))}
        title={`¿Borrar el tema «${borrando?.titulo ?? ""}»?`}
        description="Solo se puede borrar un tema sin guías. No se puede deshacer."
        confirmLabel="Borrar tema"
        tone="danger"
        onConfirm={async () => {
          if (!borrando) return
          const resultado = await borrarTema(borrando.id)
          if (!resultado.ok) return void toast.error(resultado.error)
          toast.success("Tema borrado.")
          setBorrando(null)
          void releer()
        }}
      />
    </div>
  )
}

function DialogoDeTema({
  tema,
  ordenSugerido,
  alCerrar,
  alGuardar,
}: {
  tema: TemaDeAyuda | null
  ordenSugerido: number
  alCerrar: () => void
  alGuardar: () => void
}) {
  const toast = useToast()
  const [datos, setDatos] = useState<DatosDeTema>({
    titulo: tema?.titulo ?? "",
    descripcion: tema?.descripcion ?? "",
    audiencia: tema?.audiencia ?? "todos",
    orden: tema?.orden ?? ordenSugerido,
    icono: tema?.icono ?? null,
  })
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const guardar = async () => {
    setGuardando(true)
    setError(null)
    const resultado = await guardarTema(tema?.id ?? null, datos)
    setGuardando(false)
    if (!resultado.ok) return setError(resultado.error)
    toast.success(tema ? "Tema guardado." : "Tema creado.")
    alGuardar()
  }
  return (
    <Dialog open onOpenChange={(abierto) => (abierto ? undefined : alCerrar())}>
      <DialogContent
        title={tema ? "Editar tema" : "Nuevo tema"}
        size="narrow"
        footer={
          <>
            <Button variant="ghost" onClick={alCerrar}>
              Cancelar
            </Button>
            <Button loading={guardando} onClick={() => void guardar()}>
              Guardar
            </Button>
          </>
        }
      >
        <form
          className="flex flex-col gap-group"
          onSubmit={(event) => {
            event.preventDefault()
            void guardar()
          }}
        >
          <Field label="Nombre" required error={error ?? undefined}>
            <Input value={datos.titulo} onChange={(e) => setDatos({ ...datos, titulo: e.target.value })} placeholder="Ej. Primeros pasos" autoFocus />
          </Field>
          <Field label="Ícono">
            <Select value={datos.icono ?? "ninguno"} onValueChange={(v) => setDatos({ ...datos, icono: v === "ninguno" ? null : v })}>
              <SelectItem value="ninguno">Signo de pregunta (el de siempre)</SelectItem>
              {ICONOS_DE_TEMA.map((i) => (
                <SelectItem key={i.nombre} value={i.nombre}>
                  <span className="flex items-center gap-snug">
                    <Icon icon={i.icono} size="xs" /> {i.etiqueta}
                  </span>
                </SelectItem>
              ))}
            </Select>
          </Field>
          <Field label="Descripción" optional description="Se ve debajo del nombre en el centro de ayuda.">
            <Textarea value={datos.descripcion} rows={2} onChange={(e) => setDatos({ ...datos, descripcion: e.target.value })} />
          </Field>
          <div className="flex flex-col gap-related">
            <span className="text-label">Para quién</span>
            <Segmented
              label="Para quién"
              value={datos.audiencia}
              onValueChange={(v) => setDatos({ ...datos, audiencia: v as Audiencia })}
              options={OPCIONES_DE_AUDIENCIA}
            />
          </div>
          <Field label="Orden" description="Los temas se muestran de menor a mayor.">
            <Input type="number" value={datos.orden} onChange={(e) => setDatos({ ...datos, orden: Number(e.target.value) })} className="w-32" />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ Contacto */

function Contacto({ datos }: { datos: Datos }) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [whatsapp, setWhatsapp] = useState(datos.contacto.whatsapp ?? "")
  const [email, setEmail] = useState(datos.contacto.email ?? "")
  const [horario, setHorario] = useState(datos.contacto.horario ?? "")
  const [error, setError] = useState<string | null>(null)
  const [errores, setErrores] = useState<{ whatsapp?: string; email?: string }>({})
  const [guardando, setGuardando] = useState(false)
  return (
    <form
      noValidate
      className="flex max-w-reading flex-col gap-group"
      onSubmit={async (event) => {
        event.preventDefault()
        const nuevos = { whatsapp: errorDeWhatsApp(whatsapp), email: errorDeMail(email, { obligatorio: false }) }
        setErrores(nuevos)
        if (nuevos.whatsapp || nuevos.email) return
        setGuardando(true)
        setError(null)
        const resultado = await guardarContactoDeAyuda({
          whatsapp,
          email,
          horario,
        })
        setGuardando(false)
        if (!resultado.ok) return setError(resultado.error)
        toast.success("Contacto guardado.")
        void queryClient.invalidateQueries({
          queryKey: backofficeQueryKeys.ayuda,
        })
      }}
    >
      <p className="text-body text-ink-muted">
        Aparece al pie de la ayuda («¿No encontraste lo que buscabas?»). El mensaje sale con la pantalla, la dirección y el correo de quien escribe. Si un dato
        queda vacío, ese botón no se muestra.
      </p>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Field label="WhatsApp" optional error={errores.whatsapp} description="Con código de país y de área. Ej. +54 9 11 1234 5678.">
        <FormattedInput
          format="phone"
          value={whatsapp}
          autoComplete="off"
          placeholder="+54 9 11 1234 5678"
          onValueChange={(valor) => {
            setWhatsapp(valor)
            setErrores((previos) => ({ ...previos, whatsapp: undefined }))
          }}
        />
      </Field>
      <Field label="Mail" optional error={errores.email}>
        <FormattedInput
          format="email"
          value={email}
          autoComplete="off"
          placeholder="soporte@getbuildon.com"
          onValueChange={(valor) => {
            setEmail(valor)
            setErrores((previos) => ({ ...previos, email: undefined }))
          }}
        />
      </Field>
      <Field label="Horario de atención" optional description="Se ve debajo de los botones.">
        <Input value={horario} onChange={(e) => setHorario(e.target.value)} placeholder="Lunes a viernes de 9 a 18 h" />
      </Field>
      <Button type="submit" loading={guardando} className="self-start">
        Guardar contacto
      </Button>
    </form>
  )
}

/* ------------------------------------------------------------------ Consultas */

const MOTIVOS_DE_CONSULTA = { problema: "Problema", duda: "Duda", sugerencia: "Sugerencia" } as const

function Consultas() {
  const query = useQuery({
    queryKey: [...backofficeQueryKeys.ayuda, "consultas"],
    queryFn: leerConsultasDeAyuda,
    staleTime: 60_000,
    gcTime: BACKOFFICE_QUERY_GC_MS,
  })
  if (query.isError) return <Notice tone="danger">No pudimos cargar las consultas.</Notice>
  if (!query.data) return <p className="text-body text-ink-muted">Cargando…</p>
  if (query.data.length === 0) {
    return (
      <EmptyState
        icon={MessageSquareWarning}
        title="Todavía no llegaron consultas"
        description="Las que manden desde «Contacto» del centro de ayuda aparecen acá y llegan por mail."
        size="compact"
      />
    )
  }
  return (
    <ul className="flex max-w-reading flex-col gap-snug">
      {query.data.map((c) => (
        <li key={c.id} className="flex flex-col gap-snug rounded-surface border border-line p-group">
          <div className="flex flex-wrap items-center gap-snug">
            <Badge tone={c.motivo === "problema" ? "caution" : c.motivo === "duda" ? "info" : "neutral"} size="compact">
              {MOTIVOS_DE_CONSULTA[c.motivo]}
            </Badge>
            <span className="text-label">{c.nombre ?? c.email}</span>
            <span className="ml-auto text-meta text-ink-muted">{formatArgentinaTableDate(c.fecha)}</span>
          </div>
          <p className="text-body whitespace-pre-line">{c.mensaje}</p>
          <p className="text-meta text-ink-muted">
            {[c.obra, c.pantalla].filter(Boolean).join(" · ") || "Desde el centro de ayuda"}
            {c.enviadaPorMail ? "" : " · No se pudo mandar por mail"}
          </p>
          <Button variant="outline" size="compact" asChild className="self-start">
            <a href={`mailto:${c.email}?subject=${encodeURIComponent("Tu consulta a BuildOn")}`}>Responder a {c.email}</a>
          </Button>
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------------------------------------------ Métricas */

function Metricas() {
  const query = useQuery({
    queryKey: backofficeQueryKeys.metricasDeAyuda,
    queryFn: leerMetricasDeAyuda,
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
  })
  const datos = query.data
  if (query.isError) return <Notice tone="danger">No pudimos cargar las métricas.</Notice>
  if (!datos) return <p className="text-body text-ink-muted">Cargando…</p>
  const sinResultados = datos.sinResultados.reduce((suma, s) => suma + s.veces, 0)
  return (
    <div className="flex flex-col gap-block">
      <MetricStrip>
        <MetricCard label={`Búsquedas (últimos ${datos.dias} días)`} value={String(datos.busquedas)} />
        <MetricCard
          label="Sin resultados"
          value={String(sinResultados)}
          hint={datos.busquedas > 0 ? `${Math.round((sinResultados / datos.busquedas) * 100)}% de las búsquedas` : undefined}
        />
        <MetricCard label="Comentarios «no me sirvió»" value={String(datos.comentarios.length)} />
      </MetricStrip>
      <section className="flex flex-col gap-snug" aria-labelledby="sin-resultados">
        <div className="flex flex-col gap-related">
          <h2 id="sin-resultados" className="text-section">
            Lo que buscaron y no encontraron
          </h2>
          <p className="text-body text-ink-muted">Son las guías que conviene escribir primero.</p>
        </div>
        {datos.sinResultados.length === 0 ? (
          <EmptyState icon={SearchX} title="Ninguna búsqueda sin resultados" size="compact" />
        ) : (
          <DataTable
            caption="Búsquedas sin resultados"
            rows={datos.sinResultados}
            getRowId={(s) => s.texto}
            density="compact"
            columns={[
              { key: "texto", header: "Buscaron", cell: (s) => `«${s.texto}»` },
              {
                key: "veces",
                header: "Veces",
                align: "end",
                cell: (s) => s.veces,
              },
              {
                key: "ultima",
                header: "Última vez",
                cell: (s) => formatArgentinaTableDate(s.ultima),
                hideBelow: "sm",
              },
            ]}
          />
        )}
      </section>
      <section className="flex flex-col gap-snug" aria-labelledby="comentarios">
        <h2 id="comentarios" className="text-section">
          Qué les faltó
        </h2>
        {datos.comentarios.length === 0 ? (
          <EmptyState icon={MessageSquareWarning} title="Todavía no hay comentarios" size="compact" />
        ) : (
          <ul className="flex flex-col gap-snug">
            {datos.comentarios.map((c, i) => (
              <li key={i} className="flex flex-col gap-related rounded-surface border border-line p-group">
                <span className="flex flex-wrap items-baseline justify-between gap-snug">
                  <LinkAFicha tipo="ayuda" id={c.guiaId}>
                    {c.titulo}
                  </LinkAFicha>
                  <span className="text-meta text-ink-muted">{formatArgentinaTableDate(c.fecha)}</span>
                </span>
                <p className="text-body">{c.comentario}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
