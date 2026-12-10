"use client"

import { borrarColaDe } from "@/lib/api/cola"
import { borrarCopias } from "@/lib/api/disco"
import { signOutClient } from "@/lib/auth/clientAuth"
import { clearLoginAudience } from "@/lib/auth/loginAudienceActions"
import { createClient } from "@/utils/supabase/client"

/** Código con el que el servidor de datos y las acciones avisan que la cuenta ya no existe. */
export const CUENTA_ELIMINADA = "cuenta_eliminada"

let saliendo = false

/**
 * La cuenta fue eliminada (por ejemplo, desde el backoffice) pero el dispositivo todavía tiene
 * un pase vigente: se cierra la sesión, se borra lo guardado de esa persona y se va al ingreso
 * con el aviso. Una sola vez aunque lo pidan varios pedidos a la vez.
 */
export async function salirPorCuentaEliminada(): Promise<void> {
  if (saliendo || typeof window === "undefined") return
  saliendo = true
  const { data } = await createClient().auth.getSession().catch(() => ({ data: { session: null } }))
  const userId = data.session?.user.id
  await Promise.allSettled([
    userId ? borrarColaDe(userId) : Promise.resolve(),
    borrarCopias(),
    clearLoginAudience(),
  ])
  // Supabase ya no tiene la sesión: el cierre solo limpia el dispositivo, sin esperar al servidor.
  await signOutClient().catch(() => undefined)
  window.location.replace("/acceso-equipo?error=cuenta-eliminada")
}

/**
 * Pregunta una vez, al abrir la app, si la cuenta sigue existiendo (las páginas solo revisan la
 * firma del pase, sin viajar). Sin señal o con cualquier otra respuesta, no hace nada.
 */
export async function revisarQueLaCuentaExista(): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return
  const { data: sesion } = await createClient().auth.getSession()
  if (!sesion.session) return
  const { error } = await createClient().auth.getUser()
  if (error && (error.code === "user_not_found" || /does not exist/i.test(error.message))) {
    await salirPorCuentaEliminada()
  }
}
