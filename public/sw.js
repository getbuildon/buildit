/*
 * Service worker de BuildOn: hace que la app abra sin internet.
 * Guarda SOLO la app (el HTML de las pantallas con sesión y sus archivos fijos),
 * nunca datos: los datos viven en IndexedDB (lib/api/disco.ts) y los maneja la app.
 *
 * Subir VERSION cuando cambie este archivo: al activarse borra las copias viejas.
 */
const VERSION = "7";
const CACHE_APP = `buildon-app-v${VERSION}`;
const CACHE_ARCHIVOS = `buildon-archivos-v${VERSION}`;

/** Pantallas que se pueden abrir sin señal. Su HTML es igual para todos (los datos llegan después). */
const PANTALLAS_SIN_SENAL = ["/home"];

/**
 * Las obras: /project/{id} y sus secciones. Su HTML tampoco trae datos (el marco y las
 * pantallas se arman en el navegador con la copia del dispositivo), así que se guarda la
 * página de cada obra abierta y abre sin señal desde cero.
 */
const OBRA = /^\/project\/([^/]+)(?:\/.*)?$/;
const raizDeLaObra = (ruta) => {
  const m = OBRA.exec(ruta);
  return m ? `/project/${m[1]}` : null;
};

/**
 * Quien entró por el acceso de clientes usa el portal, que necesita conexión: no se le guarda
 * nada. Se sabe por la cookie; donde el navegador no la deja leer desde acá, por lo último que
 * avisó la página (guardado aparte, porque el service worker se apaga y se prende).
 */
const CACHE_ESTADO = "buildon-estado";
async function esCliente() {
  try {
    if (self.cookieStore) return (await self.cookieStore.get("buildon_login_audience"))?.value === "cliente";
    return Boolean(await (await caches.open(CACHE_ESTADO)).match("/cliente"));
  } catch {
    return false;
  }
}

async function anotarPublico(cliente) {
  const cache = await caches.open(CACHE_ESTADO);
  if (cliente) await cache.put("/cliente", new Response("1"));
  else await cache.delete("/cliente");
}

/** Cuánto se espera a la red antes de abrir con lo guardado. */
const ESPERA_MS = 4000;

/**
 * Guarda el HTML de una pantalla y los archivos fijos que ese HTML nombra, para que
 * abra sin señal aunque la persona nunca la haya cargado directamente (por ejemplo,
 * si llegó desde el login sin recargar).
 */
async function guardarPantalla(ruta, respuestaYaLeida) {
  try {
    const respuesta = respuestaYaLeida ?? (await fetch(ruta, { credentials: "same-origin" }));
    const esHtml = (respuesta.headers.get("content-type") ?? "").includes("text/html");
    if (!respuesta.ok || respuesta.redirected || !esHtml) return;
    const html = await respuesta.clone().text();
    await (await caches.open(CACHE_APP)).put(ruta, respuesta);
    const archivos = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)<>]+/g) ?? [])];
    const cache = await caches.open(CACHE_ARCHIVOS);
    await Promise.all(
      archivos.map(async (archivo) => {
        if (await cache.match(archivo)) return;
        try {
          const r = await fetch(archivo);
          if (r.ok) await cache.put(archivo, r);
        } catch {
          /* se guardará la próxima vez */
        }
      }),
    );
  } catch {
    /* sin red ahora: se guardará la próxima vez */
  }
}

async function guardarPantallas() {
  if (await esCliente()) return;
  return Promise.all(PANTALLAS_SIN_SENAL.map((ruta) => guardarPantalla(ruta)));
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(guardarPantallas());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const nombres = await caches.keys();
      await Promise.all(
        nombres
          .filter((n) => n.startsWith("buildon-") && n !== CACHE_APP && n !== CACHE_ARCHIVOS && n !== CACHE_ESTADO)
          .map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});

function esArchivoFijo(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/fonts/") ||
    /\.(?:png|svg|ico|webp|jpg|jpeg|woff2?|ttf)$/.test(url.pathname)
  );
}

const esDelBackoffice = (ruta) => ruta === "/backoffice" || ruta.startsWith("/backoffice/");

/** Desde qué pantalla se pide un archivo. */
function rutaDelOrigen(request) {
  try {
    return new URL(request.referrer).pathname;
  } catch {
    return "";
  }
}

/** Archivos con nombre único por versión: si está guardado, no cambió. */
async function archivoFijo(request) {
  if (await esCliente()) return fetch(request);
  const cache = await caches.open(CACHE_ARCHIVOS);
  const guardado = await cache.match(request);
  if (guardado) return guardado;
  const respuesta = await fetch(request);
  if (respuesta.ok) cache.put(request, respuesta.clone());
  return respuesta;
}

/**
 * Pantalla: primero la red (para tener la última versión); sin red o si tarda, la guardada.
 * En una sección de obra que nunca se abrió sin señal, sirve la página de la obra (abre en
 * el resumen, que tiene todo lo guardado).
 */
