"use client"

import { frescuraCon } from "@/lib/api/canal"
import { useQuery, useQueryClient, type QueryClient, type UseQueryResult } from "@tanstack/react-query"

import { guardarCopia, leerCopia } from "@/lib/api/disco"
import { ErrorDeApi, pedirALaApi, reintentarLectura } from "@/lib/api/navegador"

type ConVersion<T> = ({ sinCambios: true } | ({ sinCambios?: undefined } & T)) & { version: string }

type OpcionesDeLectura = {
  /** Clave de TanStack (lib/api/claves.ts). Un hecho, una clave. */
  clave: readonly unknown[]
  /** Ruta del servidor de datos, sin parámetros (`/arranque`). */
  ruta: string
  userId: string
  /** Cuánto vale lo leído antes de volver a preguntar. */
  frescoMs: number
  habilitada?: boolean
}

/** Lee del servidor de datos con la copia del dispositivo. Lo comparten useLectura y la precarga. */
async function leerConCopia<T extends object>(
  queryClient: QueryClient,
  { clave, ruta, userId, frescoMs }: Pick<OpcionesDeLectura, "clave" | "ruta" | "userId" | "frescoMs">,
): Promise<T> {
  const claveDeDisco = clave.join("/")
  const copia = await leerCopia<T>(userId, claveDeDisco)
  const primeraVez = queryClient.getQueryData(clave) === undefined
  // Recién abierta la página (nada en memoria) con una copia de menos de `frescoMs`: vale tal
  // cual, sin preguntar (por ejemplo, al volver del backoffice). Si ya había algo en memoria,
  // es que se pidió de nuevo a propósito (venció, o el canal avisó un cambio): se pregunta.
  if (copia && primeraVez && Date.now() - copia.guardado < frescoMs) return copia.datos
  if (copia && primeraVez) queryClient.setQueryData(clave, copia.datos)
  const respuesta = await pedirALaApi<ConVersion<T>>(ruta, { desde: copia?.version })
  if (respuesta.sinCambios) {
    // Se confirmó que sigue vigente: se renueva la hora de la copia (la próxima carga de la
    // página la usa sin preguntar si es de hace menos de `frescoMs`).
    if (copia) {
      void guardarCopia(userId, claveDeDisco, copia.version, copia.datos)
      return copia.datos
    }
    // El servidor dijo "sin cambios" pero la copia ya no está: se pide entero.
    const entera = await pedirALaApi<ConVersion<T>>(ruta)
    if (entera.sinCambios) throw new ErrorDeApi(502, "respuesta", "Algo salió mal. Probá de nuevo.")
    return guardar(entera)
  }
  return guardar(respuesta)

  function guardar(nueva: T & { version: string }): T {
    const { version, ...datos } = nueva
    void guardarCopia(userId, claveDeDisco, version, datos)
    return datos as unknown as T
  }
}

/** Deja una lectura lista (en memoria y en el dispositivo) sin mostrarla. */
export function precargarLectura<T extends object>(queryClient: QueryClient, opciones: OpcionesDeLectura): Promise<void> {
  return queryClient.prefetchQuery({
    queryKey: opciones.clave,
    staleTime: opciones.frescoMs,
    gcTime: 30 * 60_000,
    retry: false,
    networkMode: "always",
    queryFn: () => leerConCopia<T>(queryClient, opciones),
  })
}

/**
 * Lectura con copia en el dispositivo:
 *  1. pinta al instante lo que quedó guardado (si hay);
 *  2. le pregunta al servidor mandando la versión guardada: si no cambió, el servidor
 *     contesta "sin cambios" y no manda nada;
 *  3. si cambió, actualiza la pantalla y la copia;
 *  4. sin señal, queda lo guardado y la consulta marca error para que la pantalla avise.
 *
 * `data` puede venir de la copia aunque `isError` sea true: la pantalla se dibuja con
 * `data` y usa `isError` solo para avisar o para ofrecer Reintentar cuando no hay nada.
 */
export function useLectura<T extends object>(opciones: OpcionesDeLectura): UseQueryResult<T, ErrorDeApi> {
  const { clave, ruta, userId, frescoMs, habilitada = true } = opciones
  const queryClient = useQueryClient()

  return useQuery<T, ErrorDeApi>({
    queryKey: clave,
    enabled: habilitada && Boolean(userId),
    // Con el canal en vivo conectado, lo de la obra no se vuelve a pedir al navegar.
    staleTime: frescuraCon(clave, frescoMs),
    // En memoria media hora después de salir de la pantalla: volver muestra el contenido al
    // instante, sin el esqueleto de leer la copia del disco.
    gcTime: 30 * 60_000,
    // Corre aunque el navegador diga "sin conexión": hay que llegar a leer la copia.
    networkMode: "always",
    // Reintenta solo lo de red (también sin respuesta), con espera creciente: lib/api/navegador.ts.
    retry: (intentos, error) => reintentarLectura(intentos, error),
    retryDelay: (intento) => Math.min(1_000 * 2 ** intento, 8_000),
    refetchOnReconnect: "always",
    // Sin cancelar al desarmar la pantalla: si se vuelve a armar (navegar rápido, o React en
    // desarrollo, que arma dos veces), reusa el pedido que ya está en camino en vez de mandar
    // otro. La respuesta queda guardada igual. (Pasar `signal` hacía que cada desarme cancelara
    // y repitiera: el servidor atendía los dos.)
    queryFn: () => leerConCopia<T>(queryClient, { clave, ruta, userId, frescoMs }),
  })
}
