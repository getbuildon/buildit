"use server"

import { getBackofficeCompanies, type BackofficeCompanyRow } from "@/app/backoffice/empresas/actions"
import { getBackofficeProjects, type BackofficeProjectRow } from "@/app/backoffice/proyectos/actions"
import { getBackofficeUsers, type BackofficeUserRow } from "@/app/backoffice/usuarios/actions"
import { requireBackofficeUser } from "@/lib/auth/backofficeAccess"
import { createAdminClient } from "@/utils/supabase/admin"

/** Las fichas del backoffice: una persona, una empresa o una obra con todo lo vinculado. */

const una = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null))

/** Una invitación a una obra que todavía no se aceptó. */
export type InvitacionPendiente = {
  id: string
  nombre: string
  email: string
  detalle: string
  venceEl: string | null
  obra: { id: string; nombre: string } | null
}

async function leerInvitaciones(filtro: { columna: "project_id" | "email"; valor: string }): Promise<InvitacionPendiente[]> {
  const { data, error } = await createAdminClient()
    .from("project_invitations")
    .select("id, email, first_name, last_name, status, expires_at, user_types ( label ), project_roles ( label ), project:projects ( id, name )")
    .in("status", ["pending", "expired"])
    .eq(filtro.columna, filtro.valor)
    .order("created_at", { ascending: false })
    .limit(200)
  if (error) throw new Error(error.message)
  return (data ?? []).map((i) => {
    const obra = una(i.project as unknown as { id: string; name: string | null } | null)
    const tipo = una(i.user_types as unknown as { label: string } | null)
    const rol = una(i.project_roles as unknown as { label: string } | null)
    return {
      id: i.id as string,
      nombre: [i.first_name, i.last_name].filter(Boolean).join(" ").trim() || (i.email as string),
      email: i.email as string,
      detalle: [...new Set([rol?.label, tipo?.label].filter(Boolean))].join(" · "),
      venceEl: (i.expires_at as string | null) ?? null,
      obra: obra ? { id: obra.id, nombre: obra.name?.trim() || "Obra sin título" } : null,
    }
  })
}

/** Cómo llega una persona a una obra. */
export type ObraDeUsuario = {
  id: string
  nombre: string
  empresa: { id: string; nombre: string } | null
  vinculos: string[]
}

