# SurtiGo

Comparador de precios de **gasolineras** y de **puntos de recarga eléctrica** cercanos,
usando la API pública del Geoportal de Carburantes (MITECO) y el DATEX2 de electrolineras
de la DGT.

Permite fijar la ubicación por GPS, por búsqueda de texto o navegando el mapa; muestra
las estaciones cercanas en un mapa y en un listado lateral sincronizado, con filtros
propios de cada modo (carburante o eléctrico) y modo claro/oscuro con paleta Catppuccin.

## Stack

- [Vue 3](https://vuejs.org/) + [Vite](https://vite.dev/) + TypeScript
- [Pinia](https://pinia.vuejs.org/) para el estado de la app
- [Leaflet](https://leafletjs.com/) + tiles de [OpenStreetMap](https://www.openstreetmap.org/) (claro) y [CartoDB Dark Matter](https://carto.com/) (oscuro), sin API key
- [Nominatim](https://nominatim.org/) para la búsqueda de direcciones/localidades (sin API key)
- Geolocalización nativa del navegador (Geolocation API)
- Una **función serverless** (`api/electrolineras.ts`, entorno Vercel) que hace de proxy
  del DATEX2 de la DGT (ver más abajo). El resto de datos se consumen directamente
  desde el cliente.

## Instalación

Requiere Node.js 20+.

```bash
npm install
```

## Desarrollo

> ⚠️ **El flujo local ha cambiado.** La carpeta `api/` (proxy de electrolineras) solo se
> ejecuta bajo el entorno de Vercel, **no** con el `npm run dev` normal de Vite.

- **Solo modo carburante** (sin la función serverless):

  ```bash
  npm run dev            # http://localhost:5173
  ```

  Rápido, pero el modo **Eléctrico** fallará al cargar porque `/api/electrolineras` no
  existe en el dev server de Vite.

- **App completa, incluido el modo eléctrico** (Vite + funciones serverless):

  ```bash
  npx vercel dev         # http://localhost:3000
  ```

  `vercel dev` levanta Vite y además sirve las funciones de `api/`, replicando el entorno
  de producción. La primera vez pide iniciar sesión y enlazar el proyecto (`vercel login`).

Al abrir la app, el navegador pedirá permiso de ubicación. Si prefieres no usar el GPS,
puedes buscar una dirección en el buscador o mover el mapa y pulsar "Buscar en esta zona".

## Build de producción

```bash
npm run build
npm run preview
```

## Funcionalidades

- **Dos modos**: Carburante (gasolineras del MITECO) y Eléctrico (puntos de recarga de la
  DGT), conmutables desde el selector superior del panel. El mapa, el buscador de
  ubicación, "Buscar en esta zona" y el radio se comparten entre ambos.
- **Ubicación por GPS, texto o mapa**: geolocalización nativa, buscador con Nominatim, o
  botón "Buscar en esta zona" (estilo Google Maps) al mover el mapa manualmente.
- **Mapa y listado sincronizados**: seleccionar una estación en el listado la resalta y
  centra en el mapa; hacer clic en un marcador la resalta y hace scroll en el listado.
- **Filtros de carburante**: tipo de combustible y orden por precio o distancia.
- **Filtros eléctricos**: tipo de conector (multi-selección, calculado dinámicamente
  según los conectores presentes en el radio) y potencia (lenta <22 kW, rápida 22–50 kW,
  ultrarrápida >50 kW).
- **Modo claro/oscuro**: sigue la preferencia del sistema si no hay elección guardada, y
  recuerda el toggle manual entre sesiones.

## Notas sobre la API del MITECO (gasolineras)

La API (`https://sedeaplicaciones.minetur.gob.es/ServiciosRestCarburantes/PreciosCarburantes/`)
es pública y no requiere key, pero:

- **No existe filtro por radio o coordenadas**, solo por CCAA, provincia o municipio. La
  app descarga el listado completo (~12.000 estaciones, ~12 MB JSON) y filtra por
  distancia en el cliente (Haversine), cacheando en `localStorage` 30 minutos.
- **El JSON no es "limpio"**: claves en español con espacios/puntos/tildes, números como
  *string* con coma decimal (`"1,699"`) y `""` en vez de `null`. Se normaliza en
  `src/api/miteco.ts`.

## Notas sobre la API de la DGT (electrolineras)

Los puntos de recarga vienen del DATEX2 de la DGT
(`https://infocar.dgt.es/datex2/v3/miterd/EnergyInfrastructureTablePublication/electrolineras.xml`),
que tiene dos complicaciones que motivan el proxy serverless:

- **CORS bloqueado**: el endpoint devuelve `Access-Control-Allow-Origin: https://etraffic.dgt.es`
  (fijo, no refleja el origen ni usa `*`), así que **no puede consumirse desde el
  navegador**. Servidor-a-servidor sí funciona (CORS es una restricción solo del
  navegador). Por eso `api/electrolineras.ts` lo descarga desde el servidor y lo
  reexpone con CORS abierto.
- **XML de ~86 MB en DATEX2** (estándar con namespaces). El proxy lo parsea **en
  streaming** con `saxes` (memoria baja pese al tamaño) y lo transforma a un JSON limpio
  de ~3,3 MB, de modo que el cliente nunca ve DATEX2. Decisiones del parser:
  - La estación es `energyInfrastructureSite` (nombre, coordenadas, dirección). Dentro,
    los conectores (`egi:connector`) se agregan por (tipo, potencia) con un contador, para
    no repetir decenas de conectores idénticos.
  - La potencia (`maxPowerAtSocket`) viene en **vatios**; se convierte a kW.
  - Se usa `TextDecoder({ stream: true })` para no partir caracteres UTF-8 (tildes, ñ)
    entre chunks del cuerpo.
- **Caché**: la DGT publica el XML ~1 vez al día. El proxy cachea en la CDN de Vercel 6 h
  (`s-maxage=21600`, con `stale-while-revalidate`), así el parseo de 86 MB ocurre como
  mucho una vez cada 6 h a nivel global, no por usuario. El cliente además cachea el JSON
  en `localStorage` 6 h.

## Notas sobre Nominatim

El buscador usa `nominatim.openstreetmap.org` desde el cliente, sin key. Su política
limita a ~1 petición/segundo, así que el buscador aplica *debounce* (450 ms) y descarta
respuestas obsoletas.

## Estructura

```
api/
  electrolineras.ts   # proxy serverless: DATEX2 de la DGT -> JSON (Vercel)
src/
  api/                # clientes: miteco (gasolineras), dgt (recarga), nominatim
  components/         # MapView, ModeSelector, Controls, ElectricControls,
                      #   RadiusSelector, LocationSearch, StationList
  composables/        # useGeolocation, useColorScheme
  stores/             # store de Pinia (modo, ubicación, filtros, selección, puntos)
  types/              # tipos de las APIs crudas y de los modelos de dominio
  utils/              # Haversine, parseo de números en formato español
vercel.json           # config de la función (maxDuration, memoria)
```

## Estado del proyecto

Funcional: modo carburante y modo eléctrico, geolocalización + búsqueda + "buscar en esta
zona", mapa con marcadores/popups sincronizados con el listado, filtros por modo, gasolinera
más barata destacada, y modo claro/oscuro con paleta Catppuccin. Pendiente: despliegue.
