"use client"

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query"
import { CircleCheck, CircleHelp, EyeOff, ExternalLink, FilePlus2, Mail, MessageSquareWarning, MoreHorizontal, Pencil, Plus, SearchX, Trash2 } from "lucide-react"
import { useMemo, useState } from "react"

import { borrarBusquedasSinResultado, borrarComentariosDeAyuda, borrarConsultasDeAyuda, borrarGuias, borrarTema, cambiarEstadoDeGuias, crearGuia, leerBusquedasSinResultado, leerComentariosDeAyuda, leerConsultasDeAyuda, leerResumenDeMetricas, guardarContactoDeAyuda, guardarTema, type DatosDeTema, type Pagina } from "@/app/backoffice/ayuda/actions"
import { irEnElBackoffice } from "@/components/backoffice-shell/BackofficeNavigationContext"
import { LinkAFicha } from "@/components/backoffice-shell/LinkAFicha"
import { Paginacion } from "@/components/backoffice-shell/Paginacion"
import { useToast } from "@/components/ui/toast"
import { leerAyudaDelBackoffice } from "@/lib/api/backoffice"
import { normalizar } from "@/lib/ayuda/buscar"
import { ICONOS_DE_TEMA, iconoDeTema } from "@/lib/ayuda/iconos"
import { PANTALLAS_DE_AYUDA } from "@/lib/ayuda/pantallas"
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
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/library/molecules/menu/Menu"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Field } from "@/library/molecules/field/Field"
import { Notice } from "@/library/molecules/notice/Notice"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { Select, SelectItem } from "@/library/molecules/select/Select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/library/molecules/tabs/Tabs"
import { DataTable, type DataTableColumn, type SortState } from "@/library/organisms/data-table/DataTable"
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
  const queryClient = useQueryClient()
  const [creando, setCreando] = useState(false)
  return (
    <Button
      variant={variante}
      loading={creando}
      loadingLabel="Creando"
      onClick={async () => {
        setCreando(true)
        const resultado = await crearGuia(temaId)
        if (!resultado.ok) {
          setCreando(false)
          return toast.error(resultado.error)
        }
        // Antes de abrirla, que la lista ya la tenga: si no, el editor no la encuentra.
        await queryClient.invalidateQueries({ queryKey: backofficeQueryKeys.ayuda })
        setCreando(false)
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
  const [pantalla, setPantalla] = useState("todas")
  const [orden, setOrden] = useState<SortState | undefined>({ key: "titulo", direction: "asc" })
  const [pagina, setPagina] = useState(1)
  const [elegidas, setElegidas] = useState<Set<string>>(new Set())
  const [aBorrar, setABorrar] = useState<GuiaDelBackoffice[] | null>(null)
  const queryClient = useQueryClient()
  const toast = useToast()
  const releer = () => queryClient.invalidateQueries({ queryKey: backofficeQueryKeys.ayuda })
  const guiasElegidas = (datos?.guias ?? []).filter((g) => elegidas.has(g.id))

  const cambiarEstado = async (guias: GuiaDelBackoffice[], nuevo: "published" | "draft") => {
    const resultado = await cambiarEstadoDeGuias(
      guias.map((g) => g.id),
      nuevo,
    ).catch(() => ({ ok: false as const, error: "No pudimos cambiar las guías. Probá de nuevo." }))
    if (!resultado.ok) return void toast.error(resultado.error)
    const una = resultado.cambiadas === 1
    if (resultado.cambiadas > 0) {
      toast.success(
        nuevo === "published"
          ? `${una ? "Guía publicada" : `${resultado.cambiadas} guías publicadas`}: ya se ven en la ayuda.`
          : `${una ? "La guía volvió" : `${resultado.cambiadas} guías volvieron`} a borrador.`,
      )
    }
    if (resultado.sinTexto > 0) {
      toast.error(resultado.sinTexto === 1 ? "Una guía no tiene texto: quedó en borrador." : `${resultado.sinTexto} guías no tienen texto: quedaron en borrador.`)
    }
    setElegidas(new Set())
    void releer()
  }
  /** Cada filtro nuevo vuelve a la primera página. */
  const filtrar = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPagina(1)
  }
  const nombreDeTema = useMemo(() => new Map((datos?.temas ?? []).map((t) => [t.id, t.titulo])), [datos])

  const filas = (datos?.guias ?? []).filter((g) => {
    if (estado !== "todas" && g.estado !== estado) return false
    if (tema !== "todos" && g.temaId !== tema) return false
    if (pantalla === "ninguna" && g.pantallas.length > 0) return false
    if (pantalla !== "todas" && pantalla !== "ninguna" && !g.pantallas.includes(pantalla)) return false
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

  const columnaDeOrden = columnas.find((c) => c.key === orden?.key)
  const ordenadas =
    orden && columnaDeOrden?.sortValue
      ? [...filas].sort((a, b) => (orden.direction === "asc" ? 1 : -1) * comparar(columnaDeOrden.sortValue!(a), columnaDeOrden.sortValue!(b)))
      : filas
  const paginas = Math.max(1, Math.ceil(ordenadas.length / GUIAS_POR_PAGINA))
  const paginaActual = Math.min(pagina, paginas)
  const visibles = ordenadas.slice((paginaActual - 1) * GUIAS_POR_PAGINA, paginaActual * GUIAS_POR_PAGINA)

  return (
    <div className="flex flex-col gap-group">
      <ListToolbar
        selection={{
          count: guiasElegidas.length,
          onClear: () => setElegidas(new Set()),
          actions: (
            <>
              <Button variant="outline" size="compact" onClick={() => void cambiarEstado(guiasElegidas, "published")}>
                <Icon icon={CircleCheck} size="xs" /> Publicar
              </Button>
              <Button variant="outline" size="compact" onClick={() => void cambiarEstado(guiasElegidas, "draft")}>
                <Icon icon={EyeOff} size="xs" /> Pasar a borrador
              </Button>
              <Button variant="outline" size="compact" onClick={() => setABorrar(guiasElegidas)}>
                <Icon icon={Trash2} size="xs" /> Borrar
              </Button>
            </>
          ),
        }}
        search={{
          value: texto,
          onChange: filtrar(setTexto),
          placeholder: "Buscar guía",
          label: "Buscar guía",
        }}
        count={`${filas.length} ${filas.length === 1 ? "guía" : "guías"}`}
        filters={
          <>
            <Select aria-label="Estado" value={estado} onValueChange={filtrar(setEstado)} size="compact" className="w-44">
              <SelectItem value="todas">{`Todas (${cuantas("todas")})`}</SelectItem>
              <SelectItem value="published">{`Publicadas (${cuantas("published")})`}</SelectItem>
              <SelectItem value="draft">{`Borradores (${cuantas("draft")})`}</SelectItem>
            </Select>
            <Select aria-label="Tema" value={tema} onValueChange={filtrar(setTema)} size="compact" className="w-48">
              <SelectItem value="todos">Todos los temas</SelectItem>
              {(datos?.temas ?? []).map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.titulo}
                </SelectItem>
              ))}
            </Select>
            <Select aria-label="Pantalla" value={pantalla} onValueChange={filtrar(setPantalla)} size="compact" className="w-52">
              <SelectItem value="todas">Todas las pantallas</SelectItem>
              {PANTALLAS_DE_AYUDA.map((p) => (
                <SelectItem key={p.clave} value={p.clave}>
                  {`${p.etiqueta} (${(datos?.guias ?? []).filter((g) => g.pantallas.includes(p.clave)).length})`}
                </SelectItem>
              ))}
              <SelectItem value="ninguna">Sin pantalla asignada</SelectItem>
            </Select>
          </>
        }
      />
      <DataTable
        caption="Guías del centro de ayuda"
        columns={columnas}
        rows={visibles}
        getRowId={(g) => g.id}
        loading={cargando}
        selectedIds={elegidas}
        onSelectionChange={setElegidas}
        rowActions={(g) => (
          <Menu>
            <MenuTrigger asChild>
              <IconButton icon={MoreHorizontal} label={`Acciones de ${g.titulo}`} size="compact" tooltip={false} />
            </MenuTrigger>
            <MenuContent>
              <MenuItem icon={Pencil} onSelect={() => irEnElBackoffice(fichaHref("ayuda", g.id))}>
                Editar
              </MenuItem>
              {g.estado === "published" ? (
                <>
                  <MenuItem icon={ExternalLink} onSelect={() => window.open(`/ayuda/${g.slug}`, "_blank", "noopener")}>
                    Ver en la app
                  </MenuItem>
                  <MenuItem icon={EyeOff} onSelect={() => void cambiarEstado([g], "draft")}>
                    Pasar a borrador
                  </MenuItem>
                </>
              ) : (
                <MenuItem icon={CircleCheck} onSelect={() => void cambiarEstado([g], "published")}>
                  Publicar
                </MenuItem>
              )}
              <MenuSeparator />
              <MenuItem icon={Trash2} tone="danger" onSelect={() => setABorrar([g])}>
                Borrar
              </MenuItem>
            </MenuContent>
          </Menu>
        )}
        sort={orden}
        onSortChange={(o) => {
          setOrden(o)
          setPagina(1)
        }}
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
      <Paginacion pagina={paginaActual} paginas={paginas} onCambiar={setPagina} />
      <ConfirmDialog
        open={aBorrar !== null}
        onOpenChange={(abierto) => {
          if (!abierto) setABorrar(null)
        }}
        title={aBorrar?.length === 1 ? `¿Borrar «${aBorrar[0].titulo}»?` : `¿Borrar ${aBorrar?.length ?? 0} guías?`}
        description={`Se ${aBorrar?.length === 1 ? "borra la guía" : "borran las guías"} con sus vistas y votos. No se puede deshacer. Si solo querés ocultarlas, pasalas a borrador.`}
        confirmLabel={aBorrar?.length === 1 ? "Borrar guía" : "Borrar guías"}
        tone="danger"
        onConfirm={async () => {
          const lista = aBorrar ?? []
          const resultado = await borrarGuias(lista.map((g) => g.id)).catch(() => ({ ok: false as const, error: "No pudimos borrar las guías. Probá de nuevo." }))
          if (!resultado.ok) return void toast.error(resultado.error)
          toast.success(resultado.borradas === 1 ? "Guía borrada." : `${resultado.borradas} guías borradas.`)
          setElegidas(new Set())
          setABorrar(null)
          await releer()
        }}
      />
    </div>
  )
}

