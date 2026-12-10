import type { SupabaseClient } from "@supabase/supabase-js"

/**
 * Guardar sin pisarse: espejo de src/dominio/versionDeObra.ts del servidor de datos.
 * Cada guardado de Configuración o del Portal manda la versión de la que partió. Si en la base
 * ya hay otra, alguien guardó antes: no se escribe nada. Si coincide, se escribe y la versión
 * sube en uno; el paso siguiente del mismo guardado manda la nueva.
 */

export type TipoDeVersion = "config" | "portal"

const COLUMNA = { config: "config_version", portal: "portal_version" } as const

const MENSAJE: Record<TipoDeVersion, string> = {
  config:
    "Otra persona guardó cambios en la configuración mientras editabas. No se guardó nada: revisá lo último antes de guardar.",
  portal:
    "Otra persona guardó cambios en el portal mientras editabas. No se guardó nada: revisá lo último antes de publicar.",
}

/** Lo que agrega un guardado que chocó: la app lo reconoce para ofrecer ver lo último. */
export type VersionCambiada = { ok: false; error: string; versionCambiada: true }

/** null si se puede escribir; si no, el resultado para devolver tal cual. */
export async function comprobarVersion(
  supabase: SupabaseClient,
  obra: string,
  tipo: TipoDeVersion,
  esperada: number | undefined,
): Promise<VersionCambiada | null> {
  if (esperada === undefined) return null
  const { data, error } = await supabase.from("projects").select(COLUMNA[tipo]).eq("id", obra).maybeSingle()
  if (error || !data) return null
  return Number((data as Record<string, unknown>)[COLUMNA[tipo]]) === esperada
    ? null
    : { ok: false, error: MENSAJE[tipo], versionCambiada: true }
}

/** Sube la versión después de escribir. Devuelve la nueva (o undefined si no se pudo leer). */
export async function subirVersion(
  supabase: SupabaseClient,
  obra: string,
  tipo: TipoDeVersion,
  esperada: number | undefined,
): Promise<number | undefined> {
  const subir = async (valor: number | null) => {
    const { data, error } = await supabase.rpc("bump_project_version", {
      p_project_id: obra,
      p_kind: tipo,
      p_expected: valor,
    })
    return error || data === null || data === undefined ? null : Number(data)
  }
  // Si justo otro guardado se coló entre la comprobación y acá, sube igual: los demás se enteran.
  return (await subir(esperada ?? null)) ?? (await subir(null)) ?? undefined
}
