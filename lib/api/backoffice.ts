"use client"

import type { QueryClient } from "@tanstack/react-query"

import { getBackofficeDashboardMetrics } from "@/app/backoffice/dashboard/actions"
import { getBackofficeResumenExtras, type ExtrasDelResumen } from "@/app/backoffice/dashboard/datosDelResumen"
import { getTotalesDeCobranza, type TotalesDeCobranza } from "@/app/backoffice/clientes/datosDeCobranzas"
import {
  buscarEmpresasParecidas,
  getBackofficeCompanies,
  getBackofficeCompanyMembers,
  searchBackofficeMemberCandidates,
  searchBackofficeOwnerCandidates,
  type BackofficeCompanyRole,
  type BackofficeOwnerCandidate,
  type EmpresaParecida,
  type BackofficeCompaniesResult,
  type BackofficeCompanyMember,
  type BackofficeCompanyRow,
  type GetBackofficeCompaniesParams,
} from "@/app/backoffice/empresas/actions"
import {
  getFichaDeEmpresa,
  getFichaDeObra,
  getFichaDeUsuario,
  type InvitacionPendiente,
  type ObraDeUsuario,
  type PersonaDeObra,
} from "@/app/backoffice/fichas"
import {
  getBackofficeUsers,
  type BackofficeUserRow,
  type BackofficeUsersResult,
  type GetBackofficeUsersParams,
} from "@/app/backoffice/usuarios/actions"
import {
  getBackofficeProjectBilling,
  getBackofficeProjectSubscription,
  getBackofficeProjects,
  listBackofficeSubscriptionPlans,
  searchBackofficeProjectCompanyCandidates,
  type BackofficeProjectCompanyCandidate,
  type BackofficeProjectRow,
  type BackofficeProjectsResult,
  type GetBackofficeProjectsParams,
} from "@/app/backoffice/proyectos/actions"
import { leerAyudaDelBackofficeAction, leerMetricasDeAyudaAction } from "@/app/backoffice/ayuda/actions"
import { apiDisponible, pedirALaApi } from "@/lib/api/navegador"
import type { AyudaDelBackoffice, MetricasDeAyuda } from "@/lib/ayuda/tipos"
import { BACKOFFICE_QUERY_GC_MS, BACKOFFICE_QUERY_STALE_MS, backofficeQueryKeys } from "@/lib/backoffice/backofficeQueryKeys"
import type { BackofficeDashboardMetrics } from "@/lib/backoffice/dashboardMetrics"
import { getBackofficePlanFilterLabel } from "@/lib/backoffice/proyectosFilters"
import {
  armarFacturacion,
  armarPlanes,
  armarSuscripcion,
  type FilaDeCargo,
  type FilaDeSuscripcion,
  type SubscriptionPlanRow,
} from "@/lib/backoffice/armadoDeObra"
import type { BackofficeProjectSubscriptionDetails, BackofficeSubscriptionPlanOption } from "@/lib/backoffice/projectSubscriptionForm"
import type { SubscriptionBillingSummary } from "@/lib/backoffice/subscriptionBilling"
import { resolveBackofficeUsersStatusFilter } from "@/lib/backoffice/usuariosQuery"
import { COMPANY_ROLES, formatCompanyRole, type CompanyRole } from "@/lib/company/formatCompanyRole"
import {
  armarParaAtender,
  mesesFacturados,
  metricasDelPeriodo,
  type ParaAtenderCrudo,
  type ResumenCrudo,
} from "@/lib/backoffice/resumenCrudo"

/**
 * Lecturas del backoffice. Donde hay servidor de datos (buildon-api) van directo ahí: en paralelo,
 * cerca de la base y sin pasar por el servidor de la app, que atiende las acciones de a una. Si
 * no hay (producción, por ahora), las mismas acciones del servidor de la app de siempre.
 * Nada se guarda en el dispositivo: son datos de toda la plataforma; quedan solo en memoria.
 */

function sinVersion<T extends object>(respuesta: T & { version?: string }): T {
  const copia = { ...respuesta }
  delete copia.version
  return copia
}

