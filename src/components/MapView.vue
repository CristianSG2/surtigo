<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L from 'leaflet'
import { useStationsStore, type MapPoint } from '@/stores/stations'
import { useColorScheme } from '@/composables/useColorScheme'
import { haversineDistanceKm } from '@/utils/geo'
import { FUEL_LABELS, FUEL_TYPES, type FuelType } from '@/types/fuel'
import { connectorLabel, type Charger } from '@/types/charger'
import type { Station } from '@/types/station'
import type { Coordinates } from '@/composables/useGeolocation'

const SPAIN_CENTER: [number, number] = [40.4168, -3.7038]
const SEARCH_ZOOM = 13
const FOCUS_MIN_ZOOM = 14

const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const CARTO_ATTRIBUTION = `${OSM_ATTRIBUTION} &copy; <a href="https://carto.com/attributions">CARTO</a>`

// Tiles ráster: no se pueden recolorear con CSS sin artefactos (el filtro invert
// quemaba los verdes de vegetación), así que en oscuro se usa directamente un
// proveedor de tiles ya oscuro en vez de un filtro.
const TILE_LAYERS = {
  light: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: OSM_ATTRIBUTION,
    maxZoom: 19,
  },
  dark: {
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: CARTO_ATTRIBUTION,
    maxZoom: 20,
    subdomains: 'abcd',
  },
} as const

// Colores de marcador por tema, alineados con los tokens Catppuccin de style.css
// (Leaflet dibuja en <canvas>/SVG y no puede leer variables CSS directamente).
const MARKER_PALETTE = {
  light: {
    default: '#1e66f5',
    cheapest: '#40a02b',
    charger: '#179299',
    selected: '#df8e1d',
    userLocation: '#8839ef',
    stroke: '#eff1f5',
  },
  dark: {
    default: '#89b4fa',
    cheapest: '#a6e3a1',
    charger: '#94e2d5',
    selected: '#f9e2af',
    userLocation: '#cba6f7',
    stroke: '#11111b',
  },
} as const

const store = useStationsStore()
const { scheme } = useColorScheme()
const mapContainer = ref<HTMLDivElement | null>(null)
const showAreaSearchButton = ref(false)

let map: L.Map | null = null
let userMarker: L.CircleMarker | null = null
let tileLayer: L.TileLayer | null = null
const stationMarkers = new Map<string, L.CircleMarker>()

// Distingue paneos programáticos (GPS, búsqueda por texto) de arrastres/zooms manuales
// del usuario, para no mostrar el botón "Buscar en esta zona" cuando el propio código
// mueve el mapa.
let isProgrammaticMove = false
// Evita que el propio clic en "Buscar en esta zona" (que ya deja el mapa donde el
// usuario quiere) dispare un nuevo paneo hacia ese mismo punto.
let skipNextSearchCenterPan = false
// Cuando la selección cambia por un clic en un marcador, ese mismo marcador ya está
// visible: evita que el mapa se vuelva a centrar sobre sí mismo innecesariamente.
let selectionFromMap = false
let currentMapCenter: Coordinates | null = null

function escapeHtml(value: string): string {
  const div = document.createElement('div')
  div.textContent = value
  return div.innerHTML
}

function connectorsHtml(charger: Charger): string {
  if (charger.connectors.length === 0) return ''
  const rows = charger.connectors
    .map((c) => {
      const power = c.powerKw !== null ? ` · ${c.powerKw} kW` : ''
      const count = c.count > 1 ? ` ×${c.count}` : ''
      return `<li>${escapeHtml(connectorLabel(c.type))}${power}${count}</li>`
    })
    .join('')
  return `<ul class="station-popup__connectors">${rows}</ul>`
}

/**
 * Todos los precios disponibles de la estación, con el combustible actualmente filtrado
 * primero y destacado. Los combustibles que la estación no vende no se muestran.
 */
function fuelPricesHtml(station: Station): string {
  const selected = store.fuelType
  const ordered: FuelType[] = [selected, ...FUEL_TYPES.filter((f) => f !== selected)]
  const rows = ordered
    .filter((fuel) => station.prices[fuel] != null)
    .map((fuel) => {
      const active = fuel === selected
      const cls = active
        ? 'station-popup__price station-popup__price--active'
        : 'station-popup__price'
      return `<li class="${cls}"><span>${FUEL_LABELS[fuel]}</span><span>${station.prices[fuel]!.toFixed(3)} €/L</span></li>`
    })
    .join('')
  return `<ul class="station-popup__prices">${rows}</ul>`
}

