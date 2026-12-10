/**
 * `npm run dev`: levanta la app y, si hace falta, el servidor de datos local
 * (repo getbuildon/buildon-api, `npm run dev` en el puerto 8790) en la misma terminal.
 *
 * - El servidor de datos se busca al lado de este repo (../buildon-api) o donde diga
 *   BUILDON_API_DIR. Si no está, se avisa y arranca solo la app.
 * - Si el puerto 8790 ya está ocupado (lo levantaste aparte), no se levanta otro.
 * - Si la app no apunta a un servidor local (NEXT_PUBLIC_API_URL en .env.local), no hace falta.
 * - Ctrl+C cierra los dos.
 *
 * Solo la app: `npm run dev:app`.
 */
import { spawn } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import net from "node:net"
import path from "node:path"
import { fileURLToPath } from "node:url"

const raiz = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const dirApi = path.resolve(process.env.BUILDON_API_DIR ?? path.join(raiz, "..", "buildon-api"))
const PUERTO_API = 8790

/** La dirección del servidor de datos que usa la app (la del entorno gana a la de .env.local). */
function urlDeLaApi() {
  if (process.env.NEXT_PUBLIC_API_URL !== undefined) return process.env.NEXT_PUBLIC_API_URL.trim()
  try {
    const linea = readFileSync(path.join(raiz, ".env.local"), "utf8")
      .split("\n")
      .find((l) => l.startsWith("NEXT_PUBLIC_API_URL="))
    return (linea?.slice("NEXT_PUBLIC_API_URL=".length) ?? "").trim().replace(/^["']|["']$/g, "")
  } catch {
    return ""
  }
}

function puertoOcupado(puerto) {
  return new Promise((resolve) => {
    const socket = net.connect({ port: puerto, host: "127.0.0.1" })
    socket.once("connect", () => {
      socket.destroy()
      resolve(true)
    })
    socket.once("error", () => resolve(false))
  })
}

/** Cada línea con su etiqueta, para saber de quién es. */
function conEtiqueta(etiqueta, flujo, destino) {
  let resto = ""
  flujo.on("data", (trozo) => {
    const lineas = (resto + trozo.toString()).split("\n")
    resto = lineas.pop() ?? ""
    for (const linea of lineas) destino.write(`${etiqueta} ${linea}\n`)
  })
  flujo.on("end", () => resto && destino.write(`${etiqueta} ${resto}\n`))
}

const procesos = []
function lanzar(etiqueta, comando, args, opciones) {
  const hijo = spawn(comando, args, { ...opciones, stdio: ["inherit", "pipe", "pipe"], env: { ...process.env, FORCE_COLOR: "1" } })
  conEtiqueta(etiqueta, hijo.stdout, process.stdout)
  conEtiqueta(etiqueta, hijo.stderr, process.stderr)
  procesos.push(hijo)
  hijo.on("exit", (codigo) => {
    // Si se cae uno, se cierra todo: mejor que una app andando contra un servidor apagado.
    if (!cerrando) {
      console.log(`${etiqueta} terminó (código ${codigo ?? "?"}). Cierro todo.`)
      cerrar(codigo ?? 1)
    }
  })
  return hijo
}

let cerrando = false
function cerrar(codigo = 0) {
  if (cerrando) return
  cerrando = true
  for (const p of procesos) if (p.exitCode === null) p.kill("SIGTERM")
  setTimeout(() => process.exit(codigo), 500)
}
process.on("SIGINT", () => cerrar(0))
process.on("SIGTERM", () => cerrar(0))

const api = urlDeLaApi()
const usaApiLocal = /^https?:\/\/(localhost|127\.0\.0\.1):8790\b/.test(api)

if (!usaApiLocal) {
  console.log("[dev] La app no usa el servidor de datos local: arranca solo la app.")
} else if (await puertoOcupado(PUERTO_API)) {
  console.log(`[dev] El servidor de datos ya está andando en el puerto ${PUERTO_API}: no levanto otro.`)
} else if (!existsSync(path.join(dirApi, "package.json"))) {
  console.log(`[dev] No encontré el servidor de datos en ${dirApi} (podés indicarlo con BUILDON_API_DIR). Arranca solo la app.`)
} else {
  lanzar("[api]", "npm", ["run", "dev"], { cwd: dirApi })
}

lanzar("[app]", "npm", ["run", "dev:app", "--", ...process.argv.slice(2)], { cwd: raiz })
