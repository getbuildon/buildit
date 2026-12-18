"use client"

import { useMemo } from "react"

import { useAuth } from "@/context/AuthContextSupabase"
import { leerCentroDeAyuda } from "@/lib/api/ayuda"
import { claves, FRESCO_MS } from "@/lib/api/claves"
import { useLecturaConCopia } from "@/lib/api/useLecturaConCopia"
import { esParaLaAudiencia, type CentroDeAyuda } from "@/lib/ayuda/tipos"
import { getLoginAudienceFromDocument } from "@/lib/auth/loginAudience"

/**
 * Las guías para la persona: solo las de su audiencia (equipo o cliente, según cómo entró) y los
 * temas que tienen alguna. Con copia en el dispositivo: se leen sin señal.
 */
export function useCentroDeAyuda(habilitada = true) {
  const { user } = useAuth()
  const audiencia = getLoginAudienceFromDocument() === "cliente" ? "cliente" : "equipo"
  const query = useLecturaConCopia<CentroDeAyuda>({
    clave: claves.ayuda(user?.id ?? ""),
    leer: leerCentroDeAyuda,
    userId: user?.id ?? "",
    frescoMs: FRESCO_MS.ayuda,
    habilitada,
  })
  const datos = useMemo(() => {
    if (!query.data) return null
    const guias = query.data.guias.filter((g) => esParaLaAudiencia(g.audiencia, audiencia))
    const conGuias = new Set(guias.map((g) => g.temaId))
    const temas = query.data.temas.filter((t) => conGuias.has(t.id))
    return { ...query.data, guias, temas }
  }, [query.data, audiencia])
  return { ...query, datos, audiencia } as const
}
