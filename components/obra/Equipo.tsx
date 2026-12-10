"use client"

import { useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, ChevronDown, Link2, ListFilter, Mail, MoreHorizontal, RefreshCw, Search, ShieldCheck, SquarePen, Trash2, UserPlus } from "lucide-react"
import { useState, type FormEvent } from "react"

import { Avatar } from "@/library/atoms/avatar/Avatar"
import { Badge } from "@/library/atoms/badge/Badge"
import { Button } from "@/library/atoms/button/Button"
import { IconButton } from "@/library/atoms/button/IconButton"
import { Icon } from "@/library/atoms/icon/Icon"
import { Input } from "@/library/atoms/input/Input"
import { Link } from "@/library/atoms/link/Link"
import { Skeleton } from "@/library/atoms/skeleton/Skeleton"
import { cn } from "@/library/lib/cn"
import { ConfirmDialog } from "@/library/molecules/confirm-dialog/ConfirmDialog"
import { Dialog, DialogContent } from "@/library/molecules/dialog/Dialog"
import { EmptyState } from "@/library/molecules/empty-state/EmptyState"
import { Field } from "@/library/molecules/field/Field"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/library/molecules/menu/Menu"
import { InputGroup } from "@/library/molecules/input-group/InputGroup"
import { Notice } from "@/library/molecules/notice/Notice"
import { Segmented } from "@/library/molecules/segmented/Segmented"
import { Select, SelectItem } from "@/library/molecules/select/Select"
import { CascadeSelect, type CascadeSelectGroup } from "@/library/molecules/cascade-select/CascadeSelect"
import { DataTable, type DataTableColumn } from "@/library/organisms/data-table/DataTable"
import { MetricCard, MetricStrip } from "@/library/organisms/metric/Metric"
import { PageHeader } from "@/library/organisms/page-header/PageHeader"

import type { ProjectTeamData, ProjectTeamInvitation, ProjectTeamMember } from "@/app/project/[projectId]/equipo/actions"
import { PedirMejoraDePlan } from "@/components/obra/equipo/PedirMejoraDePlan"
import { TablaDePermisos } from "@/components/obra/equipo/TablaDePermisos"
import { useProjectPermission } from "@/components/project-shell/ProjectAccessProvider"
import { useProjectMeta } from "@/components/project-shell/ProjectMetaProvider"
import { useToast } from "@/components/ui/toast"
import {
  editarMiembroDelEquipo,
  enlaceDeInvitacionDelEquipo,
  quitarDelEquipo,
  reenviarInvitacionDelEquipo,
  revocarInvitacionDelEquipo,
  sumarAlEquipo,
} from "@/lib/api/equipo"
import { AVISO_SIN_SENAL_PARA_CAMBIOS, useEnLinea } from "@/lib/api/useEnLinea"
import { getUserTypeLimitDisplayLabel, isUserTypeAtSeatLimit } from "@/lib/company/projectSubscriptionLimits"
import type { TeamSeatSummary } from "@/lib/company/subscriptionTypes"
import { invalidateProjectQueries } from "@/lib/project/invalidateProjectQueries"
import { PROJECT_USER_TYPE_SHORT_DESCRIPTION } from "@/lib/project/projectPermissions"
import { USER_TYPE_ROLES, type ProjectTeamRole, type ProjectUserType } from "@/lib/projects/createProjectDraft"
import {
  decodeTeamRoleSelection,
  encodeTeamRoleSelection,
  getProjectUserTypeDisplayLabel,
  getProjectUserTypeForTeamSelect,
  isProtectedProjectOwnerMember,
  PROJECT_TEAM_SELECTABLE_USER_TYPES,
} from "@/lib/projects/projectUserTypeDisplay"

/**
 * Equipo con la librería BuildOn: es «Pantallas/Obra/Equipo · Propuesta» del catálogo con los
 * datos de verdad. Cupos del plan a la vista, miembros e invitaciones en una tabla con
 * búsqueda y filtro por tipo, acciones en el menú de cada fila, alta en un diálogo (o
 * «unirme» para quien administra la empresa) y la tabla de permisos con lo que hace cada
 * tipo. Lee lo mismo que antes (una lectura, con copia en el dispositivo); los cambios
 * necesitan señal y se ven al instante mientras vuelve la copia nueva.
 */

const ENVOLTORIO = "mx-auto flex w-full max-w-252.75 flex-col gap-group py-compact pb-10 sm:gap-block sm:py-block"
const PATRON_DE_MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ERROR_DE_RED = "No pudimos guardar el cambio. Revisá la conexión y probá de nuevo."

const nombreDe = (persona: { firstName: string; lastName: string }) => `${persona.firstName} ${persona.lastName}`.trim()

