"use client"

import {
  addProjectClientInvitation,
  copyClientInvitationLink,
  getProjectClientSeatSummary,
  getProjectClientsData,
  removeProjectClient,
  resendClientInvitation,
  revokeClientInvitation,
  updateProjectClient,
  updateProjectClientInvitation,
  type ProjectClientsData,
} from "@/app/project/[projectId]/clientes/actions"
import { comoResultado } from "@/lib/api/conCopia"
import { apiDisponible, ErrorDeApi, enviarALaApi, pedirALaApi } from "@/lib/api/navegador"
import type { ClientSeatSummary } from "@/lib/company/subscriptionTypes"

/**
 * Clientes de la obra: con el servidor de datos o, sin él, las server actions de siempre.
 * Mismas firmas y mismas respuestas que las server actions (app/project/[projectId]/clientes/actions.ts).
 * Los cambios necesitan señal: no van a la cola de cambios sin conexión.
 */

type Resultado<T> = Promise<T | { ok: false; error: string }>

const clientes = (projectId: string) => `/obras/${encodeURIComponent(projectId)}/clientes`
const invitacion = (projectId: string, invitationId: string, accion?: string) =>
  `${clientes(projectId)}/invitaciones/${encodeURIComponent(invitationId)}${accion ? `/${accion}` : ""}`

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

export async function leerClientes(projectId: string): Promise<ProjectClientsData> {
  if (!apiDisponible()) return getProjectClientsData(projectId)
  return sinVersion(await pedirALaApi<ProjectClientsData & { version?: string }>(clientes(projectId)))
}

export async function cuposDeClientes(projectId: string): Promise<ClientSeatSummary | null> {
  if (!apiDisponible()) return getProjectClientSeatSummary(projectId)
  try {
    return (await pedirALaApi<{ seatSummary: ClientSeatSummary | null }>(`${clientes(projectId)}/cupos`)).seatSummary
  } catch (error) {
    // Sin acceso a la sección, como la server action: null.
    if (error instanceof ErrorDeApi && error.status === 404) return null
    throw error
  }
}

export async function invitarCliente(
  ...args: Parameters<typeof addProjectClientInvitation>
): ReturnType<typeof addProjectClientInvitation> {
  if (!apiDisponible()) return addProjectClientInvitation(...args)
  const [projectId, datos] = args
  return escribir(clientes(projectId), datos)
}

export async function editarInvitacionDeCliente(
  ...args: Parameters<typeof updateProjectClientInvitation>
): ReturnType<typeof updateProjectClientInvitation> {
  if (!apiDisponible()) return updateProjectClientInvitation(...args)
  const [projectId, invitationId, datos] = args
  return escribir(invitacion(projectId, invitationId), datos)
}

export async function editarCliente(...args: Parameters<typeof updateProjectClient>): ReturnType<typeof updateProjectClient> {
  if (!apiDisponible()) return updateProjectClient(...args)
  const [projectId, userId, datos] = args
  return escribir(`${clientes(projectId)}/${encodeURIComponent(userId)}`, datos)
}

export async function enlaceDeInvitacionDeCliente(
  ...args: Parameters<typeof copyClientInvitationLink>
): ReturnType<typeof copyClientInvitationLink> {
  if (!apiDisponible()) return copyClientInvitationLink(...args)
  const [invitationId, projectId] = args
  return escribir(invitacion(projectId, invitationId, "enlace"), {})
}

export async function reenviarInvitacionDeCliente(
  ...args: Parameters<typeof resendClientInvitation>
): ReturnType<typeof resendClientInvitation> {
  if (!apiDisponible()) return resendClientInvitation(...args)
  const [invitationId, projectId] = args
  return escribir(invitacion(projectId, invitationId, "reenviar"), {})
}

export async function revocarInvitacionDeCliente(
  ...args: Parameters<typeof revokeClientInvitation>
): ReturnType<typeof revokeClientInvitation> {
  if (!apiDisponible()) return revokeClientInvitation(...args)
  const [invitationId, projectId] = args
  return escribir(invitacion(projectId, invitationId, "revocar"), {})
}

export async function quitarCliente(...args: Parameters<typeof removeProjectClient>): ReturnType<typeof removeProjectClient> {
  if (!apiDisponible()) return removeProjectClient(...args)
  const [projectId, userId] = args
  return escribir(`${clientes(projectId)}/${encodeURIComponent(userId)}/quitar`, {})
}
