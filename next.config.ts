import type { NextConfig } from "next"

// Vercel la define al publicar: "production" en getbuildon.com, "preview" en test.getbuildon.com.
const esProduccion = process.env.VERCEL_ENV === "production"

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      // Fuera de producción (test y local) se les pide a Google y compañía que no muestren nada en búsquedas.
      ...(esProduccion
        ? []
        : [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }]),
      {
        // El service worker no se guarda en caché: así cada versión nueva llega enseguida.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ]
  },
  // Permite que dispositivos en la red local carguen /_next/* en dev
  allowedDevOrigins: [
    "192.168.*.*",
    "10.*.*.*",
    "172.16.*.*",
    "172.17.*.*",
    "172.18.*.*",
    "172.19.*.*",
    "172.20.*.*",
    "172.21.*.*",
    "172.22.*.*",
    "172.23.*.*",
    "172.24.*.*",
    "172.25.*.*",
    "172.26.*.*",
    "172.27.*.*",
    "172.28.*.*",
    "172.29.*.*",
    "172.30.*.*",
    "172.31.*.*",
  ],
}

export default nextConfig