const FAV_STAR_PATH =
  'M12 17.3l-5.4 3.3 1.4-6.1-4.7-4.1 6.2-.5L12 4.2l2.5 5.7 6.2.5-4.7 4.1 1.4 6.1z'

function favButtonHtml(point: MapPoint): string {
  const active = store.isFavorite(point.kind, point.id)
  const cls = active ? 'station-popup__fav station-popup__fav--active' : 'station-popup__fav'
  const label = active ? 'Quitar de favoritas' : 'Marcar como favorita'
  return `<button type="button" class="${cls}" data-fav-kind="${point.kind}" data-fav-id="${escapeHtml(point.id)}" aria-pressed="${active}" aria-label="${label}"><svg viewBox="0 0 24 24" width="18" height="18"><path d="${FAV_STAR_PATH}"/></svg></button>`
}

function pointPopupHtml(point: MapPoint, isCheapest: boolean): string {
  const details =
    point.kind === 'fuel' ? fuelPricesHtml(point.station) : connectorsHtml(point.charger)
  const address = point.kind === 'fuel' ? point.station.address : point.charger.address
  return `
    <div class="station-popup">
      ${isCheapest ? '<span class="station-popup__badge">Más barata</span>' : ''}
      <strong>${escapeHtml(point.name)}</strong>
      <div>${escapeHtml(address)}</div>
      ${details}
      <div class="station-popup__footer">
        <span class="station-popup__distance">${point.distanceKm.toFixed(1)} km</span>
        ${favButtonHtml(point)}
      </div>
    </div>
  `
}

/** Delegación: los popups se recrean, así que se escucha en el contenedor del mapa. */
function handlePopupFavClick(event: MouseEvent): void {
  const target = event.target as HTMLElement | null
  const button = target?.closest<HTMLElement>('.station-popup__fav')
  if (!button) return
  const kind = button.dataset.favKind as 'fuel' | 'charger' | undefined
  const id = button.dataset.favId
  if (!kind || !id) return
  store.toggleFavorite(kind, id)
  const active = store.isFavorite(kind, id)
  button.classList.toggle('station-popup__fav--active', active)
  button.setAttribute('aria-pressed', String(active))
  button.setAttribute('aria-label', active ? 'Quitar de favoritas' : 'Marcar como favorita')
}

function moveMapTo(lat: number, lng: number, zoom: number): void {
  if (!map) return
  isProgrammaticMove = true
  map.setView([lat, lng], zoom)
}

function evaluateAreaSearchButton(): void {
  const center = currentMapCenter
  const search = store.searchCenter
  if (!center || !search) {
    showAreaSearchButton.value = false
    return
  }
  const distanceKm = haversineDistanceKm(center.lat, center.lng, search.lat, search.lng)
  const threshold = Math.max(1, store.radiusKm * 0.4)
  showAreaSearchButton.value = distanceKm > threshold
}

function handleSearchThisArea(): void {
  if (!currentMapCenter) return
  skipNextSearchCenterPan = true
  store.setSearchCenter(currentMapCenter)
  showAreaSearchButton.value = false
}

function setTileLayer(value: 'light' | 'dark'): void {
  if (!map) return
  if (tileLayer) map.removeLayer(tileLayer)
  const { url, ...options } = TILE_LAYERS[value]
  tileLayer = L.tileLayer(url, options).addTo(map)
}

function styleForPoint(point: MapPoint, isCheapest: boolean, isSelected: boolean) {
  const colors = MARKER_PALETTE[scheme.value]
  let base: { radius: number; fillColor: string }
  if (point.kind === 'charger') {
    base = { radius: 7, fillColor: colors.charger }
  } else if (isCheapest) {
    base = { radius: 10, fillColor: colors.cheapest }
  } else {
    base = { radius: 7, fillColor: colors.default }
  }

  if (isSelected) {
    return { ...base, radius: base.radius + 3, color: colors.selected, weight: 4, fillOpacity: 1 }
  }
  return { ...base, color: colors.stroke, weight: isCheapest ? 3 : 2, fillOpacity: 1 }
}

onMounted(() => {
  if (!mapContainer.value) return

  map = L.map(mapContainer.value, { zoomControl: true }).setView(SPAIN_CENTER, 6)
  setTileLayer(scheme.value)
  mapContainer.value.addEventListener('click', handlePopupFavClick)

  const center = map.getCenter()
  currentMapCenter = { lat: center.lat, lng: center.lng }

  map.on('moveend', () => {
    if (!map) return
    const newCenter = map.getCenter()
    currentMapCenter = { lat: newCenter.lat, lng: newCenter.lng }

    if (isProgrammaticMove) {
      isProgrammaticMove = false
      return
    }
    evaluateAreaSearchButton()
  })
})

