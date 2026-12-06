"use client"

import { useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, Clock, Home, Link2, Mail, MoreHorizontal, Plus, RefreshCw, Search, SquarePen, Trash2, UserPlus, Users } from "lucide-react"
import { useMemo, useState, type FormEvent } from "react"

import { Avatar } from "@/library/atoms/avatar/Avatar"
import { Badge } from "@/library/atoms/badge/Badge"
import { Button } from "@/library/atoms/button/Button"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { Input } from "@/library/atoms/input/Input"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { Tag } from "@/library/atoms/tag/Tag"
import { Link } from "@/library/atoms/link/Link"
import { Tooltip } from "@/library/atoms/tooltip/Tooltip"
import { ConfirmDialog } from "@/library/molecules/confirm-dialog/ConfirmDialog"
import { Dialog, DialogContent } from "@/library/molecules/dialog/Dialog"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Field } from "@/library/molecules/field/Field"
import { InputGroup } from "@/library/molecules/input-group/InputGroup"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/library/molecules/menu/Menu"
import { Notice } from "@/library/molecules/notice/Notice"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { DataTable, type DataTableColumn } from "@/library/organisms/data-table/DataTable"
import { MetricCard, MetricStrip } from "@/library/organisms/metric/Metric"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"

import type {
  ProjectClient,
  ProjectClientInvitation,
  ProjectClientsData,
  ProjectClientUnit,
  ProjectUnitOption,
} from "@/app/project/[projectId]/clientes/actions"
import { ElegirUnidades, nombreDeUnidad } from "@/components/obra/clientes/ElegirUnidades"
import { useProjectPermission } from "@/components/project-shell/ProjectAccessProvider"
import { useToast } from "@/components/ui/toast"
import {
  cuposDeClientes,
  editarCliente,
  editarInvitacionDeCliente,
  enlaceDeInvitacionDeCliente,
  invitarCliente,
  quitarCliente,
  reenviarInvitacionDeCliente,
  revocarInvitacionDeCliente,
} from "@/lib/api/clientes"
import { AVISO_SIN_SENAL_PARA_CAMBIOS, useEnLinea } from "@/lib/api/useEnLinea"
import type { ClientSeatSummary } from "@/lib/company/subscriptionTypes"
import { invalidateProjectQueries } from "@/lib/project/invalidateProjectQueries"

/**
 * Clientes con la librería BuildOn: es «Pantallas/Obra/Clientes · Propuesta» del catálogo con
 * los datos de verdad. Arriba, los lugares del plan, las unidades sin cliente y las invitaciones
 * pendientes. Clientes e invitaciones en una tabla con pestañas y búsqueda; invitar en un
 * diálogo (también desde una unidad sin cliente), editar, quitar, copiar el link y reenviar.
 * Mismos datos y pedidos que antes: nada nuevo contra el servidor.
 */

const ENVOLTORIO = "mx-auto flex w-full max-w-255.5 flex-col gap-group py-compact sm:gap-block sm:py-block"
const PATRON_DE_MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const SIN_CONEXION = "No pudimos conectarnos. Revisá la señal y probá de nuevo."

type Persona = { firstName: string; lastName: string; email: string }
/** Nombre y apellido; si no los cargó, el mail hace de nombre (así nunca queda vacío ni con «?»). */
const nombreDe = (p: Persona) => `${p.firstName} ${p.lastName}`.trim() || p.email
const tieneNombre = (p: Persona) => `${p.firstName} ${p.lastName}`.trim() !== ""

type Objetivo = { tipo: "cliente"; id: string } | { tipo: "invitacion"; id: string }

type Formulario = { nombre: string; apellido: string; mail: string; telefono: string; unidades: string[] }
type Campo = "nombre" | "apellido" | "mail" | "unidades"
type ErrorDeFormulario = { campo?: Campo; mensaje: string } | null

const FORMULARIO_VACIO: Formulario = { nombre: "", apellido: "", mail: "", telefono: "", unidades: [] }

/** Las mismas reglas de hoy, en el mismo orden. Devuelve el primer problema o los datos limpios. */
function validar(
  f: Formulario,
  { conMail, mailsUsados }: { conMail: boolean; mailsUsados: Set<string> },
): { error: NonNullable<ErrorDeFormulario> } | { datos: { firstName: string; lastName: string; email: string; phone: string | null; unitIds: string[] } } {
  const firstName = f.nombre.trim()
  const lastName = f.apellido.trim()
  const email = f.mail.trim().toLowerCase()
  const phone = f.telefono.trim() || null
  if (!firstName) return { error: { campo: "nombre", mensaje: "Ingresá el nombre." } }
  if (!lastName) return { error: { campo: "apellido", mensaje: "Ingresá el apellido." } }
  if (conMail) {
    if (!email || !PATRON_DE_MAIL.test(email)) return { error: { campo: "mail", mensaje: "Ingresá un correo electrónico válido." } }
    if (mailsUsados.has(email)) return { error: { campo: "mail", mensaje: "Ese correo ya está registrado." } }
  }
  if (f.unidades.length === 0) return { error: { campo: "unidades", mensaje: "Seleccioná al menos una unidad." } }
  return { datos: { firstName, lastName, email, phone, unitIds: f.unidades } }
}

