import type { EmailOtpType } from "@supabase/supabase-js"
import { NextResponse } from "next/server"
import { resolvePendingAuthSetupPath } from "@/lib/auth/pendingAuthSetup"
import { readPublicSupabaseConfigFromEnv } from "@/lib/auth/publicSupabaseConfig"
import { createClient } from "@/utils/supabase/server"

/** Tipos de enlace por correo que se abren con clave de un solo uso (token_hash). */
const TIPOS_CON_CLAVE: EmailOtpType[] = ["invite", "signup", "magiclink", "recovery", "email_change", "email"]

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/home"
  return raw
}

export async function GET(request: Request) {
  const config = readPublicSupabaseConfigFromEnv()
  const { searchParams, origin } = new URL(request.url)

  if (!config) {
    return NextResponse.redirect(`${origin}/acceso-equipo?error=config`)
  }

  const code = searchParams.get("code")
  const tokenHash = searchParams.get("token_hash")
  const tipo = searchParams.get("type") as EmailOtpType | null
  const next = safeNextPath(searchParams.get("next"))

  // Dos formas de llegar: con código (lo que arma el navegador al registrarse) o con clave
  // de un solo uso (las invitaciones que manda el backoffice, que las crea el servidor).
  const conClave = Boolean(tokenHash && tipo && TIPOS_CON_CLAVE.includes(tipo))
  if (code || conClave) {
    const supabase = await createClient()
    const { error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: tipo! })
    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      const pendingSetupPath = resolvePendingAuthSetupPath(user?.user_metadata)
      const destination = pendingSetupPath ?? next

      const forwardedHost = request.headers.get("x-forwarded-host")
      const isLocalEnv = process.env.NODE_ENV === "development"
      if (isLocalEnv) {
        return NextResponse.redirect(`${origin}${destination}`)
      }
      if (forwardedHost) {
        return NextResponse.redirect(`https://${forwardedHost}${destination}`)
      }
      return NextResponse.redirect(`${origin}${destination}`)
    }
  }

  return NextResponse.redirect(`${origin}/acceso-equipo?error=callback`)
}