onBeforeUnmount(() => {
  mapContainer.value?.removeEventListener('click', handlePopupFavClick)
  map?.remove()
  map = null
})

watch(
  () => scheme.value,
  (value) => setTileLayer(value),
)

watch(
  () => [store.userLocation, scheme.value] as const,
  ([location]) => {
    if (!location || !map) return
    const colors = MARKER_PALETTE[scheme.value]

    if (userMarker) {
      userMarker.setLatLng([location.lat, location.lng])
      userMarker.setStyle({ color: colors.stroke, fillColor: colors.userLocation })
    } else {
      userMarker = L.circleMarker([location.lat, location.lng], {
        radius: 8,
        color: colors.stroke,
        weight: 2,
        fillColor: colors.userLocation,
        fillOpacity: 1,
      }).addTo(map)
      userMarker.bindTooltip('Tu ubicación')
    }
  },
)

watch(
  () => store.searchCenter,
  (center) => {
    if (!center) return
    if (skipNextSearchCenterPan) {
      skipNextSearchCenterPan = false
      showAreaSearchButton.value = false
      return
    }
    moveMapTo(center.lat, center.lng, SEARCH_ZOOM)
    showAreaSearchButton.value = false
  },
)

watch(
  () =>
    [
      store.pointsInRadius,
      store.cheapestPointId,
      store.selectedStationId,
      scheme.value,
    ] as const,
  ([points, cheapestId, selectedId]) => {
    if (!map) return

    const currentIds = new Set(points.map((point) => point.id))
    for (const [id, marker] of stationMarkers) {
      if (!currentIds.has(id)) {
        marker.remove()
        stationMarkers.delete(id)
      }
    }

    for (const point of points) {
      const isCheapest = point.id === cheapestId
      const isSelected = point.id === selectedId
      const style = styleForPoint(point, isCheapest, isSelected)

      const existing = stationMarkers.get(point.id)
      if (existing) {
        existing.setStyle(style)
        existing.setPopupContent(pointPopupHtml(point, isCheapest))
      } else {
        const marker = L.circleMarker([point.lat, point.lng], style)
        marker.bindPopup(pointPopupHtml(point, isCheapest))
        marker.on('click', () => {
          selectionFromMap = true
          store.selectStation(point.id)
        })
        marker.addTo(map)
        stationMarkers.set(point.id, marker)
      }
    }
  },
)

watch(
  () => store.selectedStationId,
  (id) => {
    if (selectionFromMap) {
      selectionFromMap = false
      return
    }
    if (!id || !map) return
    const marker = stationMarkers.get(id)
    if (!marker) return
    const latlng = marker.getLatLng()
    moveMapTo(latlng.lat, latlng.lng, Math.max(map.getZoom(), FOCUS_MIN_ZOOM))
    marker.openPopup()
  },
)
</script>

<template>
  <div class="map-view">
    <div ref="mapContainer" class="map-view__map" />
    <button
      v-if="showAreaSearchButton"
      type="button"
      class="map-view__search-area"
      @click="handleSearchThisArea"
    >
      Buscar en esta zona
    </button>
  </div>
</template>

<style scoped>
.map-view {
  position: relative;
  width: 100%;
  height: 100%;
}

.map-view__map {
  width: 100%;
  height: 100%;
  background: var(--color-bg);
}

.map-view__map :deep(.leaflet-control-zoom a) {
  background: var(--color-surface);
  color: var(--color-text);
}

.map-view__map :deep(.leaflet-control-attribution) {
  background: var(--color-surface);
  color: var(--color-text-muted);
}

.map-view__map :deep(.leaflet-popup-content-wrapper),
.map-view__map :deep(.leaflet-popup-tip) {
  background: var(--color-surface);
  color: var(--color-text);
}

.map-view__map :deep(.leaflet-popup-close-button) {
  color: var(--color-text-muted);
}

.map-view__search-area {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 500;
  background: var(--color-surface);
  color: var(--color-text);
  border: 1px solid var(--color-border);
  border-radius: 999px;
  padding: 8px 16px;
  font-size: 13px;
  font-weight: 600;
  box-shadow: var(--shadow-md);
  cursor: pointer;
}
</style>
