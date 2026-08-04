# SurtiGo

Comparador de precios de gasolineras cercanas usando la API pública del Geoportal de
Carburantes del Ministerio para la Transformación Digital y de la Función Pública (MITECO).

Permite fijar la ubicación por GPS, por búsqueda de texto o navegando el mapa; muestra
en un mapa las gasolineras cercanas con sus precios, permite filtrar por tipo de
carburante y ordenar por precio o distancia en un listado lateral sincronizado con el
mapa, destacando la más barata dentro del radio elegido.

## Stack

- [Vue 3](https://vuejs.org/) + [Vite](https://vite.dev/) + TypeScript
- [Pinia](https://pinia.vuejs.org/) para el estado de la app
- [Leaflet](https://leafletjs.com/) + tiles de [OpenStreetMap](https://www.openstreetmap.org/) para el mapa (sin API key)
- [Nominatim](https://nominatim.org/) para la búsqueda de direcciones/localidades (sin API key)
- Geolocalización nativa del navegador (Geolocation API)
- Sin backend: consumo directo de las APIs desde el cliente

## Instalación

Requiere Node.js 20+.

```bash
npm install
```

## Desarrollo

```bash
npm run dev
```

Levanta el servidor en `http://localhost:5173`. Al abrir la app, el navegador pedirá
permiso de ubicación: acéptalo para centrar el mapa y ver las gasolineras cercanas. Si
prefieres no usar el GPS, también puedes buscar una dirección/localidad en el buscador
o mover el mapa manualmente y pulsar "Buscar en esta zona".

## Build de producción

```bash
npm run build
npm run preview
```

## Funcionalidades

- **Ubicación por GPS, texto o mapa**: geolocalización nativa, buscador de direcciones
  con Nominatim, o botón "Buscar en esta zona" (estilo Google Maps) al mover el mapa
  manualmente.
- **Mapa y listado sincronizados**: seleccionar una gasolinera en el listado la
  resalta y centra en el mapa; hacer clic en un marcador resalta y hace scroll hasta
  esa gasolinera en el listado.
- **Filtros**: tipo de carburante, radio (5/10/20 km) y orden por precio o distancia.
- **Modo claro/oscuro**: sigue la preferencia del sistema si no hay una elección
  guardada, y recuerda el toggle manual entre sesiones.

## Notas sobre la API del MITECO

La API (`https://sedeaplicaciones.minetur.gob.es/ServiciosRestCarburantes/PreciosCarburantes/`)
es pública y no requiere key, pero tiene particularidades importantes que condicionan
cómo se consume desde el cliente:

- **No existe un filtro por radio o coordenadas**, solo por CCAA, provincia o municipio.
  Para poder buscar "gasolineras cercanas" a un punto arbitrario, la app descarga el
  listado completo de estaciones (~12.000, unos 12 MB en JSON) y calcula la distancia a
  cada una en el cliente con la fórmula de Haversine. El resultado se cachea en
  `localStorage` durante 30 minutos para no repetir la descarga en cada visita.
- **El JSON no es un JSON "limpio"**: las claves son cadenas en español con espacios,
  puntos y tildes (`"Precio Gasolina 95 E5"`, `"C.P."`, `"Longitud (WGS84)"`), los
  números vienen como *string* con coma decimal (`"1,699"`) y los campos sin valor
  llegan como cadena vacía (`""`) en lugar de `null`. Todo esto se normaliza en
  `src/api/miteco.ts` al mapear la respuesta cruda al modelo de dominio.
- La API también expone XML, pero codifica espacios y caracteres especiales en los
  nombres de campo como `_x0020_`, `_x0028_`, etc., lo que lo hace más incómodo de
  consumir que el JSON. Por eso se usa JSON.

## Notas sobre Nominatim

El buscador de direcciones usa `nominatim.openstreetmap.org` directamente desde el
cliente, sin key. Su política de uso limita a ~1 petición/segundo y pide identificar
la app (el navegador ya envía el header `Referer` automáticamente, suficiente para un
uso ligero). El buscador aplica *debounce* (450 ms) y cancela respuestas obsoletas
antes de actualizar resultados, para no acercarse a ese límite.

## Estructura

```
src/
  api/          # clientes de MITECO y Nominatim (fetch, parseo, cache)
  components/   # MapView, Controls, LocationSearch, StationList
  composables/  # useGeolocation, useColorScheme
  stores/       # store de Pinia (ubicación, filtros, orden, selección, más barata)
  types/        # tipos de la API cruda y del modelo de dominio
  utils/        # Haversine, parseo de números en formato español
```

## Estado del proyecto

MVP funcional: geolocalización + búsqueda por texto + "buscar en esta zona", mapa con
marcadores y popups sincronizados con el listado, filtro por combustible, selector de
radio (5/10/20 km), listado ordenable, gasolinera más barata destacada y modo
claro/oscuro con paleta Catppuccin. Pendiente: despliegue.