async function pantalla(request) {
  if (await esCliente()) return otraDireccion(request, new URL(request.url));
  const cache = await caches.open(CACHE_APP);
  const clave = new URL(request.url).pathname;
  const deLaRed = fetch(request).then((respuesta) => {
    void guardarPantalla(clave, respuesta.clone());
    return respuesta;
  });
  const raiz = raizDeLaObra(clave);
  const guardada = (await cache.match(clave)) ?? (raiz ? await cache.match(raiz) : undefined);
  // Nunca se guardó: sin red, el aviso propio en lugar del error del navegador.
  if (!guardada) return deLaRed.catch(() => otraDireccion(request, new URL(request.url)));
  // Evita un rechazo sin manejar si la red falla después de haber respondido con la copia.
  deLaRed.catch(() => {});
  const tarde = new Promise((resolve) => setTimeout(() => resolve(null), ESPERA_MS));
  const respuesta = await Promise.race([deLaRed.catch(() => null), tarde]);
  return respuesta ?? guardada;
}

const PAGINA_SIN_SENAL = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sin conexión — BuildOn</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
    font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#f6f6f4;color:#1c1c1a;padding:24px}
  main{max-width:360px;text-align:center}
  h1{font-size:20px;margin:0 0 8px}
  p{font-size:15px;line-height:1.5;margin:0 0 20px;color:#55554f}
  a,button{display:inline-block;border:0;border-radius:999px;padding:10px 20px;font-size:15px;
    font-weight:600;cursor:pointer;text-decoration:none;margin:4px}
  a{background:#1c1c1a;color:#fff}
  button{background:#e4e4df;color:#1c1c1a}
</style>
</head>
<body>
<main>
  <h1>Estás sin conexión</h1>
  <p id="texto">Esta pantalla todavía no se puede abrir sin internet. Desde el inicio podés ver lo último que se guardó en este dispositivo.</p>
  <a id="inicio" href="/home">Ir al inicio</a>
  <button onclick="location.reload()">Reintentar</button>
</main>
<script>
  // El portal de clientes necesita conexión: no se ofrece el inicio del equipo.
  if (/(?:^|;\\s*)buildon_login_audience=cliente(?:;|$)/.test(document.cookie)) {
    document.getElementById("texto").textContent =
      "Para ver el avance de tu unidad necesitás conexión a internet. Volvé a intentar cuando tengas señal.";
    document.getElementById("inicio").remove();
  }
</script>
</body>
</html>`;

/**
 * Cualquier otra dirección: va a la red como siempre. Si no hay señal:
 *  - la dirección principal lleva al inicio de la app (como hacen las apps instaladas);
 *  - el resto muestra un aviso propio en lugar del error del navegador.
 */
async function otraDireccion(request, url) {
  try {
    return await fetch(request);
  } catch {
    if (
      url.pathname === "/" &&
      !(await esCliente()) &&
      (await (await caches.open(CACHE_APP)).match("/home"))
    ) {
      return Response.redirect("/home", 302);
    }
    return new Response(PAGINA_SIN_SENAL, {
      status: 503,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    if (esDelBackoffice(url.pathname)) return;
    if (PANTALLAS_SIN_SENAL.includes(url.pathname) || OBRA.test(url.pathname)) event.respondWith(pantalla(request));
    else event.respondWith(otraDireccion(request, url));
    return;
  }
  // El backoffice no se guarda en el dispositivo: sus archivos van directo a la red.
  if (esDelBackoffice(url.pathname) || esDelBackoffice(rutaDelOrigen(request))) return;
  if (esArchivoFijo(url)) event.respondWith(archivoFijo(request));
});

/**
 * La primera vez, la página cargó sus archivos antes de que este service worker
 * tomara el control: la página manda la lista y se guardan acá.
 */
self.addEventListener("message", (event) => {
  const datos = event.data;
  if (datos && datos.tipo === "publico") {
    event.waitUntil(anotarPublico(datos.cliente === true));
    return;
  }
  // La app avisa qué obra se está usando: se guarda su página para abrirla sin señal.
  // (Al entrar desde el inicio no hay carga completa de la página que el SW pueda ver.)
  if (datos && datos.tipo === "guardarObra" && typeof datos.obraId === "string" && /^[\w-]+$/.test(datos.obraId)) {
    event.waitUntil(guardarPantalla(`/project/${datos.obraId}`));
    return;
  }
  if (!datos || datos.tipo !== "guardar" || !Array.isArray(datos.urls)) return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_ARCHIVOS);
      await Promise.all(
        datos.urls
          .filter((u) => {
            try {
              const url = new URL(u);
              return url.origin === self.location.origin && esArchivoFijo(url);
            } catch {
              return false;
            }
          })
          .map(async (u) => {
            if (await cache.match(u)) return;
            try {
              const respuesta = await fetch(u);
              if (respuesta.ok) await cache.put(u, respuesta);
            } catch {
              /* se guardará la próxima vez */
            }
          }),
      );
      // Y las pantallas que abren sin señal, con sus archivos.
      await guardarPantallas();
    })(),
  );
});
