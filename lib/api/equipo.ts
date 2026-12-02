"use client"

import {
  addTeamMember,
  copyTeamInvitationLink,
  getProjectTeamData,
  getProjectTeamSeatSummary,
  removeTeamMember,
  resendTeamInvitation,
  revokeTeamInvitation,
  submitPlanUpgradeRequest,
  updateTeamMember,
  type ProjectTeamData,
} from "@/app/project/[projectId]/equipo/actions"
import { comoResultado } from "@/lib/api/conCopia"
import { apiDisponible, ErrorDeApi, enviarALaApi, pedirALaApi } from "@/lib/api/navegador"
import type { TeamSeatSummary } from "@/lib/company/subscriptionTypes"

/**
 * Equipo de la obra: con el servidor de datos o, sin él, las server actions de siempre.
 * Mismas firmas y mismas respuestas que las server actions (app/project/[projectId]/equipo/actions.ts).
 * Los cambios necesitan señal: no van a la cola de cambios sin conexión.
 */

type Resultado<T> = Promise<T | { ok: false; error: string }>

const obra = (projectId: string) => `/obras/${encodeURIComponent(projectId)}`
const invitacion = (projectId: string, invitationId: string, accion: string) =>
  `${obra(projectId)}/equipo/invitaciones/${encodeURIComponent(invitationId)}/${accion}`

/** Las lecturas del servidor traen su versión: se saca para devolver lo mismo que la server action. */
function sinVersion<T extends object>(respuesta: T & { version?: string }): T {
  const copia = { ...respuesta }
  delete copia.version
  return copia
}

/** Para las escrituras: lo que contesta el servidor o el error como { ok: false, error }. */
async function escribir<T>(ruta: string, cuerpo: unknown): Resultado<T> {
  try {
    return await enviarALaApi<T>(ruta, cuerpo)
  } catch (error) {
    return comoResultado(error)
  }
}

export async function leerEquipo(projectId: string): Promise<ProjectTeamData> {
  if (!apiDisponible()) return getProjectTeamData(projectId)
  return sinVersion(await pedirALaApi<ProjectTeamData & { version?: string }>(`${obra(projectId)}/equipo`))
}

export async function cuposDelEquipo(projectId: string): Promise<TeamSeatSummary | null> {
  if (!apiDisponible()) return getProjectTeamSeatSummary(projectId)
  try {
    return (await pedirALaApi<{ seatSummary: TeamSeatSummary | null }>(`${obra(projectId)}/equipo/cupos`)).seatSummary
  } catch (error) {
    // Sin acceso a la sección, como la server action: null.
    if (error instanceof ErrorDeApi && error.status === 404) return null
    throw error
  }
}

export async function sumarAlEquipo(...args: Parameters<typeof addTeamMember>): ReturnType<typeof addTeamMember> {
  if (!apiDisponible()) return addTeamMember(...args)
  const [projectId, datos] = args
  return escribir(`${obra(projectId)}/equipo`, datos)
}

export async function enlaceDeInvitacionDelEquipo(
  ...args: Parameters<typeof copyTeamInvitationLink>
): ReturnType<typeof copyTeamInvitationLink> {
  if (!apiDisponible()) return copyTeamInvitationLink(...args)
  const [invitationId, projectId] = args
  return escribir(invitacion(projectId, invitationId, "enlace"), {})
}

export async function reenviarInvitacionDelEquipo(
  ...args: Parameters<typeof resendTeamInvitation>
): ReturnType<typeof resendTeamInvitation> {
  if (!apiDisponible()) return resendTeamInvitation(...args)
  const [invitationId, projectId] = args
  return escribir(invitacion(projectId, invitationId, "reenviar"), {})
}

export async function revocarInvitacionDelEquipo(
  ...args: Parameters<typeof revokeTeamInvitation>
): ReturnType<typeof revokeTeamInvitation> {
  if (!apiDisponible()) return revokeTeamInvitation(...args)
  const [invitationId, projectId] = args
  return escribir(invitacion(projectId, invitationId, "revocar"), {})
}

export async function quitarDelEquipo(...args: Parameters<typeof removeTeamMember>): ReturnType<typeof removeTeamMember> {
  if (!apiDisponible()) return removeTeamMember(...args)
  const [memberId, projectId] = args
  return escribir(`${obra(projectId)}/equipo/${encodeURIComponent(memberId)}/quitar`, {})
}

export async function editarMiembroDelEquipo(
  ...args: Parameters<typeof updateTeamMember>
): ReturnType<typeof updateTeamMember> {
  if (!apiDisponible()) return updateTeamMember(...args)
  const [memberId, projectId, datos] = args
  return escribir(`${obra(projectId)}/equipo/${encodeURIComponent(memberId)}`, datos)
}

export async function pedirMejoraDePlan(
  ...args: Parameters<typeof submitPlanUpgradeRequest>
): ReturnType<typeof submitPlanUpgradeRequest> {
  if (!apiDisponible()) return submitPlanUpgradeRequest(...args)
  const [projectId, datos] = args
  return escribir(`${obra(projectId)}/mejora-de-plan`, datos)
}