/** Unidades que ya tienen cliente o invitación, salvo las de `excepto` (la que se edita). */
function unidadesOcupadas(clientes: ProjectClient[], invitaciones: ProjectClientInvitation[], excepto?: Objetivo | null) {
  const ids = new Set<string>()
  for (const c of clientes) {
    if (excepto?.tipo === "cliente" && excepto.id === c.userId) continue
    c.units.forEach((u) => ids.add(u.id))
  }
  for (const i of invitaciones) {
    if (excepto?.tipo === "invitacion" && excepto.id === i.invitationId) continue
    i.units.forEach((u) => ids.add(u.id))
  }
  return ids
}

function mailsUsados(clientes: ProjectClient[], invitaciones: ProjectClientInvitation[], excepto?: string) {
  const mails = new Set<string>()
  clientes.forEach((c) => mails.add(c.email.toLowerCase()))
  invitaciones.forEach((i) => i.invitationId !== excepto && mails.add(i.email.toLowerCase()))
  return mails
}

/** Corre una acción del servidor: si se corta la conexión, devuelve el error en vez de romper. */
async function intentar<T extends { ok: boolean }>(accion: () => Promise<T>): Promise<T | { ok: false; error: string }> {
  try {
    return await accion()
  } catch {
    return { ok: false, error: SIN_CONEXION }
  }
}

/* ------------------------------------------------------------------ Tabla */

type Fila = { tipo: "cliente"; id: string; cliente: ProjectClient } | { tipo: "invitacion"; id: string; invitacion: ProjectClientInvitation }
type Vista = "todos" | "activos" | "invitaciones"

const personaDe = (f: Fila) => (f.tipo === "cliente" ? f.cliente : f.invitacion)

function Unidades({ lista, de }: { lista: ProjectClientUnit[]; de: string }) {
  if (lista.length === 0) return <span className="text-ink-muted">—</span>
  return (
    <ul className="flex flex-wrap gap-related" aria-label={`Unidades de ${de}`}>
      {lista.map((u) => (
        <li key={u.id}>
          {/* El código se ve; el nombre completo lo lee el lector de pantalla. */}
          <span className="sr-only">{u.label}</span>
          <Tag tone="naranja" title={u.label} aria-hidden>
            {u.pillLabel}
          </Tag>
        </li>
      ))}
    </ul>
  )
}

const COLUMNAS: DataTableColumn<Fila>[] = [
  {
    key: "cliente",
    header: "Cliente",
    sortValue: (f) => nombreDe(personaDe(f)).toLowerCase(),
    cell: (f) => {
      const p = personaDe(f)
      return (
        <span className="flex min-w-0 items-center gap-snug">
          <Avatar
            name={nombreDe(p)}
            src={f.tipo === "cliente" ? f.cliente.avatarUrl : null}
            size="sm"
            tone={f.tipo === "cliente" ? "naranja" : undefined}
          />
          <span className="flex min-w-0 flex-col">
            <span id={`${f.id}-primary`} className="truncate text-label">
              {nombreDe(p)}
            </span>
            {tieneNombre(p) ? <span className="truncate text-meta text-ink-muted">{p.email}</span> : null}
          </span>
        </span>
      )
    },
  },
  {
    key: "celular",
    header: "Celular",
    hideBelow: "lg",
    cell: (f) => {
      const tel = personaDe(f).phone
      return tel ? (
        <Link href={`tel:${tel.replace(/\s/g, "")}`} tone="ink" className="whitespace-nowrap no-underline hover:underline">
          {tel}
        </Link>
      ) : (
        <span className="text-ink-muted">—</span>
      )
    },
  },
  {
    key: "unidades",
    header: "Unidades",
    sortValue: (f) => personaDe(f).units[0]?.pillLabel ?? "",
    cell: (f) => <Unidades lista={personaDe(f).units} de={nombreDe(personaDe(f))} />,
  },
  {
    key: "portal",
    header: "Portal",
    hideBelow: "md",
    sortValue: (f) => (f.tipo === "cliente" ? "1" : "0"),
    cell: (f) =>
      f.tipo === "invitacion" ? (
        <Badge tone="caution" icon={Clock} className="rounded-compact">
          Invitación pendiente
        </Badge>
      ) : (
        <span className="text-ink-muted">Con acceso</span>
      ),
  },
]