export async function getFichaDeUsuario(id: string): Promise<{ usuario: BackofficeUserRow; obras: ObraDeUsuario[]; invitaciones: InvitacionPendiente[] } | null> {
  await requireBackofficeUser()
  const admin = createAdminClient()
  const usuario = (await getBackofficeUsers({ ids: [id], pageSize: 1 })).users[0]
  if (!usuario) return null

  type Obra = { id: string; name: string | null; companies: { id: string; name: string } | { id: string; name: string }[] | null }
  const COLUMNAS = "id, name, companies ( id, name )"
  const conTodas = usuario.memberships.filter((m) => m.roleSlug === "owner" || m.roleSlug === "admin")

  const [invitaciones, miembro, cliente, porEmpresa] = await Promise.all([
    leerInvitaciones({ columna: "email", valor: usuario.email.trim().toLowerCase() }),
    admin
      .from("project_members")
      .select(`user_types ( slug, label ), project_roles ( slug, label ), project:projects ( ${COLUMNAS} )`)
      .eq("user_id", id)
      .eq("is_active", true),
    admin
      .from("unit_clients")
      .select(`unit:project_units!inner ( code, project:projects ( ${COLUMNAS} ) )`)
      .eq("user_id", id)
      .eq("status", "active"),
    conTodas.length > 0
      ? admin.from("projects").select(`${COLUMNAS}, company_id`).in("company_id", conTodas.map((m) => m.companyId)).order("name")
      : Promise.resolve({ data: [], error: null }),
  ])
  const error = miembro.error ?? cliente.error ?? porEmpresa.error
  if (error) throw new Error(error.message)

  const obras = new Map<string, ObraDeUsuario>()
  const sumar = (obra: Obra | null, vinculo: string) => {
    if (!obra) return
    const empresa = una(obra.companies)
    const previa = obras.get(obra.id) ?? {
      id: obra.id,
      nombre: obra.name?.trim() || "Obra sin título",
      empresa: empresa ? { id: empresa.id, nombre: empresa.name } : null,
      vinculos: [],
    }
    if (!previa.vinculos.includes(vinculo)) previa.vinculos.push(vinculo)
    obras.set(obra.id, previa)
  }

  type Etiqueta = { slug: string; label: string }
  for (const m of miembro.data ?? []) {
    const tipo = una(m.user_types as Etiqueta | Etiqueta[] | null)
    const rol = una(m.project_roles as Etiqueta | Etiqueta[] | null)
    // El cliente se describe con sus unidades.
    if (tipo?.slug === "cliente") sumar(una(m.project as unknown as Obra | Obra[] | null), "Cliente")
    else sumar(una(m.project as unknown as Obra | Obra[] | null), [rol?.label, tipo?.label].filter(Boolean).join(" · ") || "Equipo")
  }
  for (const c of cliente.data ?? []) {
    const unidad = una(c.unit as unknown as { code: string | null; project: Obra | Obra[] | null } | null)
    sumar(una(unidad?.project), unidad?.code ? `Cliente de ${unidad.code}` : "Cliente")
  }
  for (const o of (porEmpresa.data ?? []) as (Obra & { company_id: string })[]) {
    const vinculo = conTodas.find((m) => m.companyId === o.company_id)
    sumar(o, `${vinculo?.role ?? "Admin"} de la empresa`)
  }

  return {
    usuario,
    invitaciones,
    obras: [...obras.values()]
      .map((o) => ({ ...o, vinculos: o.vinculos.some((v) => v.startsWith("Cliente de ")) ? o.vinculos.filter((v) => v !== "Cliente") : o.vinculos }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
  }
}

export async function getFichaDeEmpresa(id: string): Promise<{ empresa: BackofficeCompanyRow; obras: BackofficeProjectRow[]; hayMas: number } | null> {
  await requireBackofficeUser()
  const [empresas, obras] = await Promise.all([
    getBackofficeCompanies({ ids: [id], pageSize: 1 }),
    getBackofficeProjects({ companyId: id, pageSize: 100, orden: { key: "nombre", direction: "asc" } }),
  ])
  const empresa = empresas.companies[0]
  if (!empresa) return null
  return { empresa, obras: obras.projects, hayMas: Math.max(0, obras.totalCount - obras.projects.length) }
}

export type PersonaDeObra = { userId: string; nombre: string; email: string; avatarUrl: string | null; detalle: string; esCliente: boolean }

export async function getFichaDeObra(id: string): Promise<{ obra: BackofficeProjectRow; personas: PersonaDeObra[]; invitaciones: InvitacionPendiente[] } | null> {
  await requireBackofficeUser()
  const admin = createAdminClient()
  const [invitaciones, obras, miembros, clientes] = await Promise.all([
    leerInvitaciones({ columna: "project_id", valor: id }),
    getBackofficeProjects({ ids: [id], pageSize: 1 }),
    admin
      .from("project_members")
      .select("user_id, first_name, last_name, user_types ( slug, label ), project_roles ( slug, label )")
      .eq("project_id", id)
      .eq("is_active", true),
    admin.from("unit_clients").select("user_id, unit:project_units!inner ( code, project_id )").eq("status", "active").eq("unit.project_id", id),
  ])
  const obra = obras.projects[0]
  if (!obra) return null
  const error = miembros.error ?? clientes.error
  if (error) throw new Error(error.message)

  const unidadesDe = new Map<string, string[]>()
  for (const c of clientes.data ?? []) {
    const unidad = una(c.unit as unknown as { code: string | null } | null)
    unidadesDe.set(c.user_id as string, [...(unidadesDe.get(c.user_id as string) ?? []), unidad?.code?.trim() || "unidad sin código"])
  }
  type Etiqueta = { slug: string; label: string }
  const fichas = new Map((miembros.data ?? []).map((m) => [m.user_id as string, m]))
  const ids = [...new Set([...fichas.keys(), ...unidadesDe.keys()])]
  const perfiles = new Map<string, { email: string; avatar_url: string | null; first_name: string | null; last_name: string | null }>()
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error: fallo } = await admin.from("profiles").select("id, email, avatar_url, first_name, last_name").in("id", ids.slice(i, i + 150))
    if (fallo) throw new Error(fallo.message)
    for (const p of data ?? []) perfiles.set(p.id as string, p)
  }

  const personas = ids.map((userId): PersonaDeObra => {
    const m = fichas.get(userId)
    const p = perfiles.get(userId)
    const tipo = una(m?.user_types as Etiqueta | Etiqueta[] | null | undefined)
    const rol = una(m?.project_roles as Etiqueta | Etiqueta[] | null | undefined)
    const unidades = unidadesDe.get(userId)
    const enEquipo = Boolean(m) && tipo?.slug !== "cliente"
    return {
      userId,
      nombre:
        [m?.first_name ?? p?.first_name, m?.last_name ?? p?.last_name].filter(Boolean).join(" ").trim() || p?.email || "Sin nombre",
      email: p?.email ?? "",
      avatarUrl: p?.avatar_url ?? null,
      detalle: [enEquipo ? [rol?.label, tipo?.label].filter(Boolean).join(" · ") : null, unidades ? `Cliente de ${unidades.join(", ")}` : null]
        .filter(Boolean)
        .join(" · ") || "Cliente",
      esCliente: !enEquipo,
    }
  })
  return { obra, invitaciones, personas: personas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es")) }
}
