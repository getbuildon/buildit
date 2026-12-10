import { buildDashboardMetrics, type BackofficeDashboardMetrics } from "@/lib/backoffice/dashboardMetrics"
import { resolveDashboardPeriod } from "@/lib/backoffice/dashboardPeriod"
import { ARGENTINA_TIME_ZONE } from "@/lib/datetime/argentinaDateTime"

/**
 * Las cuentas del Resumen del backoffice a partir de los datos crudos que manda el servidor de
 * datos (buildon-api, src/rutas/backoffice.ts). Corren en el navegador: con una sola lectura sale
 * cualquier período, así cambiar el rango no pide nada.
 */

export type ResumenCrudo = {
  /** Fechas de alta, ordenadas. */
  perfiles: string[]
  empresas: string[]
  /** Fechas en que cada cuenta confirmó su correo, ordenadas. */
  confirmados: string[]
  obras: { id: string; estado: string; empresa: string; creada: string }[]
  suscripciones: {
    obra: string
    estado: string
    renueva: string | null
    intervalo: string
    creada: string
    actualizada: string
    plan: string
    mensual: number | null
    anualPorMes: number | null
  }[]
  cargos: { obra: string; empresa: string; monto: number; fecha: string }[]
}

export type ParaAtenderCrudo = {
  deudoras: { total: number; filas: { id: string; nombre: string; deuda: number; empresa: string | null; ultimoPago: string | null }[] }
  obras: { id: string; nombre: string | null; estado: string; creada: string }[]
  conPlan: string[]
  sinConfirmar: { id: string; email: string; creado: string }[]
}

export type ParaAtender = {
  id: string
  tipo: "deuda" | "borrador" | "sin-plan" | "sin-confirmar"
  titulo: string
  detalle: string
  /** A dónde ir a resolverlo. */
  href: string
}

export type ExtrasDelResumen = {
  meses: { label: string; value: number }[]
  atender: ParaAtender[]
  /** Cuántas cosas hay en total (la lista muestra las primeras). */
  totalParaAtender: number
}

/** Cuántas fechas (ordenadas) caen en [desde, hasta]. */
function entre(fechas: string[], desde: number, hasta: number): number {
  let n = 0
  for (const f of fechas) {
    const t = new Date(f).getTime()
    if (t > hasta) break
    if (t >= desde) n += 1
  }
  return n
}

/** Las métricas de un período, igual que getBackofficeDashboardMetrics. */
export function metricasDelPeriodo(
  crudo: ResumenCrudo,
  params: { period?: string; from?: string; to?: string },
): BackofficeDashboardMetrics {
  const period = resolveDashboardPeriod(params)
  const inicio = period.start.getTime()
  const fin = period.end.getTime()
  const hastaElFin = (fecha: string) => new Date(fecha).getTime() <= fin
  const suscripcion = new Map(crudo.suscripciones.map((s) => [s.obra, s]))

  return buildDashboardMetrics({
    period,
    totalUsers: entre(crudo.perfiles, -Infinity, fin),
    newUsers: entre(crudo.perfiles, inicio, fin),
    confirmedUsers: entre(crudo.confirmados, -Infinity, fin),
    confirmedUsersInPeriod: entre(crudo.confirmados, inicio, fin),
    totalCompanies: entre(crudo.empresas, -Infinity, fin),
    newCompanies: entre(crudo.empresas, inicio, fin),
    records: crudo.obras
      .filter((o) => hastaElFin(o.creada))
      .map((o) => {
        const s = suscripcion.get(o.id)
        return {
          projectId: o.id,
          projectStatus: o.estado,
          companyId: o.empresa,
          createdAt: o.creada,
          updatedAt: s?.actualizada ?? o.creada,
          subscription: s
            ? {
                status: s.estado,
                renewsAt: s.renueva,
                billingInterval: s.intervalo === "annual" ? "annual" : "monthly",
                planSlug: s.plan,
                monthlyPriceUsd: s.mensual,
                annualMonthlyPriceUsd: s.anualPorMes,
                createdAt: s.creada,
                updatedAt: s.actualizada,
              }
            : null,
        }
      }),
    billingEntries: crudo.cargos
      .filter((c) => hastaElFin(c.fecha))
      .map((c) => ({ projectId: c.obra, companyId: c.empresa, amountUsd: c.monto, effectiveAt: c.fecha })),
  })
}

