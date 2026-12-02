"use client"

import type { CreateCompanyInput, CreateCompanyResult } from "@/app/company/new/actions"
import { createCompany } from "@/app/company/new/actions"
import { getCompanyMembers, type CompanyMember, type MembersResult } from "@/app/company/[companyId]/members/actions"
import {
  getCompanyInfo,
  updateCompanyInfo,
  type CompanyInfo,
  type UpdateCompanyInfoInput,
  type UpdateResult,
} from "@/app/company/[companyId]/settings/actions"
import { comoResultado, conCopia } from "@/lib/api/conCopia"
import { apiDisponible, ErrorDeApi, enviarALaApi, pedirALaApi } from "@/lib/api/navegador"
import type { ProjectSubscriptionSummary } from "@/lib/company/subscriptionTypes"

/**
 * Empresa: con el servidor de datos (una sola lectura para toda el área, con copia en el
 * dispositivo) o, sin él, las server actions de siempre. Mismas firmas que las server actions.
 */

export type EmpresaApi = {
  empresa: CompanyInfo
  rol: string
  suscripciones: ProjectSubscriptionSummary[]
  miembros: CompanyMember[]
}

/** Lo que pide cada pantalla del área, juntas: si se piden a la vez, viaja un solo pedido. */
const enCurso = new Map<string, Promise<EmpresaApi>>()
export function leerEmpresa(companyId: string): Promise<EmpresaApi> {
  const previa = enCurso.get(companyId)
  if (previa) return previa
  const pedido = conCopia(`empresa/${companyId}`, () => pedirALaApi<EmpresaApi>(`/empresas/${encodeURIComponent(companyId)}`)).finally(() =>
    setTimeout(() => enCurso.delete(companyId), 2_000),
  )
  enCurso.set(companyId, pedido)
  return pedido
}

export async function miembrosDeLaEmpresa(companyId: string): Promise<MembersResult> {
  if (!apiDisponible()) return getCompanyMembers(companyId)
  try {
    return { ok: true, members: (await leerEmpresa(companyId)).miembros }
  } catch (error) {
    return error instanceof ErrorDeApi && error.status === 404 ? { ok: false, error: "No tenés acceso a esta empresa." } : comoResultado(error)
  }
}

export async function informacionDeLaEmpresa(companyId: string): Promise<CompanyInfo | null> {
  if (!apiDisponible()) return getCompanyInfo(companyId)
  try {
    return (await leerEmpresa(companyId)).empresa
  } catch {
    return null
  }
}

export async function guardarInformacionDeLaEmpresa(input: UpdateCompanyInfoInput): Promise<UpdateResult> {
  if (!apiDisponible()) return updateCompanyInfo(input)
  try {
    const { companyId, ...datos } = input
    await enviarALaApi(`/empresas/${encodeURIComponent(companyId)}/informacion`, datos)
    enCurso.delete(companyId)
    return { ok: true }
  } catch (error) {
    return comoResultado(error)
  }
}

export async function crearEmpresa(input: CreateCompanyInput): Promise<CreateCompanyResult> {
  if (!apiDisponible()) return createCompany(input)
  try {
    const { companyId } = await enviarALaApi<{ companyId: string }>("/empresas", input)
    return { ok: true, companyId }
  } catch (error) {
    if (error instanceof ErrorDeApi && error.code === "nombre_repetido") return { ok: false, repetida: true, error: error.message }
    return comoResultado(error)
  }
}