/** Los cupos del plan por tipo, en el orden en que se muestran. */
const CUPOS = [
  { tipo: "Admin", clave: "admins", titulo: "Admins" },
  { tipo: "Supervisor", clave: "supervisors", titulo: "Supervisores" },
  { tipo: "Operador", clave: "operators", titulo: "Operadores" },
] as const satisfies readonly { tipo: ProjectUserType; clave: keyof TeamSeatSummary["usage"]; titulo: string }[]

/* ------------------------------------------------------------------ Roles */

const GRUPOS_DE_ROLES: CascadeSelectGroup[] = PROJECT_TEAM_SELECTABLE_USER_TYPES.map((tipo) => ({
  id: tipo,
  label: getProjectUserTypeDisplayLabel(tipo) ?? tipo,
  options: USER_TYPE_ROLES[tipo].map((rol) => ({ value: encodeTeamRoleSelection(tipo, rol), label: rol })),
}))

/** El rol que corresponde al miembro en el selector (el Owner se muestra como Admin). */
function seleccionDe(miembro: ProjectTeamMember): string {
  const tipo = getProjectUserTypeForTeamSelect(miembro.userType ?? PROJECT_TEAM_SELECTABLE_USER_TYPES[0])
  const rol = USER_TYPE_ROLES[tipo].find((r) => r === miembro.roleLabel) ?? USER_TYPE_ROLES[tipo][0]
  return encodeTeamRoleSelection(tipo, rol)
}

/** Selector de rol agrupado por tipo de usuario. Los id y aria-* que pone el Field van al botón. */
function SelectorDeRol({
  value,
  onChange,
  invalid,
  disabled,
  ...aria
}: {
  value: string
  onChange: (valor: string) => void
  invalid?: boolean
  disabled?: boolean
  id?: string
  "aria-describedby"?: string
  "aria-invalid"?: boolean | "true" | "false"
  "aria-required"?: boolean
}) {
  return (
    <CascadeSelect
      {...aria}
      groups={GRUPOS_DE_ROLES}
      value={value || undefined}
      onValueChange={(valor) => onChange(valor)}
      placeholder="Elegí un rol"
      invalid={invalid}
      disabled={disabled}
    />
  )
}

/** Aviso de que no quedan lugares del plan para ese tipo, con el pedido de mejora. */
function AvisoDeLimite({ tipo, alMejorar, sinSenal }: { tipo: ProjectUserType; alMejorar: () => void; sinSenal: boolean }) {
  return (
    <Notice
      tone="caution"
      title={`No quedan lugares de ${getUserTypeLimitDisplayLabel(tipo)}`}
      action={
        <Link asChild tone="ink">
          <button type="button" onClick={alMejorar} disabled={sinSenal} className="cursor-pointer disabled:cursor-not-allowed disabled:opacity-(--state-disabled-opacity)">
            Pedir más lugares
          </button>
        </Link>
      }
    >
      Elegí otro rol o pedile una mejora del plan al administrador de la organización.
    </Notice>
  )
}

/** Qué hace el tipo elegido y cuántos lugares le quedan: se lee al elegir el rol. */
function ayudaDelRol(cupos: TeamSeatSummary | null, tipo: ProjectUserType | ""): string {
  if (!tipo) return "El tipo de usuario define qué puede hacer en la obra."
  const columna = getProjectUserTypeForTeamSelect(tipo)
  const descripcion = PROJECT_USER_TYPE_SHORT_DESCRIPTION[columna as keyof typeof PROJECT_USER_TYPE_SHORT_DESCRIPTION] ?? ""
  const cupo = cupos ? CUPOS.find((c) => c.tipo === columna) : undefined
  if (!cupos || !cupo) return `${columna}: ${descripcion}`
  const usados = cupos.usage[cupo.clave]
  const limite = cupos.limits[cupo.clave]
  return `${columna}: ${descripcion} Quedan ${Math.max(0, limite - usados)} de ${limite} lugares.`
}

/* ------------------------------------------------------------------ Editar miembro */