const GUIAS_POR_PAGINA = 20

function comparar(a: unknown, b: unknown): number {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  if (typeof a === "number" && typeof b === "number") return a - b
  return String(a).localeCompare(String(b), "es", { sensitivity: "base", numeric: true })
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
  const toast = useToast()
  const lista = useListaDeMetricas("consultas", leerConsultasDeAyuda)
  const [aBorrar, setABorrar] = useState<string[] | null>(null)
  const filas = lista.query.data?.filas ?? []
  if (lista.query.isError) return <Notice tone="danger">No pudimos cargar las consultas.</Notice>
  return (
    <div className="flex flex-col gap-group">
      <ListToolbar
        count={lista.query.data ? `${lista.query.data.total} ${lista.query.data.total === 1 ? "consulta" : "consultas"}` : undefined}
        selection={{
          count: lista.elegidas.size,
          onClear: () => lista.setElegidas(new Set()),
          actions: (
            <Button variant="outline" size="compact" onClick={() => setABorrar([...lista.elegidas])}>
              <Icon icon={Trash2} size="xs" /> Borrar
            </Button>
          ),
        }}
      />
      <DataTable
        caption="Consultas del centro de ayuda"
        rows={filas}
        getRowId={(c) => c.id}
        loading={lista.query.isPending}
        selectedIds={lista.elegidas}
        onSelectionChange={lista.setElegidas}
        rowActions={(c) => (
          <Menu>
            <MenuTrigger asChild>
              <IconButton icon={MoreHorizontal} label={`Acciones de la consulta de ${c.nombre ?? c.email}`} size="compact" tooltip={false} />
            </MenuTrigger>
            <MenuContent>
              <MenuItem icon={Mail} onSelect={() => window.open(`mailto:${c.email}?subject=${encodeURIComponent("Tu consulta a BuildOn")}`, "_self")}>
                Responder por mail
              </MenuItem>
              <MenuSeparator />
              <MenuItem icon={Trash2} tone="danger" onSelect={() => setABorrar([c.id])}>
                Borrar
              </MenuItem>
            </MenuContent>
          </Menu>
        )}
        empty={
          <EmptyState
            icon={MessageSquareWarning}
            title="Todavía no llegaron consultas"
            description="Las que manden desde «Contacto» del centro de ayuda aparecen acá y llegan por mail."
            size="compact"
          />
        }
        columns={[
          {
            key: "motivo",
            header: "Motivo",
            width: "8rem",
            cell: (c) => (
              <Badge tone={c.motivo === "problema" ? "caution" : c.motivo === "duda" ? "info" : "neutral"} size="compact">
                {MOTIVOS_DE_CONSULTA[c.motivo]}
              </Badge>
            ),
          },
          {
            key: "de",
            header: "De",
            cell: (c) => (
              <span className="flex min-w-0 flex-col">
                <span className="text-label">{c.nombre ?? c.email}</span>
                {c.nombre ? <span className="text-meta text-ink-muted">{c.email}</span> : null}
              </span>
            ),
          },
          {
            key: "mensaje",
            header: "Mensaje",
            cell: (c) => (
              <span className="flex flex-col gap-related">
                <span className="whitespace-pre-line">{c.mensaje}</span>
                <span className="text-meta text-ink-muted">
                  {[c.obra, c.pantalla].filter(Boolean).join(" · ") || "Desde el centro de ayuda"}
                  {c.enviadaPorMail ? "" : " · No se pudo mandar por mail"}
                </span>
              </span>
            ),
            hideBelow: "md",
          },
          { key: "fecha", header: "Fecha", cell: (c) => formatArgentinaTableDate(c.fecha), hideBelow: "sm" },
        ]}
      />
      <Paginacion pagina={lista.pagina} paginas={lista.paginas} onCambiar={lista.setPagina} cargando={lista.query.isFetching} />
      <ConfirmDialog
        open={aBorrar !== null}
        onOpenChange={(abierto) => {
          if (!abierto) setABorrar(null)
        }}
        title={aBorrar?.length === 1 ? "¿Borrar la consulta?" : `¿Borrar ${aBorrar?.length ?? 0} consultas?`}
        description="Se borran del backoffice. No se puede deshacer; el mail que llegó a soporte queda."
        confirmLabel="Borrar"
        tone="danger"
        onConfirm={async () => {
          const resultado = await borrarConsultasDeAyuda(aBorrar ?? []).catch(() => ({ ok: false as const, error: "No pudimos borrar las consultas. Probá de nuevo." }))
          if (!resultado.ok) return void toast.error(resultado.error)
          toast.success(resultado.borradas === 1 ? "Consulta borrada." : `${resultado.borradas} consultas borradas.`)
          setABorrar(null)
          await lista.releer()
        }}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ Métricas */

function Metricas() {
  const resumen = useQuery({
    queryKey: [...backofficeQueryKeys.metricasDeAyuda, "resumen"],
    queryFn: () => leerResumenDeMetricas(),
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
  })
  const datos = resumen.data
  if (resumen.isError) return <Notice tone="danger">No pudimos cargar las métricas.</Notice>
  return (
    <div className="flex flex-col gap-block">
      <MetricStrip>
        <MetricCard label={`Búsquedas (últimos ${datos?.dias ?? 30} días)`} value={datos ? String(datos.busquedas) : "—"} />
        <MetricCard
          label="Sin resultados"
          value={datos ? String(datos.sinResultados) : "—"}
          hint={datos && datos.busquedas > 0 ? `${Math.round((datos.sinResultados / datos.busquedas) * 100)}% de las búsquedas` : undefined}
        />
        <MetricCard label="Comentarios «no me sirvió»" value={datos ? String(datos.comentarios) : "—"} />
      </MetricStrip>
      <BusquedasSinResultado />
      <ComentariosDeAyuda />
    </div>
  )
}

/** Lista de métricas por página, con selección y borrado. */
function useListaDeMetricas<T>(clave: string, leer: (pagina: number) => Promise<Pagina<T>>) {
  const [pagina, setPagina] = useState(1)
  const [elegidas, setElegidas] = useState<Set<string>>(new Set())
  const query = useQuery({
    queryKey: [...backofficeQueryKeys.metricasDeAyuda, clave, pagina],
    queryFn: () => leer(pagina),
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
    placeholderData: keepPreviousData,
  })
  const queryClient = useQueryClient()
  const releer = async () => {
    setElegidas(new Set())
    await queryClient.invalidateQueries({ queryKey: backofficeQueryKeys.metricasDeAyuda })
  }
  // Si se borró todo lo de la última página, volver a la anterior.
  const paginas = query.data?.paginas ?? 1
  const paginaActual = Math.min(pagina, paginas)
  return { query, pagina: paginaActual, paginas, setPagina, elegidas, setElegidas, releer }
}

function BusquedasSinResultado() {
  const toast = useToast()
  const lista = useListaDeMetricas("busquedas", leerBusquedasSinResultado)
  const [aBorrar, setABorrar] = useState<string[] | null>(null)
  const filas = lista.query.data?.filas ?? []
  return (
    <section className="flex flex-col gap-snug" aria-labelledby="sin-resultados">
      <div className="flex flex-col gap-related">
        <h2 id="sin-resultados" className="text-section">
          Lo que buscaron y no encontraron
        </h2>
        <p className="text-body text-ink-muted">Son las guías que conviene escribir primero. Cuando la escribas, borrá la búsqueda de la lista.</p>
      </div>
      <ListToolbar
        count={lista.query.data ? `${lista.query.data.total} ${lista.query.data.total === 1 ? "búsqueda" : "búsquedas"}` : undefined}
        selection={{
          count: lista.elegidas.size,
          onClear: () => lista.setElegidas(new Set()),
          actions: (
            <Button variant="outline" size="compact" onClick={() => setABorrar([...lista.elegidas])}>
              <Icon icon={Trash2} size="xs" /> Borrar
            </Button>
          ),
        }}
      />
      <DataTable
        caption="Búsquedas sin resultados"
        rows={filas}
        getRowId={(s) => s.texto}
        density="compact"
        loading={lista.query.isPending}
        selectedIds={lista.elegidas}
        onSelectionChange={lista.setElegidas}
        rowActions={(s) => <IconButton icon={Trash2} label={`Borrar «${s.texto}»`} size="compact" onClick={() => setABorrar([s.texto])} />}
        empty={<EmptyState icon={SearchX} title="Ninguna búsqueda sin resultados" size="compact" />}
        columns={[
          { key: "texto", header: "Buscaron", cell: (s) => `«${s.texto}»` },
          { key: "veces", header: "Veces", align: "end", cell: (s) => s.veces },
          { key: "ultima", header: "Última vez", cell: (s) => formatArgentinaTableDate(s.ultima), hideBelow: "sm" },
        ]}
      />
      <Paginacion pagina={lista.pagina} paginas={lista.paginas} onCambiar={lista.setPagina} cargando={lista.query.isFetching} />
      <ConfirmDialog
        open={aBorrar !== null}
        onOpenChange={(abierto) => {
          if (!abierto) setABorrar(null)
        }}
        title={aBorrar?.length === 1 ? `¿Borrar «${aBorrar[0]}»?` : `¿Borrar ${aBorrar?.length ?? 0} búsquedas?`}
        description="Salen de la lista y de los números de búsquedas sin resultado. Si alguien la vuelve a buscar y no encuentra nada, aparece de nuevo."
        confirmLabel="Borrar"
        tone="danger"
        onConfirm={async () => {
          const resultado = await borrarBusquedasSinResultado(aBorrar ?? []).catch(() => ({ ok: false as const, error: "No pudimos borrar las búsquedas. Probá de nuevo." }))
          if (!resultado.ok) return void toast.error(resultado.error)
          toast.success((aBorrar?.length ?? 0) === 1 ? "Búsqueda borrada." : `${aBorrar?.length} búsquedas borradas.`)
          setABorrar(null)
          await lista.releer()
        }}
      />
    </section>
  )
}

function ComentariosDeAyuda() {
  const toast = useToast()
  const lista = useListaDeMetricas("comentarios", leerComentariosDeAyuda)
  const [aBorrar, setABorrar] = useState<string[] | null>(null)
  const filas = lista.query.data?.filas ?? []
  return (
    <section className="flex flex-col gap-snug" aria-labelledby="comentarios">
      <h2 id="comentarios" className="text-section">
        Qué les faltó
      </h2>
      <ListToolbar
        count={lista.query.data ? `${lista.query.data.total} ${lista.query.data.total === 1 ? "comentario" : "comentarios"}` : undefined}
        selection={{
          count: lista.elegidas.size,
          onClear: () => lista.setElegidas(new Set()),
          actions: (
            <Button variant="outline" size="compact" onClick={() => setABorrar([...lista.elegidas])}>
              <Icon icon={Trash2} size="xs" /> Borrar
            </Button>
          ),
        }}
      />
      <DataTable
        caption="Comentarios de «no me sirvió»"
        rows={filas}
        getRowId={(c) => c.id}
        loading={lista.query.isPending}
        selectedIds={lista.elegidas}
        onSelectionChange={lista.setElegidas}
        rowActions={(c) => <IconButton icon={Trash2} label="Borrar comentario" size="compact" onClick={() => setABorrar([c.id])} />}
        empty={<EmptyState icon={MessageSquareWarning} title="Todavía no hay comentarios" size="compact" />}
        columns={[
          { key: "comentario", header: "Comentario", cell: (c) => <span className="whitespace-pre-line">{c.comentario}</span> },
          {
            key: "guia",
            header: "Guía",
            cell: (c) => (
              <LinkAFicha tipo="ayuda" id={c.guiaId}>
                {c.titulo}
              </LinkAFicha>
            ),
            hideBelow: "md",
          },
          { key: "fecha", header: "Fecha", cell: (c) => formatArgentinaTableDate(c.fecha), hideBelow: "sm" },
        ]}
      />
      <Paginacion pagina={lista.pagina} paginas={lista.paginas} onCambiar={lista.setPagina} cargando={lista.query.isFetching} />
      <ConfirmDialog
        open={aBorrar !== null}
        onOpenChange={(abierto) => {
          if (!abierto) setABorrar(null)
        }}
        title={aBorrar?.length === 1 ? "¿Borrar el comentario?" : `¿Borrar ${aBorrar?.length ?? 0} comentarios?`}
        description="Se borra el texto. El voto «no me sirvió» sigue contando en la guía."
        confirmLabel="Borrar"
        tone="danger"
        onConfirm={async () => {
          const resultado = await borrarComentariosDeAyuda(aBorrar ?? []).catch(() => ({ ok: false as const, error: "No pudimos borrar los comentarios. Probá de nuevo." }))
          if (!resultado.ok) return void toast.error(resultado.error)
          toast.success(resultado.borrados === 1 ? "Comentario borrado." : `${resultado.borrados} comentarios borrados.`)
          setABorrar(null)
          await lista.releer()
        }}
      />
    </section>
  )
}
