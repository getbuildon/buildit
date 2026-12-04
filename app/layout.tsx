import type { Metadata } from "next"
import localFont from "next/font/local"
import { Google_Sans_Flex } from "next/font/google"
import { AuthHashCallbackHandler } from "@/components/auth/AuthHashCallbackHandler"
import { PendingAuthSetupGuard } from "@/components/auth/PendingAuthSetupGuard"
import { SupabaseConfigMissing } from "@/components/auth/SupabaseConfigMissing"
import { AppProviders } from "@/components/providers/AppProviders"
import { AuthProvider } from "@/context/AuthContextSupabase"
import { BRAND_NAME } from "@/lib/brand"
import { SCRIPT_DEL_TEMA } from "@/lib/tema"
import { readPublicSupabaseConfigFromEnv } from "@/lib/auth/publicSupabaseConfig"
import "./globals.css"

const googleSansFlex = Google_Sans_Flex({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-google-sans",
  display: "swap",
})

const recoleta = localFont({
  src: [
    {
      path: "../public/fonts/Recoleta-Thin.ttf",
      weight: "100",
      style: "normal",
    },
    {
      path: "../public/fonts/Recoleta-Light.ttf",
      weight: "300",
      style: "normal",
    },
    {
      path: "../public/fonts/Recoleta-Regular.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../public/fonts/Recoleta-Medium.ttf",
      weight: "500",
      style: "normal",
    },
    {
      path: "../public/fonts/Recoleta-SemiBold.ttf",
      weight: "600",
      style: "normal",
    },
    {
      path: "../public/fonts/Recoleta-Bold.ttf",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-recoleta",
})

export const metadata: Metadata = {
  title: `${BRAND_NAME} — Seguimiento de obra`,
  description:
    "Plataforma multitenant de seguimiento de obra para desarrolladoras inmobiliarias.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const supabasePublicConfig = readPublicSupabaseConfigFromEnv()

  return (
    // data-theme lo pone el script del tema según lo elegido en el dispositivo (por eso
    // suppressHydrationWarning). Va como <script> común en <head>: corre antes de pintar.
    // (Con next/script «beforeInteractive» esperaba a que cargara el JavaScript de la app y
    // se veía primero en claro.)
    <html lang="es" suppressHydrationWarning>
      <head>
        <script id="tema" dangerouslySetInnerHTML={{ __html: SCRIPT_DEL_TEMA }} />
      </head>
      <body
        className={`${recoleta.variable} ${googleSansFlex.variable} font-sans antialiased`}
      >
        {supabasePublicConfig ? (
          <AuthProvider supabasePublicConfig={supabasePublicConfig}>
            <AuthHashCallbackHandler />
            <PendingAuthSetupGuard />
            <AppProviders>{children}</AppProviders>
          </AuthProvider>
        ) : (
          <SupabaseConfigMissing />
        )}
      </body>
    </html>
  )
}