/** Los datos crudos del Resumen: una sola lectura sirve para cualquier período. */
function crudoDelResumen(queryClient: QueryClient) {
  return queryClient.fetchQuery({
    queryKey: [...backofficeQueryKeys.all, "resumen-crudo"],
    queryFn: async () => sinVersion(await pedirALaApi<ResumenCrudo & { version?: string }>("/backoffice/resumen")),
    staleTime: BACKOFFICE_QUERY_STALE_MS,
    gcTime: BACKOFFICE_QUERY_GC_MS,
  })
}

/** Las métricas de un período (y, si se pide, las del período con que se compara). */
export async function leerMetricasDelResumen(
  queryClient: QueryClient,
  actual: { period?: string; from?: string; to?: string },
  anterior?: { from: string; to: string } | null,
): Promise<[BackofficeDashboardMetrics, BackofficeDashboardMetrics | null]> {
  if (!apiDisponible()) {
    return Promise.all([
      getBackofficeDashboardMetrics(actual),
      anterior ? getBackofficeDashboardMetrics({ period: "custom", ...anterior }) : null,
    ])
  }
  const crudo = await crudoDelResumen(queryClient)
  return [metricasDelPeriodo(crudo, actual), anterior ? metricasDelPeriodo(crudo, { period: "custom", ...anterior }) : null]
}

/** Facturación por mes y lo que necesita atención. */
export async function leerExtrasDelResumen(queryClient: QueryClient): Promise<ExtrasDelResumen> {
  if (!apiDisponible()) return getBackofficeResumenExtras()
  const [crudo, atender] = await Promise.all([
    crudoDelResumen(queryClient),
    pedirALaApi<ParaAtenderCrudo & { version?: string }>("/backoffice/resumen/atender"),
  ])
  return { meses: mesesFacturados(crudo.cargos), ...armarParaAtender(sinVersion(atender)) }
}

/** Lo que se factura por mes y lo que se debe, sumando todas las obras. */
export async function leerTotalesDeCobranza(): Promise<TotalesDeCobranza> {
  if (!apiDisponible()) return getTotalesDeCobranza()
  return sinVersion(await pedirALaApi<TotalesDeCobranza & { version?: string }>("/backoffice/cobranzas/totales"))
}

type FilaDeObraApi = Omit<BackofficeProjectRow, "planLabel"> & { planSlug: string | null }
type ObrasApi = Omit<BackofficeProjectsResult, "projects" | "totalCount"> & { total: number; filas: FilaDeObraApi[] }

const conEtiqueta = ({ planSlug, ...fila }: FilaDeObraApi): BackofficeProjectRow => ({
  ...fila,
  planLabel: planSlug ? getBackofficePlanFilterLabel(planSlug) : null,
})

/** Obras del backoffice (busca, filtra, ordena y pagina en la base). */
/** Una dirección con los parámetros que tienen valor. */
function conParametros(ruta: string, valores: Record<string, string | number | undefined | null>) {
  const q = new URLSearchParams()
  for (const [clave, valor] of Object.entries(valores)) {
    if (valor !== undefined && valor !== null && valor !== "") q.set(clave, String(valor))
  }
  const texto = q.toString()
  return texto ? `${ruta}?${texto}` : ruta
}

const deLista = (params: { page?: number; pageSize?: number; search?: string; orden?: { key: string; direction: string }; ids?: string[] }) => ({
  page: params.page,
  pageSize: params.pageSize,
  q: params.search?.trim(),
  orden: params.orden?.key,
  dir: params.orden?.direction,
  ids: params.ids?.join(","),
})

export async function leerObrasDelBackoffice(params: GetBackofficeProjectsParams = {}): Promise<BackofficeProjectsResult> {
  if (!apiDisponible()) return getBackofficeProjects(params)
  const datos = await pedirALaApi<ObrasApi>(
    conParametros("/backoffice/obras", {
      ...deLista(params),
      planes: params.planSlugs?.join(","),
      estados: params.statuses?.join(","),
      conDeuda: params.conDeuda ? "1" : undefined,
      empresa: params.companyId,
    }),
  )
  return {
    projects: datos.filas.map(conEtiqueta),
    conteo: datos.conteo,
    conDeuda: datos.conDeuda,
    totalCount: datos.total,
    page: datos.page,
    pageSize: datos.pageSize,
    totalPages: datos.totalPages,
  }
}

