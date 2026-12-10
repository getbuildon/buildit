"use server"

import { getBackofficeProjects } from "@/app/backoffice/proyectos/actions"
import { requireBackofficeUser } from "@/lib/auth/backofficeAccess"
import { armarParaAtender, mesesFacturados, type ExtrasDelResumen } from "@/lib/backoffice/resumenCrudo"
import { todasLasFilas } from "@/lib/projects/todasLasFilas"
import { createAdminClient } from "@/utils/supabase/admin"

/**
 * Lo del Resumen que no depende del período: facturación por mes y lo que necesita atención.
 * Camino por el servidor de la app (donde no hay servidor de datos); las cuentas son las mismas
 * (lib/backoffice/resumenCrudo.ts).
 */

export type { ExtrasDelResumen, ParaAtender } from "@/lib/backoffice/resumenCrudo"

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
  const desde = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - 6, 1))
  const [deudoras, sinConfirmar, obras, suscripciones, cargos] = await Promise.all([
    getBackofficeProjects({ conDeuda: true, orden: { key: "deuda", direction: "desc" }, pageSize: 4 }),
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

  return {
    meses: mesesFacturados(cargos.map((c) => ({ monto: Number(c.amount_usd), fecha: c.effective_at })), ahora),
    ...armarParaAtender(
      {
        deudoras: {
          total: deudoras.totalCount,
          filas: deudoras.projects.map((o) => ({ id: o.id, nombre: o.name, deuda: o.debtUsd, empresa: o.company?.name ?? null, ultimoPago: o.lastPayment?.at ?? null })),
        },
        obras: obras.map((o) => ({ id: o.id, nombre: o.name, estado: o.status, creada: o.created_at })),
        conPlan: suscripciones.map((s) => s.project_id),
        sinConfirmar,
      },
      ahora.getTime(),
    ),
  }
}