/* ------------------------------------------------------------------ Editar */

type GuardarCliente = (userId: string, datos: { firstName: string; lastName: string; phone: string | null; unitIds: string[] }) => Promise<string | null>
type GuardarInvitacion = (
  invitationId: string,
  datos: { firstName: string; lastName: string; email: string; phone: string | null; unitIds: string[] },
) => Promise<string | null>

/** El contenido del diálogo de edición. Se monta de nuevo para cada persona: arranca con sus datos. */
function EditarCliente({
  fila,
  unidades,
  ocupadas,
  mailsTomados,
  enLinea,
  alCerrar,
  alGuardarCliente,
  alGuardarInvitacion,
}: {
  fila: Fila
  unidades: ProjectUnitOption[]
  ocupadas: Set<string>
  mailsTomados: Set<string>
  enLinea: boolean
  alCerrar: () => void
  alGuardarCliente: GuardarCliente
  alGuardarInvitacion: GuardarInvitacion
}) {
  const persona = fila.tipo === "cliente" ? fila.cliente : fila.invitacion
  const [form, setForm] = useState<Formulario>({
    nombre: persona.firstName,
    apellido: persona.lastName,
    mail: persona.email,
    telefono: persona.phone ?? "",
    unidades: persona.units.map((u) => u.id),
  })
  const [error, setError] = useState<ErrorDeFormulario>(null)
  const [guardando, setGuardando] = useState(false)
  const cambiar = <K extends keyof Formulario>(campo: K, valor: Formulario[K]) => {
    setForm((previo) => ({ ...previo, [campo]: valor }))
    if (error) setError(null)
  }
  const errorDe = (campo: Campo) => (error?.campo === campo ? error.mensaje : undefined)

  const guardar = async () => {
    const resultado = validar(form, { conMail: fila.tipo === "invitacion", mailsUsados: mailsTomados })
    if ("error" in resultado) return setError(resultado.error)
    setGuardando(true)
    setError(null)
    const { email, ...resto } = resultado.datos
    const falla =
      fila.tipo === "cliente"
        ? await alGuardarCliente(fila.cliente.userId, resto)
        : await alGuardarInvitacion(fila.invitacion.invitationId, { ...resto, email })
    setGuardando(false)
    if (falla === null) return alCerrar()
    setError({ mensaje: falla })
  }

  return (
    <DialogContent
      title={fila.tipo === "invitacion" ? "Editar invitación" : "Editar cliente"}
      description={`Actualizá los datos de ${nombreDe(persona)}.`}
      footer={
        <>
          <Button variant="outline" disabled={guardando} onClick={alCerrar}>
            Cancelar
          </Button>
          <Button loading={guardando} loadingLabel="Guardando" disabled={!enLinea} onClick={() => void guardar()}>
            Confirmar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-group">
        <div className="flex items-center gap-snug rounded-control border border-line bg-canvas-sunken px-group py-snug">
          <Avatar name={nombreDe(persona)} src={fila.tipo === "cliente" ? fila.cliente.avatarUrl : null} size="md" tone={fila.tipo === "cliente" ? "naranja" : undefined} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-compact">
              <p className="truncate text-label">{nombreDe(persona)}</p>
              {fila.tipo === "invitacion" ? (
                <Badge tone="caution" size="compact" icon={Clock}>
                  Pendiente
                </Badge>
              ) : null}
            </div>
            {tieneNombre(persona) ? (
              <p className="flex items-center gap-1.5 text-meta text-ink-muted">
                <Icon icon={Mail} size="xs" className="shrink-0" />
                <span className="truncate">{persona.email}</span>
              </p>
            ) : null}
          </div>
        </div>
        {!enLinea ? <Notice tone="caution">{AVISO_SIN_SENAL_PARA_CAMBIOS}</Notice> : null}
        <div className="grid gap-snug sm:grid-cols-2">
          <Field label="Nombre" required error={errorDe("nombre")}>
            <Input value={form.nombre} onChange={(e) => cambiar("nombre", e.target.value)} placeholder="Nombre" autoComplete="off" />
          </Field>
          <Field label="Apellido" required error={errorDe("apellido")}>
            <Input value={form.apellido} onChange={(e) => cambiar("apellido", e.target.value)} placeholder="Apellido" autoComplete="off" />
          </Field>
          <Field
            label="Mail"
            required
            error={errorDe("mail")}
            description={fila.tipo === "cliente" ? "El mail de un cliente que ya entró no se puede cambiar." : undefined}
          >
            <Input
              type="email"
              value={form.mail}
              onChange={(e) => cambiar("mail", e.target.value)}
              placeholder="correo@ejemplo.com"
              autoComplete="off"
              disabled={fila.tipo === "cliente"}
            />
          </Field>
          <Field label="Celular" optional>
            <Input type="tel" value={form.telefono} onChange={(e) => cambiar("telefono", e.target.value)} placeholder="+54 9 351 123 4567" autoComplete="off" />
          </Field>
          <Field label="Unidades" required error={errorDe("unidades")} className="sm:col-span-2">
            <ElegirUnidades opciones={unidades} ocupadas={ocupadas} value={form.unidades} onChange={(ids) => cambiar("unidades", ids)} disabled={guardando} />
          </Field>
        </div>
        {error && !error.campo ? (
          <p role="alert" className="text-body text-fn-danger">
            {error.mensaje}
          </p>
        ) : null}
      </div>
    </DialogContent>
  )
}

/* ------------------------------------------------------------------ Invitar */

type Enviar = (datos: { firstName: string; lastName: string; email: string; phone: string | null; unitIds: string[] }) => Promise<string | null>

/** Invitar un cliente. Se monta de nuevo cada vez que se abre: arranca vacío o con la unidad elegida. */
function InvitarCliente({
  unidadesIniciales,
  unidades,
  ocupadas,
  mailsTomados,
  lugares,
  enLinea,
  alCerrar,
  alEnviar,
}: {
  unidadesIniciales: string[]
  unidades: ProjectUnitOption[]
  ocupadas: Set<string>
  mailsTomados: Set<string>
  lugares: ClientSeatSummary | null
  enLinea: boolean
  alCerrar: () => void
  alEnviar: Enviar
}) {
  const [form, setForm] = useState<Formulario>({ ...FORMULARIO_VACIO, unidades: unidadesIniciales })
  const [error, setError] = useState<ErrorDeFormulario>(null)
  const [enviando, setEnviando] = useState(false)
  const sinLugar = lugares ? lugares.usage >= lugares.limit : false
  const libres = unidades.filter((u) => !ocupadas.has(u.id)).length
  const cambiar = <K extends keyof Formulario>(campo: K, valor: Formulario[K]) => {
    setForm((previo) => ({ ...previo, [campo]: valor }))
    if (error) setError(null)
  }
  const errorDe = (campo: Campo) => (error?.campo === campo ? error.mensaje : undefined)

  const enviar = async (evento: FormEvent) => {
    evento.preventDefault()
    if (enviando || sinLugar) return
    const resultado = validar(form, { conMail: true, mailsUsados: mailsTomados })
    if ("error" in resultado) return setError(resultado.error)
    setEnviando(true)
    setError(null)
    const falla = await alEnviar(resultado.datos)
    setEnviando(false)
    if (falla === null) return alCerrar()
    setError({ mensaje: falla })
  }

  const elegidas = form.unidades.map((id) => unidades.find((u) => u.id === id)).filter((u): u is ProjectUnitOption => u != null)

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !enviando && alCerrar()}>
      <DialogContent
        size="wide"
        title="Invitar cliente"
        description="Le llega un mail para entrar al portal y ver el avance de sus unidades."
        footer={
          <>
            <Button variant="outline" disabled={enviando} onClick={alCerrar}>
              Cancelar
            </Button>
            <Button type="submit" form="invitar-cliente" loading={enviando} loadingLabel="Enviando" disabled={!enLinea || sinLugar}>
              <Icon icon={UserPlus} /> Enviar invitación
            </Button>
          </>
        }
      >
        <form id="invitar-cliente" noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-group">
          {!enLinea ? <Notice tone="caution">{AVISO_SIN_SENAL_PARA_CAMBIOS}</Notice> : null}
          {sinLugar ? <Notice tone="caution">No quedan lugares para clientes en el plan de la obra.</Notice> : null}
          <div className="grid gap-snug sm:grid-cols-2">
            <Field label="Nombre" required error={errorDe("nombre")}>
              <Input value={form.nombre} onChange={(e) => cambiar("nombre", e.target.value)} autoComplete="off" />
            </Field>
            <Field label="Apellido" required error={errorDe("apellido")}>
              <Input value={form.apellido} onChange={(e) => cambiar("apellido", e.target.value)} autoComplete="off" />
            </Field>
          </div>
          <Field label="Mail" required error={errorDe("mail")}>
            <Input type="email" value={form.mail} onChange={(e) => cambiar("mail", e.target.value)} placeholder="correo@ejemplo.com" autoComplete="off" />
          </Field>
          <Field label="Celular" optional>
            <Input type="tel" value={form.telefono} onChange={(e) => cambiar("telefono", e.target.value)} placeholder="+54 9 351 123 4567" autoComplete="off" />
          </Field>
          <Field
            label="Unidades"
            required
            error={errorDe("unidades")}
            description={libres === 1 ? "Queda 1 unidad sin cliente." : `Quedan ${libres} unidades sin cliente.`}
          >
            <ElegirUnidades opciones={unidades} ocupadas={ocupadas} value={form.unidades} onChange={(ids) => cambiar("unidades", ids)} disabled={enviando} />
          </Field>
          {elegidas.length > 0 ? (
            <ul className="-mt-compact flex flex-wrap gap-related" aria-label="Unidades elegidas">
              {elegidas.map((u) => (
                <li key={u.id}>
                  <Tag tone="naranja" onRemove={enviando ? undefined : () => cambiar("unidades", form.unidades.filter((id) => id !== u.id))}>
                    {nombreDeUnidad(u)}
                  </Tag>
                </li>
              ))}
            </ul>
          ) : null}
          {error && !error.campo ? (
            <p role="alert" className="text-body text-fn-danger">
              {error.mensaje}
            </p>
          ) : null}
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ Pantalla */

/** Cambios que ya se guardaron y todavía no llegaron con `data`. Se descartan cuando `data` cambia. */
type Local = {
  base: ProjectClientsData
  clients: ProjectClient[]
  pendingInvitations: ProjectClientInvitation[]
  seatSummary: ClientSeatSummary | null
}

export type ClientesProps = {
  projectId: string
  data: ProjectClientsData
  aviso?: string | null
}

const cantidad = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
const sinTildes = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

export function Clientes({ projectId, data, aviso }: ClientesProps) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const enLinea = useEnLinea()
  const puedeAdministrar = useProjectPermission("manageClients")
  const puedeEditar = puedeAdministrar && enLinea

  const [local, setLocal] = useState<Local | null>(null)
  const vigente = local && local.base === data ? local : data
  const { clients: clientes, pendingInvitations: invitaciones, seatSummary: lugares } = vigente
  const unidades = data.unitOptions

  const [vista, setVista] = useState<Vista>("todos")
  const [busqueda, setBusqueda] = useState("")
  /** El diálogo de invitar: `vez` cambia en cada apertura para que arranque de cero. */
  const [invitando, setInvitando] = useState<{ unidades: string[]; vez: number } | null>(null)
  const [editando, setEditando] = useState<Objetivo | null>(null)
  const [quitando, setQuitando] = useState<Fila | null>(null)
  const [ocupada, setOcupada] = useState<string | null>(null)

  /** Aplica un cambio ya guardado sobre lo que se ve, hasta que llegue la versión nueva. */
  const actualizar = (cambio: (actual: Local) => Partial<Local>) =>
    setLocal((previo) => {
      const actual: Local =
        previo && previo.base === data
          ? previo
          : { base: data, clients: data.clients, pendingInvitations: data.pendingInvitations, seatSummary: data.seatSummary }
      return { ...actual, ...cambio(actual) }
    })

  /** Después de guardar: vuelve a pedir los datos de la obra y el contador de lugares. */
  const refrescar = () => {
    void invalidateProjectQueries(queryClient, projectId)
    void cuposDeClientes(projectId)
      .then((resumen) => actualizar(() => ({ seatSummary: resumen })))
      .catch(() => undefined)
  }

  const ocupadasTodas = useMemo(() => unidadesOcupadas(clientes, invitaciones), [clientes, invitaciones])
  const sinCliente = unidades.filter((u) => !ocupadasTodas.has(u.id))

  const todas: Fila[] = [
    ...clientes.map((cliente) => ({ tipo: "cliente" as const, id: `c-${cliente.userId}`, cliente })),
    ...invitaciones.map((invitacion) => ({ tipo: "invitacion" as const, id: `i-${invitacion.invitationId}`, invitacion })),
  ]
  const consulta = sinTildes(busqueda.trim())
  const enLaVista = vista === "activos" ? clientes.length : vista === "invitaciones" ? invitaciones.length : todas.length
  const filas = todas.filter((f) => {
    if (vista === "activos" && f.tipo !== "cliente") return false
    if (vista === "invitaciones" && f.tipo !== "invitacion") return false
    if (!consulta) return true
    const p = personaDe(f)
    return sinTildes(`${nombreDe(p)} ${p.email} ${p.units.map((u) => `${u.pillLabel} ${u.label}`).join(" ")}`).includes(consulta)
  })

  const filaEditada =
    editando?.tipo === "cliente"
      ? todas.find((f) => f.tipo === "cliente" && f.cliente.userId === editando.id)
      : editando
        ? todas.find((f) => f.tipo === "invitacion" && f.invitacion.invitationId === editando.id)
        : undefined

  const abrirInvitar = (unidadesIniciales: string[] = []) =>
    setInvitando((previo) => ({ unidades: unidadesIniciales, vez: (previo?.vez ?? 0) + 1 }))

  const invitar: Enviar = async (datos) => {
    const respuesta = await intentar(() => invitarCliente(projectId, datos))
    if (!respuesta.ok) return "error" in respuesta ? respuesta.error : SIN_CONEXION
    const nueva = respuesta.invitation
    actualizar((actual) => ({
      pendingInvitations: [...actual.pendingInvitations.filter((i) => i.invitationId !== nueva.invitationId), nueva],
    }))
    toast.success(`Invitación enviada a ${nueva.email}.`)
    refrescar()
    return null
  }

  const guardarCliente: GuardarCliente = async (userId, datos) => {
    const respuesta = await intentar(() => editarCliente(projectId, userId, datos))
    if (!respuesta.ok) return "error" in respuesta ? respuesta.error : SIN_CONEXION
    const cliente = respuesta.client
    actualizar((actual) => ({ clients: actual.clients.map((c) => (c.userId === userId ? cliente : c)) }))
    toast.success(`${nombreDe(cliente)} fue actualizado.`)
    refrescar()
    return null
  }

  const guardarInvitacion: GuardarInvitacion = async (invitationId, datos) => {
    const respuesta = await intentar(() => editarInvitacionDeCliente(projectId, invitationId, datos))
    if (!respuesta.ok) return "error" in respuesta ? respuesta.error : SIN_CONEXION
    const invitacion = respuesta.invitation
    actualizar((actual) => ({
      pendingInvitations: actual.pendingInvitations.map((i) => (i.invitationId === invitationId ? invitacion : i)),
    }))
    toast.success(`Invitación de ${nombreDe(invitacion)} actualizada.`)
    refrescar()
    return null
  }

  const copiarLink = async (invitationId: string) => {
    setOcupada(invitationId)
    const respuesta = await intentar(() => enlaceDeInvitacionDeCliente(invitationId, projectId))
    setOcupada(null)
    if (!respuesta.ok) return toast.error("error" in respuesta ? respuesta.error : SIN_CONEXION)
    try {
      await navigator.clipboard.writeText(respuesta.url)
      toast.success("Link copiado. El enlace anterior deja de funcionar.")
    } catch {
      toast.error("No se pudo copiar el link.")
    }
  }

  const reenviar = async (invitationId: string) => {
    setOcupada(invitationId)
    const respuesta = await intentar(() => reenviarInvitacionDeCliente(invitationId, projectId))
    setOcupada(null)
    if (!respuesta.ok) return toast.error("error" in respuesta ? respuesta.error : SIN_CONEXION)
    toast.success("Invitación reenviada. El enlace anterior deja de funcionar.")
  }

  /** Quitar un cliente o revocar una invitación. Si falla, el diálogo queda abierto. */
  const confirmarQuitar = async () => {
    if (!quitando) return
    if (quitando.tipo === "cliente") {
      const { userId } = quitando.cliente
      const respuesta = await intentar(() => quitarCliente(projectId, userId))
      if (!respuesta.ok) {
        toast.error("error" in respuesta ? respuesta.error : SIN_CONEXION)
        throw new Error("No se pudo quitar")
      }
      actualizar((actual) => ({ clients: actual.clients.filter((c) => c.userId !== userId) }))
      toast.success(`${nombreDe(quitando.cliente)} fue eliminado del proyecto.`)
    } else {
      const { invitationId } = quitando.invitacion
      const respuesta = await intentar(() => revocarInvitacionDeCliente(invitationId, projectId))
      if (!respuesta.ok) {
        toast.error("error" in respuesta ? respuesta.error : SIN_CONEXION)
        throw new Error("No se pudo revocar")
      }
      actualizar((actual) => ({ pendingInvitations: actual.pendingInvitations.filter((i) => i.invitationId !== invitationId) }))
      toast.success(`Invitación de ${nombreDe(quitando.invitacion)} revocada.`)
    }
    refrescar()
  }

  const accionesDe = (f: Fila) => {
    if (!puedeAdministrar) return null
    const nombre = nombreDe(personaDe(f))
    const objetivo: Objetivo = f.tipo === "cliente" ? { tipo: "cliente", id: f.cliente.userId } : { tipo: "invitacion", id: f.invitacion.invitationId }
    const enCurso = f.tipo === "invitacion" && ocupada === f.invitacion.invitationId
    return (
      <Menu>
        <MenuTrigger asChild>
          <IconButton icon={MoreHorizontal} label={`Acciones de ${nombre}`} size="compact" tooltip={false} loading={enCurso} disabled={ocupada != null} />
        </MenuTrigger>
        <MenuContent>
          <MenuItem icon={SquarePen} disabled={!puedeEditar} onSelect={() => setEditando(objetivo)}>
            Editar datos y unidades
          </MenuItem>
          {f.tipo === "invitacion" ? (
            <>
              <MenuItem icon={Link2} disabled={!puedeEditar} onSelect={() => void copiarLink(f.invitacion.invitationId)}>
                Copiar link de invitación
              </MenuItem>
              <MenuItem icon={RefreshCw} disabled={!puedeEditar} onSelect={() => void reenviar(f.invitacion.invitationId)}>
                Reenviar invitación
              </MenuItem>
            </>
          ) : null}
          <MenuSeparator />
          <MenuItem icon={Trash2} tone="danger" disabled={!puedeEditar} onSelect={() => setQuitando(f)}>
            {f.tipo === "invitacion" ? "Revocar invitación" : "Quitar cliente"}
          </MenuItem>
        </MenuContent>
      </Menu>
    )
  }

  const nombreQuitando = quitando ? nombreDe(personaDe(quitando)) : ""
  const sinNadie = todas.length === 0
  const lleno = lugares ? lugares.usage >= lugares.limit : false

  return (
    <div className={ENVOLTORIO}>
      {aviso ? (
        <p role="status" className="rounded-control bg-canvas-sunken px-group py-snug text-meta text-ink-muted">
          {aviso}
        </p>
      ) : null}
      {!enLinea && puedeAdministrar ? <Notice tone="caution">{AVISO_SIN_SENAL_PARA_CAMBIOS}</Notice> : null}

      <PageHeader
        title="Clientes"
        description="Los compradores de cada unidad y su acceso al portal."
        actions={
          puedeAdministrar ? (
            <Button disabled={!puedeEditar} onClick={() => abrirInvitar()}>
              <Icon icon={UserPlus} /> Invitar cliente
            </Button>
          ) : null
        }
      />

      <MetricStrip className="lg:grid-cols-3">
        {lugares ? (
          <MetricCard
            label="Clientes"
            icon={Users}
            value={`${lugares.usage} de ${lugares.limit}`}
            progress={{ value: lugares.limit > 0 ? Math.min(100, (lugares.usage / lugares.limit) * 100) : 100, tone: lleno ? "caution" : "action" }}
            hint={lleno ? "Sin lugares libres en el plan" : `${cantidad(lugares.limit - lugares.usage, "lugar libre", "lugares libres")} en el plan`}
          />
        ) : (
          <MetricCard label="Clientes" icon={Users} value={String(todas.length)} hint="La obra no tiene un plan con límite" />
        )}
        <MetricCard
          label="Unidades sin cliente"
          icon={Home}
          value={String(sinCliente.length)}
          hint={
            sinCliente.length === 0 ? (
              "Todas las unidades tienen cliente"
            ) : puedeAdministrar ? (
              <Link href="#sin-cliente" tone="ink">
                Ver cuáles
              </Link>
            ) : (
              `De ${cantidad(unidades.length, "unidad", "unidades")}`
            )
          }
        />
        <MetricCard
          label="Invitaciones pendientes"
          icon={Clock}
          value={String(invitaciones.length)}
          hint={invitaciones.length === 0 ? "Todos entraron al portal" : "Todavía no entraron al portal"}
        />
      </MetricStrip>

      {sinNadie ? (
        <div className="rounded-surface border border-line bg-canvas-raised">
          <EmptyState
            icon={Users}
            title="No hay clientes en esta obra"
            description="Invitá a los compradores para que sigan el avance de su unidad desde el portal."
            action={
              puedeAdministrar ? (
                <Button disabled={!puedeEditar} onClick={() => abrirInvitar()}>
                  <Icon icon={UserPlus} /> Invitar cliente
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          {/* Qué ver y buscar en una sola línea (en celular, una debajo de otra), del mismo alto. */}
          <div className="flex flex-col gap-snug md:flex-row md:items-center">
            <Segmented
              label="Qué ver"
              value={vista}
              onValueChange={(valor) => setVista(valor as Vista)}
              className="h-control max-w-full shrink-0 self-start overflow-x-auto md:self-auto"
              options={[
                { value: "todos", label: "Todos", count: todas.length },
                { value: "activos", label: "Activos", count: clientes.length },
                { value: "invitaciones", label: "Invitaciones", count: invitaciones.length },
              ]}
            />
            <InputGroup
              type="search"
              aria-label="Buscar clientes"
              placeholder="Buscar por nombre, mail o unidad"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              onClear={() => setBusqueda("")}
              start={<Search />}
              groupClassName="min-w-0 md:flex-1"
            />
          </div>
          {/* Solo al buscar: sin búsqueda, la cantidad ya está en la pestaña y en el indicador. */}
          {consulta ? (
            <p className="-mt-snug text-meta text-ink-muted" aria-live="polite">
              {filas.length} de {cantidad(enLaVista, "cliente", "clientes")}
            </p>
          ) : null}

          <DataTable
            caption="Clientes e invitaciones"
            columns={COLUMNAS}
            rows={filas}
            getRowId={(f) => f.id}
            defaultSort={{ key: "cliente", direction: "asc" }}
            rowActions={puedeAdministrar ? accionesDe : undefined}
            empty={
              <EmptyState
                icon={Users}
                size="compact"
                title={consulta ? "No hay clientes con esa búsqueda" : vista === "invitaciones" ? "No hay invitaciones pendientes" : "No hay clientes activos"}
                description={consulta ? "Probá con otro nombre, mail o unidad." : undefined}
              />
            }
          />
        </>
      )}

      {puedeAdministrar && sinCliente.length > 0 ? (
        <section id="sin-cliente" aria-labelledby="sin-cliente-titulo" className="flex scroll-mt-group flex-col gap-snug rounded-surface border border-line bg-canvas-raised p-group">
          <div className="flex flex-wrap items-center justify-between gap-snug">
            <h2 id="sin-cliente-titulo" className="text-section">
              Unidades sin cliente
            </h2>
            <p className="text-meta text-ink-muted">Invitá al comprador directo desde la unidad.</p>
          </div>
          <ul className="flex flex-wrap gap-compact">
            {sinCliente.map((u) => (
              <li key={u.id}>
                <Tooltip content={`Invitar al cliente de ${nombreDeUnidad(u)}`}>
                  <Button
                    variant="outline"
                    size="compact"
                    disabled={!puedeEditar || lleno}
                    onClick={() => abrirInvitar([u.id])}
                    aria-label={`Invitar cliente a ${nombreDeUnidad(u)}`}
                  >
                    {u.pillLabel} <Icon icon={Plus} size="xs" />
                  </Button>
                </Tooltip>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {puedeAdministrar && invitando ? (
        <InvitarCliente
          key={invitando.vez}
          unidadesIniciales={invitando.unidades}
          unidades={unidades}
          ocupadas={ocupadasTodas}
          mailsTomados={mailsUsados(clientes, invitaciones)}
          lugares={lugares}
          enLinea={enLinea}
          alCerrar={() => setInvitando(null)}
          alEnviar={invitar}
        />
      ) : null}

      <Dialog open={puedeAdministrar && filaEditada !== undefined} onOpenChange={(abierto) => !abierto && setEditando(null)}>
        {filaEditada && editando ? (
          <EditarCliente
            key={`${editando.tipo}-${editando.id}`}
            fila={filaEditada}
            unidades={unidades}
            ocupadas={unidadesOcupadas(clientes, invitaciones, editando)}
            mailsTomados={mailsUsados(clientes, invitaciones, editando.tipo === "invitacion" ? editando.id : undefined)}
            enLinea={enLinea}
            alCerrar={() => setEditando(null)}
            alGuardarCliente={guardarCliente}
            alGuardarInvitacion={guardarInvitacion}
          />
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={puedeAdministrar && quitando !== null}
        onOpenChange={(abierto) => !abierto && setQuitando(null)}
        title={quitando?.tipo === "invitacion" ? `¿Revocar la invitación de ${nombreQuitando}?` : `¿Quitar a ${nombreQuitando}?`}
        description={
          quitando?.tipo === "invitacion"
            ? "El link de la invitación deja de funcionar."
            : "Se quita del proyecto y deja de ver el avance de sus unidades en el portal."
        }
        confirmLabel={quitando?.tipo === "invitacion" ? "Revocar invitación" : "Quitar cliente"}
        tone="danger"
        onConfirm={confirmarQuitar}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ Estados */

/** Clientes mientras carga: la misma forma que la pantalla. */
export function ClientesCargando() {
  return (
    <div role="status" aria-busy className={ENVOLTORIO}>
      <span className="sr-only">Cargando los clientes…</span>
      <div className="flex flex-col gap-group sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-compact">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-[min(100%,360px)]" />
        </div>
        <Skeleton className="h-10 w-full sm:w-40" />
      </div>
      <div className="grid gap-snug lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-surface" />
        ))}
      </div>
      <div className="flex flex-col gap-snug md:flex-row">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-10 w-full md:flex-1" />
      </div>
      <div className="rounded-surface border border-line bg-canvas-raised">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex items-center gap-snug border-b border-line p-group last:border-b-0">
            <Skeleton className="size-8 shrink-0 rounded-pill" />
            <div className="flex flex-1 flex-col gap-related">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-56" />
            </div>
            <Skeleton className="h-5 w-20" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function ClientesError({ reintentar }: { reintentar: () => void }) {
  return (
    <EmptyState
      icon={AlertTriangle}
      title="No pudimos cargar los clientes"
      description="Puede ser un problema de conexión. Probá de nuevo en un momento."
      action={
        <Button variant="outline" onClick={reintentar}>
          Reintentar
        </Button>
      }
      className="min-h-[40vh] justify-center"
    />
  )
}
