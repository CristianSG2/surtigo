<p align="center">
  <img src="docs/screenshots/logo.svg" alt="SurtiGo" width="120" />
</p>

<h1 align="center">SurtiGo</h1>

<p align="center">
  Comparador de precios de gasolineras y puntos de recarga eléctrica cercanos, con datos
  oficiales del MITECO y la DGT.
</p>

---

SurtiGo te sitúa en el mapa (por GPS, buscando una dirección o moviendo el mapa) y muestra
las estaciones cercanas con sus precios, ordenadas y filtrables, sin registro ni API keys.
Dos modos: **Carburante** (gasolineras) y **Eléctrico** (puntos de recarga).

## Características

- **Dos modos**: gasolineras (precios de carburante) y puntos de recarga eléctrica,
  conmutables desde el selector superior. Mapa, buscador, radio y "buscar en esta zona"
  se comparten entre ambos.
- **Ubicación flexible**: geolocalización del navegador, buscador de direcciones
  (Nominatim) o el botón "Buscar en esta zona" al mover el mapa (estilo Google Maps).
- **Mapa y listado sincronizados**: seleccionar en el listado resalta y centra el mapa;
  hacer clic en un marcador resalta y hace scroll en el listado.
- **Radio configurable**: 5, 10, 20, 30 o 50 km.
- **Filtros de carburante**: tipo de combustible (Gasolina 95/98, Diésel, GLP…), marca
  (con búsqueda y multi-selección que agrupa franquiciados) y orden por precio o distancia.
  La gasolinera más barata del radio se destaca.
- **Filtros eléctricos**: tipo de conector (CCS, Tipo 2, CHAdeMO…) y potencia (lenta,
  rápida, ultrarrápida), calculados dinámicamente según lo que hay en el radio.
- **Popup con todos los precios**: cada gasolinera muestra todos sus carburantes, con el
  filtrado destacado arriba.
- **Favoritos**: marca estaciones (por tipo) y filtra por "ver solo favoritas". Persisten
  en el navegador.
- **Modo claro/oscuro** (Catppuccin Latte/Mocha), siguiendo la preferencia del sistema y
  recordando el toggle manual.

## Capturas

<p align="center">
  <img src="docs/screenshots/carburante-oscuro.png" alt="Modo carburante (oscuro)" width="49%" />
  <img src="docs/screenshots/electrico-claro.png" alt="Modo eléctrico (claro)" width="49%" />
</p>

## Stack

- [Vue 3](https://vuejs.org/) + [Vite](https://vite.dev/) + TypeScript
- [Pinia](https://pinia.vuejs.org/) para el estado
- [Leaflet](https://leafletjs.com/) con tiles de [OpenStreetMap](https://www.openstreetmap.org/)
  (claro) y [CartoDB Dark Matter](https://carto.com/) (oscuro)
- Una función serverless (`api/electrolineras.ts`, entorno Vercel) que hace de proxy del
  DATEX2 de la DGT
- Sin API keys ni dependencias de pago

## Fuentes de datos

- **Gasolineras**: [API de precios de carburantes del MITECO](https://energia.serviciosmin.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/), servida a través de un proxy propio (`api/gasolineras.ts`) que prueba el dominio vigente y el clásico (`sedeaplicaciones.minetur.gob.es`) y cachea en la CDN de Vercel. Si el Ministerio no responde, se usa como respaldo el CSV diario de [Gasolina hoy](https://preciosgasolina.es/datos/) (CC BY 4.0, con los mismos datos del Ministerio) y la app avisa de la fecha de los precios.
  Pública y sin key. Se descarga el listado completo (~12k estaciones) y se filtra por
  distancia en el cliente.
- **Puntos de recarga**: [DATEX2 de electrolineras de la DGT](https://infocar.dgt.es/datex2/v3/miterd/EnergyInfrastructureTablePublication/electrolineras.xml).
  El endpoint bloquea CORS para orígenes ajenos, así que un proxy serverless
  (`api/electrolineras.ts`) lo descarga desde el servidor, parsea el XML (~86 MB) a JSON
  limpio en streaming y lo cachea. El cliente nunca ve DATEX2.

## Instalación

Requiere Node.js 20+.

```bash
npm install
```

## Arranque en local

```bash
npm run dev          # http://localhost:5173
```

> ⚠️ **El modo Eléctrico necesita el proxy.** La carpeta `api/` solo se ejecuta en el
> entorno de Vercel, no con `npm run dev` a secas. Para probar la app **completa** (con
> puntos de recarga) usa:
>
> ```bash
> npx vercel dev       # http://localhost:3000, sirve también /api/electrolineras
> ```
>
> Con `npm run dev` el modo Carburante funciona íntegro; el Eléctrico fallará al cargar
> porque `/api/electrolineras` no existe en el dev server de Vite.

## Build de producción

```bash
npm run build
npm run preview
```

## Estructura

```
api/            # proxy serverless: DATEX2 de la DGT -> JSON (Vercel)
src/
  api/          # clientes: miteco (gasolineras), dgt (recarga), nominatim
  components/   # mapa, listado, selector de modo, filtros, favoritos…
  composables/  # geolocalización, tema claro/oscuro
  stores/       # store de Pinia (modo, ubicación, filtros, favoritos, puntos)
  types/        # modelos de las APIs y de dominio
  utils/        # Haversine, parseo de números, matching de marca
```

## Licencia

[MIT](LICENSE) © Cristian Sánchez Gutiérrez