type FichaDeObra = { obra: BackofficeProjectRow; personas: PersonaDeObra[]; invitaciones: InvitacionPendiente[] }

/** La ficha de una obra; null si no existe. */
export async function leerFichaDeObra(id: string): Promise<FichaDeObra | null> {
  if (!apiDisponible()) return getFichaDeObra(id)
  const datos = await pedirALaApi<{ obra: FilaDeObraApi | null; personas: PersonaDeObra[]; invitaciones: InvitacionPendiente[] }>(
    `/backoffice/obras/${encodeURIComponent(id)}`,
  )
  return datos.obra ? { obra: conEtiqueta(datos.obra), personas: datos.personas, invitaciones: datos.invitaciones } : null
}

/** La suscripción de una obra (null si no tiene). */
export async function leerSuscripcionDeObra(id: string): Promise<BackofficeProjectSubscriptionDetails | null> {
  if (!apiDisponible()) return getBackofficeProjectSubscription(id)
  const { suscripcion } = await pedirALaApi<{ suscripcion: FilaDeSuscripcion | null }>(`/backoffice/obras/${encodeURIComponent(id)}/suscripcion`)
  return armarSuscripcion(suscripcion)
}

/** Movimientos, saldo y deuda de una obra. */
export async function leerFacturacionDeObra(id: string): Promise<SubscriptionBillingSummary> {
  if (!apiDisponible()) return getBackofficeProjectBilling(id)
  const datos = await pedirALaApi<{ cargos: FilaDeCargo[]; intervalo: string | null }>(`/backoffice/obras/${encodeURIComponent(id)}/facturacion`)
  return armarFacturacion(datos.cargos, datos.intervalo)
}

/** Los planes que se ofrecen. */
export async function leerPlanes(): Promise<BackofficeSubscriptionPlanOption[]> {
  if (!apiDisponible()) return listBackofficeSubscriptionPlans()
  return armarPlanes((await pedirALaApi<{ planes: SubscriptionPlanRow[] }>("/backoffice/planes")).planes)
}

type Paginado<F> = { total: number; filas: F[]; page: number; pageSize: number; totalPages: number }

export async function leerEmpresasDelBackoffice(params: GetBackofficeCompaniesParams = {}): Promise<BackofficeCompaniesResult> {
  if (!apiDisponible()) return getBackofficeCompanies(params)
  const datos = await pedirALaApi<Paginado<BackofficeCompanyRow>>(conParametros("/backoffice/empresas", deLista(params)))
  return { companies: datos.filas, totalCount: datos.total, page: datos.page, pageSize: datos.pageSize, totalPages: datos.totalPages }
}

type FilaDeUsuarioApi = Omit<BackofficeUserRow, "memberships"> & { memberships: (Omit<BackofficeUserRow["memberships"][number], "roleSlug">)[] }

const conRoles = (u: FilaDeUsuarioApi): BackofficeUserRow => ({
  ...u,
  memberships: u.memberships.map((m) => ({ ...m, roleSlug: m.role, role: formatCompanyRole(m.role) })),
})

export async function leerUsuariosDelBackoffice(params: GetBackofficeUsersParams = {}): Promise<BackofficeUsersResult> {
  if (!apiDisponible()) return getBackofficeUsers(params)
  const datos = await pedirALaApi<Paginado<FilaDeUsuarioApi> & { conteo: BackofficeUsersResult["conteo"] }>(
    conParametros("/backoffice/usuarios", { ...deLista(params), estado: resolveBackofficeUsersStatusFilter(params.statuses ?? []) }),
  )
  return {
    users: datos.filas.map(conRoles),
    totalCount: datos.total,
    page: datos.page,
    pageSize: datos.pageSize,
    totalPages: datos.totalPages,
    conteo: datos.conteo,
  }
}