/** Cambiar el rol de un miembro. Quien lo usa le pone `key` por miembro: el estado arranca de cero. */
function EditarMiembro({
  miembro,
  cupos,
  sinSenal,
  alCerrar,
  alGuardar,
  alPedirMejora,
}: {
  miembro: ProjectTeamMember | null
  cupos: TeamSeatSummary | null
  sinSenal: boolean
  alCerrar: () => void
  alGuardar: (tipo: ProjectUserType, rol: ProjectTeamRole) => Promise<{ ok: true } | { ok: false; error: string }>
  alPedirMejora: (tipo: ProjectUserType) => void
}) {
  const [seleccion, setSeleccion] = useState(() => (miembro ? seleccionDe(miembro) : ""))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState("")

  if (!miembro) return null

  const elegido = decodeTeamRoleSelection(seleccion)
  const tipoActual = getProjectUserTypeForTeamSelect(miembro.userType ?? PROJECT_TEAM_SELECTABLE_USER_TYPES[0])
  const sinLugar = elegido != null && elegido.userType !== tipoActual && isUserTypeAtSeatLimit(cupos, elegido.userType)

  const guardar = async () => {
    if (!elegido || guardando) return
    if (seleccion === seleccionDe(miembro)) {
      alCerrar()
      return
    }
    setGuardando(true)
    setError("")
    const resultado = await alGuardar(elegido.userType, elegido.role)
    setGuardando(false)
    if (resultado.ok) alCerrar()
    else setError(resultado.error)
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !guardando && alCerrar()}>
      <DialogContent
        title="Cambiar rol"
        description={`Actualizá el rol de ${nombreDe(miembro)}.`}
        footer={
          <>
            <Button variant="outline" onClick={alCerrar} disabled={guardando}>
              Cancelar
            </Button>
            <Button onClick={() => void guardar()} loading={guardando} loadingLabel="Guardando…" disabled={!elegido || sinLugar || sinSenal}>
              Guardar cambios
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-group">
          <div className="flex items-center gap-snug rounded-control border border-line bg-canvas px-group py-snug">
            <Avatar name={nombreDe(miembro) || miembro.email} src={miembro.avatarUrl} size="md" tone="naranja" />
            <div className="flex min-w-0 flex-1 flex-col gap-related">
              <p className="truncate text-label">{nombreDe(miembro)}</p>
              <p className="flex min-w-0 items-center gap-compact text-meta text-ink-muted">
                <Icon icon={Mail} size="xs" className="shrink-0" />
                <span className="truncate">{miembro.email}</span>
              </p>
            </div>
          </div>
          <Field label="Rol" required description={ayudaDelRol(cupos, elegido?.userType ?? "")}>
            <SelectorDeRol
              value={seleccion}
              invalid={sinLugar}
              onChange={(valor) => {
                setSeleccion(valor)
                if (error) setError("")
              }}
            />
          </Field>
          {sinLugar && elegido ? <AvisoDeLimite tipo={elegido.userType} alMejorar={() => alPedirMejora(elegido.userType)} sinSenal={sinSenal} /> : null}
          {sinSenal ? <Notice tone="caution">{AVISO_SIN_SENAL_PARA_CAMBIOS}</Notice> : null}
          {error ? <Notice tone="danger">{error}</Notice> : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ Invitar */

type CampoDelAlta = "nombre" | "apellido" | "rol" | "mail"
type ErrorDelAlta = { campo: CampoDelAlta | null; mensaje: string }
type DatosDelAlta = { nombre: string; apellido: string; mail: string; rol: string }

/** Invitar a alguien (o sumarte, si administrás la empresa). `inicial` viene armado para «unirme». */
function Invitar({
  inicial,
  unirmeMail,
  cupos,
  sinSenal,
  yaEstan,
  alCerrar,
  alEnviar,
  alPedirMejora,
}: {
  inicial: DatosDelAlta
  unirmeMail: string | null
  cupos: TeamSeatSummary | null
  sinSenal: boolean
  yaEstan: string[]
  alCerrar: () => void
  alEnviar: (datos: { firstName: string; lastName: string; email: string; userType: ProjectUserType; role: ProjectTeamRole }) => Promise<string | null>
  alPedirMejora: (tipo: ProjectUserType) => void
}) {
  const [datos, setDatos] = useState(inicial)
  const [error, setError] = useState<ErrorDelAlta | null>(null)
  const [enviando, setEnviando] = useState(false)

  const elegido = decodeTeamRoleSelection(datos.rol)
  const tipo = elegido?.userType ?? ""
  const sinLugar = isUserTypeAtSeatLimit(cupos, tipo)
  const esUnirme = unirmeMail != null && datos.mail.trim().toLowerCase() === unirmeMail.toLowerCase()
  const cambiar = (campo: keyof DatosDelAlta, valor: string) => {
    setDatos((previos) => ({ ...previos, [campo]: valor }))
    if (error) setError(null)
  }
  const errorDe = (campo: CampoDelAlta) => (error?.campo === campo ? error.mensaje : undefined)

  const enviar = async (evento?: FormEvent) => {
    evento?.preventDefault()
    if (enviando) return
    if (sinSenal) return setError({ campo: null, mensaje: AVISO_SIN_SENAL_PARA_CAMBIOS })
    const firstName = datos.nombre.trim()
    const lastName = datos.apellido.trim()
    const email = datos.mail.trim().toLowerCase()
    if (!email || !PATRON_DE_MAIL.test(email)) return setError({ campo: "mail", mensaje: "Ingresá un mail válido." })
    if (yaEstan.includes(email)) return setError({ campo: "mail", mensaje: "Ese mail ya está en el equipo." })
    if (!firstName) return setError({ campo: "nombre", mensaje: "Ingresá el nombre." })
    if (!lastName) return setError({ campo: "apellido", mensaje: "Ingresá el apellido." })
    if (!elegido) return setError({ campo: "rol", mensaje: "Elegí el rol." })
    if (sinLugar) return
    setEnviando(true)
    const problema = await alEnviar({ firstName, lastName, email, userType: elegido.userType, role: elegido.role })
    setEnviando(false)
    if (problema) setError({ campo: null, mensaje: problema })
    else alCerrar()
  }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && !enviando && alCerrar()}>
      <DialogContent
        size="wide"
        title={esUnirme ? "Unirme al equipo" : "Invitar al equipo"}
        description={esUnirme ? "Te sumás al equipo de esta obra con el rol que elijas." : "Le llega un mail para crear su cuenta y entrar a la obra."}
        footer={
          <>
            <Button variant="outline" onClick={alCerrar} disabled={enviando}>
              Cancelar
            </Button>
            <Button type="submit" form="invitar-al-equipo" loading={enviando} loadingLabel={esUnirme ? "Sumándote…" : "Invitando…"} disabled={sinLugar || sinSenal}>
              <Icon icon={UserPlus} /> {esUnirme ? "Unirme" : "Enviar invitación"}
            </Button>
          </>
        }
      >
        <form id="invitar-al-equipo" noValidate onSubmit={(evento) => void enviar(evento)} className="flex flex-col gap-group">
          <Field label="Mail" required error={errorDe("mail")}>
            <Input type="email" value={datos.mail} onChange={(e) => cambiar("mail", e.target.value)} placeholder="correo@ejemplo.com" autoComplete="email" />
          </Field>
          <div className="grid gap-snug sm:grid-cols-2">
            <Field label="Nombre" required error={errorDe("nombre")}>
              <Input value={datos.nombre} onChange={(e) => cambiar("nombre", e.target.value)} autoComplete="given-name" />
            </Field>
            <Field label="Apellido" required error={errorDe("apellido")}>
              <Input value={datos.apellido} onChange={(e) => cambiar("apellido", e.target.value)} autoComplete="family-name" />
            </Field>
          </div>
          <Field label="Rol" required error={errorDe("rol")} description={ayudaDelRol(cupos, tipo)}>
            <SelectorDeRol value={datos.rol} invalid={sinLugar} onChange={(valor) => cambiar("rol", valor)} />
          </Field>
          {sinLugar && tipo ? <AvisoDeLimite tipo={tipo} alMejorar={() => alPedirMejora(tipo)} sinSenal={sinSenal} /> : null}
          {sinSenal ? <Notice tone="caution">{AVISO_SIN_SENAL_PARA_CAMBIOS}</Notice> : null}
          {error && error.campo === null ? <Notice tone="danger">{error.mensaje}</Notice> : null}
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ Pantalla */

type AccionDeInvitacion = "copiar" | "reenviar" | "revocar"
type Vista = "miembros" | "invitaciones"
type Fila = { id: string; persona: ProjectTeamMember | ProjectTeamInvitation; miembro: ProjectTeamMember | null }

/** Cambios hechos acá mientras vuelve la copia nueva del servidor. Valen solo sobre los datos que los originaron. */
type CambiosLocales = { base: ProjectTeamData; valor: ProjectTeamData }

/** El tipo para mostrar y filtrar: el Owner cuenta como Admin en el filtro. */
const tipoDe = (p: { userType: ProjectUserType | null; userTypeLabel: string | null }) => (p.userType === "Owner" ? "Owner" : (p.userTypeLabel ?? p.userType ?? ""))

export function Equipo({ projectId, data, aviso }: { projectId: string; data: ProjectTeamData; aviso?: string | null }) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const obra = useProjectMeta()
  const enLinea = useEnLinea()
  const sinSenal = !enLinea
  const puedeAgregar = useProjectPermission("addUsers")
  const puedeEditarPermisos = useProjectPermission("editPermissions")

  // Cuando llegan datos nuevos (después de cada cambio se vuelven a pedir), los locales se descartan solos.
  const [locales, setLocales] = useState<CambiosLocales | null>(null)
  const equipo = locales && locales.base === data ? locales.valor : data
  const cambiar = (fn: (actual: ProjectTeamData) => ProjectTeamData) =>
    setLocales((previos) => ({ base: data, valor: fn(previos && previos.base === data ? previos.valor : data) }))
  const refrescar = () => void invalidateProjectQueries(queryClient, projectId)

  const { members: miembros, pendingInvitations: invitaciones, seatSummary: cupos, selfJoin: unirme } = equipo

  const [vista, setVista] = useState<Vista>("miembros")
  const [busqueda, setBusqueda] = useState("")
  const [filtroDeTipo, setFiltroDeTipo] = useState("todos")
  const [alta, setAlta] = useState<{ vez: number; inicial: DatosDelAlta } | null>(null)
  const [permisosAbiertos, setPermisosAbiertos] = useState(false)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [quitandoId, setQuitandoId] = useState<string | null>(null)
  const [revocandoId, setRevocandoId] = useState<string | null>(null)
  const [enCurso, setEnCurso] = useState<{ id: string; accion: AccionDeInvitacion } | null>(null)
  const [mejora, setMejora] = useState<{ tipo: ProjectUserType; vez: number; abierto: boolean } | null>(null)

  const pedirMejora = (tipo: ProjectUserType) => setMejora((previa) => ({ tipo, vez: (previa?.vez ?? 0) + 1, abierto: true }))
  const avisarSinSenal = () => toast.error(AVISO_SIN_SENAL_PARA_CAMBIOS)

  const abrirAlta = (desdeUnirme: boolean) =>
    setAlta((previa) => ({
      vez: (previa?.vez ?? 0) + 1,
      inicial:
        desdeUnirme && unirme
          ? { nombre: unirme.firstName, apellido: unirme.lastName, mail: unirme.email, rol: "" }
          : { nombre: "", apellido: "", mail: "", rol: "" },
    }))

  /* ---------- Alta */

  const agregar = async (datos: { firstName: string; lastName: string; email: string; userType: ProjectUserType; role: ProjectTeamRole }) => {
    try {
      const resultado = await sumarAlEquipo(projectId, datos)
      if (!resultado.ok) return resultado.error
      if (resultado.kind === "member") {
        const nuevo = resultado.member
        cambiar((actual) => ({
          ...actual,
          members: [...actual.members, nuevo],
          selfJoin: actual.selfJoin && actual.selfJoin.email.toLowerCase() === nuevo.email.toLowerCase() ? null : actual.selfJoin,
        }))
        setVista("miembros")
        toast.success(nuevo.isYou ? "Te sumaste al equipo." : `${nombreDe(nuevo)} se sumó al equipo.`)
      } else {
        const nueva = resultado.invitation
        cambiar((actual) => ({
          ...actual,
          pendingInvitations: [...actual.pendingInvitations.filter((i) => i.invitationId !== nueva.invitationId), nueva],
        }))
        setVista("invitaciones")
        toast.success(`Invitación enviada a ${nueva.email}.`)
      }
      refrescar()
      return null
    } catch {
      return ERROR_DE_RED
    }
  }

  /* ---------- Editar y quitar */

  const guardarMiembro = async (
    memberId: string,
    tipo: ProjectUserType,
    rolNuevo: ProjectTeamRole,
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (sinSenal) return { ok: false, error: AVISO_SIN_SENAL_PARA_CAMBIOS }
    try {
      const resultado = await editarMiembroDelEquipo(memberId, projectId, { userType: tipo, role: rolNuevo })
      if (!resultado.ok) return { ok: false, error: resultado.error }
      cambiar((actual) => ({
        ...actual,
        members: actual.members.map((m) =>
          m.memberId === memberId
            ? { ...m, userType: resultado.userType, userTypeLabel: resultado.userTypeLabel, roleLabel: resultado.roleLabel }
            : m,
        ),
      }))
      toast.success("Cambios guardados.")
      refrescar()
      return { ok: true }
    } catch {
      return { ok: false, error: ERROR_DE_RED }
    }
  }

  const quitar = async (memberId: string) => {
    if (sinSenal) {
      avisarSinSenal()
      throw new Error("sin señal")
    }
    let resultado: Awaited<ReturnType<typeof quitarDelEquipo>>
    try {
      resultado = await quitarDelEquipo(memberId, projectId)
    } catch {
      resultado = { ok: false, error: ERROR_DE_RED }
    }
    if (!resultado.ok) {
      toast.error(resultado.error)
      // El diálogo queda abierto para reintentar.
      throw new Error(resultado.error)
    }
    const quitado = miembros.find((m) => m.memberId === memberId)
    cambiar((actual) => ({
      ...actual,
      members: actual.members.filter((m) => m.memberId !== memberId),
      selfJoin: quitado?.isYou ? { firstName: quitado.firstName, lastName: quitado.lastName, email: quitado.email } : actual.selfJoin,
    }))
    refrescar()
    if (quitado?.isYou) toast.success("Saliste del equipo de la obra.")
    else if (quitado) toast.success(`Quitaste a ${nombreDe(quitado)} del equipo.`)
  }

  /* ---------- Invitaciones */

  const enInvitacion = async (invitationId: string, accion: AccionDeInvitacion) => {
    if (enCurso) return
    if (sinSenal) {
      avisarSinSenal()
      if (accion === "revocar") throw new Error("sin señal")
      return
    }
    setEnCurso({ id: invitationId, accion })
    try {
      if (accion === "copiar") {
        const resultado = await enlaceDeInvitacionDelEquipo(invitationId, projectId)
        if (!resultado.ok) return void toast.error(resultado.error)
        try {
          await navigator.clipboard.writeText(resultado.url)
          toast.success("Link copiado. El enlace anterior deja de funcionar.")
        } catch {
          toast.error("No se pudo copiar el link.")
        }
      } else if (accion === "reenviar") {
        const resultado = await reenviarInvitacionDelEquipo(invitationId, projectId)
        if (!resultado.ok) return void toast.error(resultado.error)
        toast.success("Invitación reenviada. El enlace anterior deja de funcionar.")
      } else {
        const resultado = await revocarInvitacionDelEquipo(invitationId, projectId)
        if (!resultado.ok) {
          toast.error(resultado.error)
          throw new Error(resultado.error)
        }
        cambiar((actual) => ({
          ...actual,
          pendingInvitations: actual.pendingInvitations.filter((i) => i.invitationId !== invitationId),
        }))
        toast.success("Invitación revocada.")
        refrescar()
      }
    } catch (error) {
      if (accion === "revocar") throw error
      toast.error(ERROR_DE_RED)
    } finally {
      setEnCurso(null)
    }
  }

  /* ---------- Lo que se ve */

  const consulta = busqueda.trim().toLowerCase()
  const pasaFiltros = (p: ProjectTeamMember | ProjectTeamInvitation) => {
    const tipo = tipoDe(p)
    if (filtroDeTipo !== "todos" && tipo !== filtroDeTipo && !(filtroDeTipo === "Admin" && tipo === "Owner")) return false
    return !consulta || `${nombreDe(p)} ${p.email} ${p.roleLabel}`.toLowerCase().includes(consulta)
  }
  const filas: Fila[] =
    vista === "miembros"
      ? miembros.filter(pasaFiltros).map((m) => ({ id: m.memberId, persona: m, miembro: m }))
      : invitaciones.filter(pasaFiltros).map((i) => ({ id: i.invitationId, persona: i, miembro: null }))
  const tiposDelFiltro = PROJECT_TEAM_SELECTABLE_USER_TYPES.map((tipo) => getProjectUserTypeDisplayLabel(tipo) ?? tipo)

  const editando = editandoId != null && puedeEditarPermisos ? (miembros.find((m) => m.memberId === editandoId) ?? null) : null
  const quitando = quitandoId != null && puedeEditarPermisos ? (miembros.find((m) => m.memberId === quitandoId) ?? null) : null
  const revocando = revocandoId != null ? (invitaciones.find((i) => i.invitationId === revocandoId) ?? null) : null

  const columnas: DataTableColumn<Fila>[] = [
    {
      key: "persona",
      header: "Persona",
      sortValue: (fila) => nombreDe(fila.persona) || fila.persona.email,
      cell: ({ persona, miembro }) => (
        <span className="flex min-w-0 items-center gap-snug">
          <Avatar name={nombreDe(persona) || persona.email} src={miembro?.avatarUrl ?? undefined} size="sm" tone={miembro ? "naranja" : undefined} />
          <span className="flex min-w-0 flex-col">
            <span className="flex min-w-0 items-center gap-compact text-label">
              <span className="truncate">{nombreDe(persona) || persona.email}</span>
              {miembro?.isYou ? (
                <Badge size="compact" tone="action">
                  Vos
                </Badge>
              ) : null}
            </span>
            <span className="truncate text-meta text-ink-muted">{persona.email}</span>
          </span>
        </span>
      ),
    },
    {
      key: "tipo",
      header: "Tipo",
      sortValue: (fila) => tipoDe(fila.persona),
      cell: ({ persona }) =>
        tipoDe(persona) ? (
          <Badge tone={persona.userType === "Owner" ? "action" : "neutral"} className="rounded-compact">
            {tipoDe(persona)}
          </Badge>
        ) : null,
    },
    { key: "rol", header: "Rol", sortValue: (fila) => fila.persona.roleLabel, cell: (fila) => fila.persona.roleLabel, hideBelow: "md" },
  ]

  const accionesDe = ({ persona, miembro }: Fila) => {
    const nombre = nombreDe(persona) || persona.email
    if (miembro) {
      if (isProtectedProjectOwnerMember(miembro.userType)) return <span className="text-meta text-ink-muted">Owner</span>
      if (!puedeEditarPermisos) return null
      return (
        <Menu>
          <MenuTrigger asChild>
            <IconButton icon={MoreHorizontal} label={`Acciones de ${nombre}`} size="compact" tooltip={false} />
          </MenuTrigger>
          <MenuContent>
            <MenuItem icon={SquarePen} disabled={sinSenal} onSelect={() => setEditandoId(miembro.memberId)}>
              Cambiar rol
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={Trash2} tone="danger" disabled={sinSenal} onSelect={() => setQuitandoId(miembro.memberId)}>
              {miembro.isYou ? "Salir del equipo" : "Quitar del equipo"}
            </MenuItem>
          </MenuContent>
        </Menu>
      )
    }
    if (!puedeAgregar) return null
    const invitacion = persona as ProjectTeamInvitation
    const ocupada = enCurso?.id === invitacion.invitationId
    return (
      <Menu>
        <MenuTrigger asChild>
          <IconButton icon={MoreHorizontal} label={`Acciones de ${nombre}`} size="compact" tooltip={false} loading={ocupada} disabled={enCurso != null} />
        </MenuTrigger>
        <MenuContent>
          <MenuItem icon={Link2} disabled={sinSenal} onSelect={() => void enInvitacion(invitacion.invitationId, "copiar")}>
            Copiar link de invitación
          </MenuItem>
          <MenuItem icon={RefreshCw} disabled={sinSenal} onSelect={() => void enInvitacion(invitacion.invitationId, "reenviar")}>
            Reenviar invitación
          </MenuItem>
          <MenuSeparator />
          <MenuItem icon={Trash2} tone="danger" disabled={sinSenal} onSelect={() => setRevocandoId(invitacion.invitationId)}>
            Revocar invitación
          </MenuItem>
        </MenuContent>
      </Menu>
    )
  }

  const cantidad = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

  return (
    <div className={ENVOLTORIO}>
      {aviso ? <p role="status" className="rounded-control bg-canvas-sunken px-group py-snug text-meta text-ink-muted">{aviso}</p> : null}
      {sinSenal ? <Notice tone="caution">{AVISO_SIN_SENAL_PARA_CAMBIOS}</Notice> : null}

      <PageHeader
        title="Equipo"
        description={`Quiénes trabajan en ${obra.name || "la obra"} y qué puede hacer cada uno.`}
        actions={
          puedeAgregar ? (
            <>
              {unirme ? (
                <Button variant="outline" disabled={sinSenal} onClick={() => abrirAlta(true)}>
                  Unirme al equipo
                </Button>
              ) : null}
              <Button disabled={sinSenal} onClick={() => abrirAlta(false)}>
                <Icon icon={UserPlus} /> Invitar
              </Button>
            </>
          ) : null
        }
      />

      {/* Los cupos del plan a la vista, con barra. Sin plan con límite, cuántos hay de cada tipo. */}
      <MetricStrip className="lg:grid-cols-3">
        {CUPOS.map(({ tipo, clave, titulo }) => {
          if (!cupos) {
            const n = [...miembros, ...invitaciones].filter((p) => p.userType === tipo).length
            return <MetricCard key={clave} label={titulo} value={String(n)} hint="La obra no tiene un plan con límite" />
          }
          const usados = cupos.usage[clave]
          const limite = cupos.limits[clave]
          const lleno = usados >= limite
          return (
            <MetricCard
              key={clave}
              label={titulo}
              value={`${usados} de ${limite}`}
              progress={{ value: limite > 0 ? Math.min(100, (usados / limite) * 100) : 100, tone: lleno ? "caution" : "action" }}
              hint={
                lleno ? (
                  <span className="flex flex-wrap items-center gap-x-compact">
                    Sin lugares libres
                    {puedeAgregar ? (
                      <>
                        {" · "}
                        <Link asChild tone="ink">
                          <button type="button" disabled={sinSenal} onClick={() => pedirMejora(tipo)} className="cursor-pointer disabled:cursor-not-allowed">
                            Pedir más
                          </button>
                        </Link>
                      </>
                    ) : null}
                  </span>
                ) : (
                  cantidad(limite - usados, "lugar libre", "lugares libres")
                )
              }
            />
          )
        })}
      </MetricStrip>

      {/* Qué ver, tipo y búsqueda: tres columnas iguales en escritorio, dos en tablet, una en celular. */}
      <div className="grid gap-snug sm:grid-cols-2 lg:grid-cols-3">
        <Segmented
          label="Qué ver"
          value={vista}
          onValueChange={(valor) => setVista(valor as Vista)}
          className="h-control w-full [&>button]:flex-1"
          options={[
            { value: "miembros", label: "Miembros", count: miembros.length },
            { value: "invitaciones", label: "Invitaciones", count: invitaciones.length },
          ]}
        />
        <Select value={filtroDeTipo} onValueChange={setFiltroDeTipo} aria-label="Tipo de usuario" icon={ListFilter} className="w-full">
          <SelectItem value="todos">Todos los tipos</SelectItem>
          {tiposDelFiltro.map((tipo) => (
            <SelectItem key={tipo} value={tipo}>
              {tipo}
            </SelectItem>
          ))}
        </Select>
        <InputGroup
          type="search"
          aria-label="Buscar en el equipo"
          placeholder="Buscar por nombre, mail o rol"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          onClear={() => setBusqueda("")}
          start={<Search />}
          groupClassName="min-w-0 sm:col-span-2 lg:col-span-1"
        />
      </div>
      {/* Solo al buscar o filtrar: sin eso, la cantidad ya está en la pestaña. */}
      {consulta || filtroDeTipo !== "todos" ? (
        <p className="-mt-snug text-meta text-ink-muted" aria-live="polite">
          {filas.length} de{" "}
          {vista === "miembros" ? cantidad(miembros.length, "persona", "personas") : cantidad(invitaciones.length, "invitación", "invitaciones")}
        </p>
      ) : null}

      <DataTable
        caption={vista === "miembros" ? "Miembros del equipo" : "Invitaciones pendientes"}
        columns={columnas}
        rows={filas}
        getRowId={(fila) => fila.id}
        defaultSort={{ key: "persona", direction: "asc" }}
        rowActions={accionesDe}
        empty={
          <p className="px-group py-8 text-center text-body text-ink-muted">
            {consulta || filtroDeTipo !== "todos"
              ? "Sin resultados para esa búsqueda."
              : vista === "miembros"
                ? "No hay miembros activos."
                : "No hay invitaciones pendientes."}
          </p>
        }
      />

      <section aria-labelledby="permisos" className="rounded-surface border border-line bg-canvas-raised p-group">
        <h2 id="permisos">
          <button
            type="button"
            aria-expanded={permisosAbiertos}
            aria-controls="tabla-permisos"
            onClick={() => setPermisosAbiertos((valor) => !valor)}
            className="focus-ring flex w-full max-w-none! cursor-pointer items-center gap-compact rounded-box text-left text-section"
          >
            <Icon icon={ShieldCheck} className="text-ink-muted" />
            <span className="flex-1">Qué puede hacer cada tipo</span>
            <Icon icon={ChevronDown} className={cn("text-ink-muted transition-transform duration-(--duration-base)", permisosAbiertos && "rotate-180")} />
          </button>
        </h2>
        {permisosAbiertos ? (
          <div id="tabla-permisos" className="mt-group">
            <TablaDePermisos conDescripciones />
          </div>
        ) : null}
      </section>

      {alta ? (
        <Invitar
          key={alta.vez}
          inicial={alta.inicial}
          unirmeMail={unirme?.email ?? null}
          cupos={cupos}
          sinSenal={sinSenal}
          yaEstan={[...miembros.map((m) => m.email), ...invitaciones.map((i) => i.email)].map((m) => m.toLowerCase())}
          alCerrar={() => setAlta(null)}
          alEnviar={agregar}
          alPedirMejora={pedirMejora}
        />
      ) : null}

      <EditarMiembro
        key={editando?.memberId ?? "nadie"}
        miembro={editando}
        cupos={cupos}
        sinSenal={sinSenal}
        alCerrar={() => setEditandoId(null)}
        alGuardar={(tipo, rolNuevo) =>
          editando ? guardarMiembro(editando.memberId, tipo, rolNuevo) : Promise.resolve({ ok: false as const, error: "No encontramos al miembro." })
        }
        alPedirMejora={pedirMejora}
      />

      <ConfirmDialog
        open={quitando != null}
        onOpenChange={(abierto) => !abierto && setQuitandoId(null)}
        title={quitando?.isYou ? "¿Salir del equipo?" : `¿Quitar a ${quitando ? nombreDe(quitando) : ""} del equipo?`}
        description={
          quitando?.isYou
            ? "Vas a salir del equipo de esta obra. Vas a poder seguir administrándola desde la empresa."
            : "Deja de tener acceso a esta obra. Lo que cargó se mantiene."
        }
        confirmLabel={quitando?.isYou ? "Salir del equipo" : "Quitar del equipo"}
        tone="danger"
        onConfirm={() => (quitando ? quitar(quitando.memberId) : undefined)}
      />

      <ConfirmDialog
        open={revocando != null}
        onOpenChange={(abierto) => !abierto && setRevocandoId(null)}
        title={`¿Revocar la invitación de ${revocando ? nombreDe(revocando) || revocando.email : ""}?`}
        description="El link que recibió deja de funcionar. Podés volver a invitarla cuando quieras."
        confirmLabel="Revocar invitación"
        tone="danger"
        onConfirm={() => (revocando ? enInvitacion(revocando.invitationId, "revocar") : undefined)}
      />

      <PedirMejoraDePlan
        key={mejora?.vez ?? 0}
        projectId={projectId}
        tipo={mejora?.tipo ?? null}
        abierto={mejora?.abierto ?? false}
        alCambiar={(abierto) => setMejora((previa) => (previa ? { ...previa, abierto } : previa))}
        sinSenal={sinSenal}
      />
    </div>
  )
}

/** Equipo mientras carga: la misma forma que la pantalla, para que no salte al llegar. */
export function EquipoCargando() {
  return (
    <div role="status" aria-busy className={ENVOLTORIO}>
      <span className="sr-only">Cargando el equipo…</span>
      <div className="flex flex-col gap-group sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-compact">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-[min(100%,360px)]" />
        </div>
        <Skeleton className="h-10 w-full sm:w-32" />
      </div>
      <div className="grid gap-snug lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-surface" />
        ))}
      </div>
      <div className="grid gap-snug sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full sm:col-span-2 lg:col-span-1" />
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

export function EquipoError({ reintentar }: { reintentar: () => void }) {
  return (
    <EmptyState
      icon={AlertTriangle}
      title="No pudimos cargar el equipo"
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
