"use server"

import { getBackofficeProjects } from "@/app/backoffice/proyectos/actions"
import { requireBackofficeUser } from "@/lib/auth/backofficeAccess"
import { ARGENTINA_TIME_ZONE } from "@/lib/datetime/argentinaDateTime"
import { todasLasFilas } from "@/lib/projects/todasLasFilas"
import { createAdminClient } from "@/utils/supabase/admin"

/** Lo del Resumen que no depende del período: facturación por mes y lo que necesita atención. */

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

const MESES_A_LA_VISTA = 6
const MAXIMO_POR_TIPO = 4
const DIAS_DE_BORRADOR = 3

function claveDelMes(fecha: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ARGENTINA_TIME_ZONE, year: "numeric", month: "2-digit" }).format(fecha).slice(0, 7)
}

const usd = (valor: number) => `$${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(valor)} USD`
const hace = (fecha: string) => {
  const dias = Math.max(0, Math.floor((Date.now() - new Date(fecha).getTime()) / 86_400_000))
  return dias === 0 ? "hoy" : dias === 1 ? "hace 1 día" : `hace ${dias} días`
}

export async function getBackofficeResumenExtras(): Promise<ExtrasDelResumen> {
  await requireBackofficeUser()
  const admin = createAdminClient()

  const usuariosSinConfirmar = async () => {
    const pendientes: { id: string; email: string; creado: string }[] = []
    for (let page = 1; ; page += 1) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
      if (error) throw new Error(error.message)
      for (const u of data.users ?? []) if (!u.email_confirmed_at) pendientes.push({ id: u.id, email: u.email ?? "Sin correo", creado: u.created_at })
      if ((data.users ?? []).length < 1000) return pendientes
    }
  }

  const ahora = new Date()
  const desde = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - MESES_A_LA_VISTA, 1))
  const [deudoras, sinConfirmar, obras, suscripciones, cargos] = await Promise.all([
    getBackofficeProjects({ conDeuda: true, orden: { key: "deuda", direction: "desc" }, pageSize: MAXIMO_POR_TIPO }),
    usuariosSinConfirmar(),
    todasLasFilas<{ id: string; name: string | null; status: string; created_at: string }>(
      (d, h) => admin.from("projects").select("id, name, status, created_at").in("status", ["draft", "active"]).order("created_at", { ascending: false }).order("id").range(d, h),
      "No pudimos cargar las obras.",
    ),
    todasLasFilas<{ project_id: string }>((d, h) => admin.from("project_subscriptions").select("project_id").order("project_id").range(d, h), "No pudimos cargar las suscripciones."),
    todasLasFilas<{ amount_usd: number; effective_at: string }>(
      (d, h) =>
        admin
          .from("subscription_billing_entries")
          .select("amount_usd, effective_at")
          .gt("amount_usd", 0)
          .gte("effective_at", desde.toISOString())
          .lte("effective_at", ahora.toISOString())
          .order("id")
          .range(d, h),
      "No pudimos cargar la facturación.",
    ),
  ])

  const porMes = new Map<string, number>()
  for (const c of cargos) {
    const clave = claveDelMes(new Date(c.effective_at))
    porMes.set(clave, (porMes.get(clave) ?? 0) + Number(c.amount_usd))
  }
  const [anio, mes] = claveDelMes(ahora).split("-").map(Number)
  const meses = Array.from({ length: MESES_A_LA_VISTA }, (_, i) => {
    const fecha = new Date(Date.UTC(anio, mes - 1 - (MESES_A_LA_VISTA - 1 - i), 15))
    const nombre = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", month: "short" }).format(fecha).replace(".", "")
    return { label: nombre.charAt(0).toUpperCase() + nombre.slice(1), value: porMes.get(claveDelMes(fecha)) ?? 0 }
  })

  const conPlan = new Set(suscripciones.map((s) => s.project_id))
  const buscar = (seccion: string, texto: string) => `/backoffice/${seccion}?q=${encodeURIComponent(texto)}`
  const grupos: ParaAtender[][] = [
    deudoras.projects.map((o) => ({
      id: `deuda-${o.id}`,
      tipo: "deuda",
      titulo: `${o.name} debe ${usd(o.debtUsd)}`,
      detalle: [o.company?.name, o.lastPayment ? `último pago ${hace(o.lastPayment.at)}` : "sin pagos"].filter(Boolean).join(" · "),
      href: buscar("clientes", o.name),
    })),
    obras
      .filter((o) => o.status === "active" && !conPlan.has(o.id))
      .map((o) => ({
        id: `plan-${o.id}`,
        tipo: "sin-plan",
        titulo: `${o.name?.trim() || "Obra sin título"} no tiene plan`,
        detalle: `Creada ${hace(o.created_at)}`,
        href: buscar("proyectos", o.name ?? ""),
      })),
    obras
      .filter((o) => o.status === "draft" && Date.now() - new Date(o.created_at).getTime() > DIAS_DE_BORRADOR * 86_400_000)
      .map((o) => ({
        id: `borrador-${o.id}`,
        tipo: "borrador",
        titulo: `${o.name?.trim() || "Obra sin título"} sigue en borrador`,
        detalle: `Creada ${hace(o.created_at)}`,
        href: buscar("proyectos", o.name ?? ""),
      })),
    sinConfirmar
      .sort((a, b) => b.creado.localeCompare(a.creado))
      .map((u) => ({
        id: `usuario-${u.id}`,
        tipo: "sin-confirmar",
        titulo: `${u.email} no confirmó su cuenta`,
        detalle: `Dado de alta ${hace(u.creado)}`,
        href: buscar("usuarios", u.email),
      })),
  ]

  return {
    meses,
    atender: grupos.flatMap((g) => g.slice(0, MAXIMO_POR_TIPO)),
    totalParaAtender: deudoras.totalCount + grupos.slice(1).reduce((suma, g) => suma + g.length, 0),
  }
}