/** Las personas activas de una empresa, con su rol. */
export async function leerPersonasDeEmpresa(id: string): Promise<BackofficeCompanyMember[]> {
  if (!apiDisponible()) return getBackofficeCompanyMembers(id)
  const { personas } = await pedirALaApi<{
    personas: { id: string; userId: string; role: string; nombre: string; apellido: string; email: string }[]
  }>(`/backoffice/empresas/${encodeURIComponent(id)}/personas`)
  return personas.flatMap((p) =>
    (COMPANY_ROLES as readonly string[]).includes(p.role)
      ? [{ id: p.id, userId: p.userId, name: [p.nombre, p.apellido].filter(Boolean).join(" ").trim() || p.email, email: p.email, role: p.role as CompanyRole }]
      : [],
  )
}

/** La ficha de una empresa: sus datos y sus obras (hasta 100). Las dos lecturas van juntas. */
export async function leerFichaDeEmpresa(
  id: string,
): Promise<{ empresa: BackofficeCompanyRow; obras: BackofficeProjectRow[]; hayMas: number } | null> {
  if (!apiDisponible()) return getFichaDeEmpresa(id)
  const [empresas, obras] = await Promise.all([
    leerEmpresasDelBackoffice({ ids: [id], pageSize: 1 }),
    leerObrasDelBackoffice({ companyId: id, pageSize: 100, orden: { key: "nombre", direction: "asc" } }),
  ])
  const empresa = empresas.companies[0]
  if (!empresa) return null
  return { empresa, obras: obras.projects, hayMas: Math.max(0, obras.totalCount - obras.projects.length) }
}

/** La ficha de una persona: sus datos, las obras a las que llega y sus invitaciones pendientes. */
export async function leerFichaDeUsuario(
  id: string,
): Promise<{ usuario: BackofficeUserRow; obras: ObraDeUsuario[]; invitaciones: InvitacionPendiente[] } | null> {
  if (!apiDisponible()) return getFichaDeUsuario(id)
  const datos = await pedirALaApi<{ usuario: FilaDeUsuarioApi | null; obras: ObraDeUsuario[]; invitaciones: InvitacionPendiente[] }>(
    `/backoffice/usuarios/${encodeURIComponent(id)}`,
  )
  return datos.usuario ? { usuario: conRoles(datos.usuario), obras: datos.obras, invitaciones: datos.invitaciones } : null
}

async function buscar<T>(que: string, valores: Record<string, string | undefined>): Promise<T[]> {
  return (await pedirALaApi<{ resultados: T[] }>(conParametros(`/backoffice/buscar/${que}`, valores))).resultados
}

/** Empresas por nombre (alta de obra). */
export function buscarEmpresas(texto: string): Promise<BackofficeProjectCompanyCandidate[]> {
  if (!apiDisponible()) return searchBackofficeProjectCompanyCandidates(texto)
  return buscar("empresas", { q: texto })
}

/** Empresas con un nombre igual o parecido, para avisar antes de crear otra. */
export function buscarParecidas(nombre: string, excluir?: string): Promise<EmpresaParecida[]> {
  if (!apiDisponible()) return buscarEmpresasParecidas(nombre, excluir)
  return buscar("parecidas", { q: nombre, excluir })
}

/** Personas para ser dueñas de una empresa. */
export function buscarDuenos(texto: string): Promise<BackofficeOwnerCandidate[]> {
  if (!apiDisponible()) return searchBackofficeOwnerCandidates(texto)
  return buscar("personas", { q: texto, rol: "owner" })
}

/** Personas para sumar a una empresa con un rol. */
export function buscarMiembros(texto: string, opciones: { companyId?: string; role?: BackofficeCompanyRole }): Promise<BackofficeOwnerCandidate[]> {
  if (!apiDisponible()) return searchBackofficeMemberCandidates(texto, opciones)
  return buscar("personas", { q: texto, empresa: opciones.companyId, rol: opciones.role })
}

/* ------------------------------------------------------------------ Centro de ayuda */

export async function leerAyudaDelBackoffice(): Promise<AyudaDelBackoffice> {
  if (!apiDisponible()) return leerAyudaDelBackofficeAction()
  return sinVersion(await pedirALaApi<AyudaDelBackoffice & { version?: string }>("/backoffice/ayuda"))
}

export async function leerMetricasDeAyuda(): Promise<MetricasDeAyuda> {
  if (!apiDisponible()) return leerMetricasDeAyudaAction()
  return sinVersion(await pedirALaApi<MetricasDeAyuda & { version?: string }>("/backoffice/ayuda/metricas"))
}