const MESES_A_LA_VISTA = 6
const MAXIMO_POR_TIPO = 4
const DIAS_DE_BORRADOR = 3

function claveDelMes(fecha: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ARGENTINA_TIME_ZONE, year: "numeric", month: "2-digit" }).format(fecha).slice(0, 7)
}

const usd = (valor: number) => `$${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(valor)} USD`

function haceCuanto(fecha: string, ahora: number) {
  const dias = Math.max(0, Math.floor((ahora - new Date(fecha).getTime()) / 86_400_000))
  return dias === 0 ? "hoy" : dias === 1 ? "hace 1 día" : `hace ${dias} días`
}

/** Lo facturado (cargos positivos) en los últimos 6 meses, por mes. */
export function mesesFacturados(cargos: { monto: number; fecha: string }[], ahora = new Date()): ExtrasDelResumen["meses"] {
  const desde = Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - MESES_A_LA_VISTA, 1)
  const porMes = new Map<string, number>()
  for (const c of cargos) {
    const t = new Date(c.fecha)
    if (c.monto <= 0 || t.getTime() < desde || t > ahora) continue
    const clave = claveDelMes(t)
    porMes.set(clave, (porMes.get(clave) ?? 0) + c.monto)
  }
  const [anio, mes] = claveDelMes(ahora).split("-").map(Number)
  return Array.from({ length: MESES_A_LA_VISTA }, (_, i) => {
    const fecha = new Date(Date.UTC(anio, mes - 1 - (MESES_A_LA_VISTA - 1 - i), 15))
    const nombre = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", month: "short" }).format(fecha).replace(".", "")
    return { label: nombre.charAt(0).toUpperCase() + nombre.slice(1), value: porMes.get(claveDelMes(fecha)) ?? 0 }
  })
}

/** La lista de «necesita atención»: las primeras de cada tipo y cuántas hay en total. */
export function armarParaAtender(datos: ParaAtenderCrudo, ahora = Date.now()): Pick<ExtrasDelResumen, "atender" | "totalParaAtender"> {
  const conPlan = new Set(datos.conPlan)
  const buscar = (seccion: string, texto: string) => `/backoffice/${seccion}?q=${encodeURIComponent(texto)}`
  const grupos: ParaAtender[][] = [
    datos.deudoras.filas.map((o) => ({
      id: `deuda-${o.id}`,
      tipo: "deuda",
      titulo: `${o.nombre} debe ${usd(o.deuda)}`,
      detalle: [o.empresa, o.ultimoPago ? `último pago ${haceCuanto(o.ultimoPago, ahora)}` : "sin pagos"].filter(Boolean).join(" · "),
      href: buscar("clientes", o.nombre),
    })),
    datos.obras
      .filter((o) => o.estado === "active" && !conPlan.has(o.id))
      .map((o) => ({
        id: `plan-${o.id}`,
        tipo: "sin-plan",
        titulo: `${o.nombre?.trim() || "Obra sin título"} no tiene plan`,
        detalle: `Creada ${haceCuanto(o.creada, ahora)}`,
        href: buscar("proyectos", o.nombre ?? ""),
      })),
    datos.obras
      .filter((o) => o.estado === "draft" && ahora - new Date(o.creada).getTime() > DIAS_DE_BORRADOR * 86_400_000)
      .map((o) => ({
        id: `borrador-${o.id}`,
        tipo: "borrador",
        titulo: `${o.nombre?.trim() || "Obra sin título"} sigue en borrador`,
        detalle: `Creada ${haceCuanto(o.creada, ahora)}`,
        href: buscar("proyectos", o.nombre ?? ""),
      })),
    [...datos.sinConfirmar]
      .sort((a, b) => b.creado.localeCompare(a.creado))
      .map((u) => ({
        id: `usuario-${u.id}`,
        tipo: "sin-confirmar",
        titulo: `${u.email} no confirmó su cuenta`,
        detalle: `Dado de alta ${haceCuanto(u.creado, ahora)}`,
        href: buscar("usuarios", u.email),
      })),
  ]
  return {
    atender: grupos.flatMap((g) => g.slice(0, MAXIMO_POR_TIPO)),
    totalParaAtender: datos.deudoras.total + grupos.slice(1).reduce((suma, g) => suma + g.length, 0),
  }
}
