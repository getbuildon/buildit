"use client"

import {
  getProfileData,
  updateProfileData,
  type ProfileData,
  type UpdateProfileResult,
} from "@/app/project/[projectId]/perfil/actions"
import { comoResultado, conCopia } from "@/lib/api/conCopia"
import { apiDisponible, enviarALaApi, pedirALaApi } from "@/lib/api/navegador"

/**
 * Mi Perfil: con el servidor de datos (y copia en el dispositivo) o, sin él, las server
 * actions de siempre. Mismas firmas que las server actions.
 */
export async function leerPerfil(projectId?: string): Promise<ProfileData | null> {
  if (!apiDisponible()) return getProfileData(projectId)
  try {
    return await conCopia(`perfil/${projectId ?? ""}`, () =>
      pedirALaApi<ProfileData>(`/perfil${projectId ? `?obra=${encodeURIComponent(projectId)}` : ""}`),
    )
  } catch {
    return null
  }
}

export async function guardarPerfil(firstName: string, lastName: string, phone: string | null): Promise<UpdateProfileResult> {
  if (!apiDisponible()) return updateProfileData(firstName, lastName, phone)
  try {
    await enviarALaApi("/perfil", { nombre: firstName, apellido: lastName, telefono: phone })
    return { ok: true }
  } catch (error) {
    return comoResultado(error)
  }
}
