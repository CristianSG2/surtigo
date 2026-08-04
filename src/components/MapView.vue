<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L from 'leaflet'
import { useStationsStore } from '@/stores/stations'
import { FUEL_LABELS } from '@/types/fuel'
import type { Station } from '@/types/station'

const SPAIN_CENTER: [number, number] = [40.4168, -3.7038]

const store = useStationsStore()
const mapContainer = ref<HTMLDivElement | null>(null)

let map: L.Map | null = null
let userMarker: L.CircleMarker | null = null
const stationMarkers = new Map<string, L.CircleMarker>()

function escapeHtml(value: string): string {
  const div = document.createElement('div')
  div.textContent = value
  return div.innerHTML
}

function popupHtml(
  station: Station,
  price: number,
  distanceKm: number,
  isCheapest: boolean,
): string {
  const fuelLabel = FUEL_LABELS[store.fuelType]
  return `
    <div class="station-popup">
      ${isCheapest ? '<span class="station-popup__badge">Más barata</span>' : ''}
      <strong>${escapeHtml(station.name)}</strong>
      <div>${escapeHtml(station.address)}</div>
      <div class="station-popup__price">${fuelLabel}: ${price.toFixed(3)} €/L</div>
      <div class="station-popup__distance">${distanceKm.toFixed(1)} km</div>
    </div>
  `
}

onMounted(() => {
  if (!mapContainer.value) return

  map = L.map(mapContainer.value, { zoomControl: true }).setView(SPAIN_CENTER, 6)
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  }).addTo(map)
})

onBeforeUnmount(() => {
  map?.remove()
  map = null
})

watch(
  () => store.userLocation,
  (location) => {
    if (!location || !map) return

    if (userMarker) {
      userMarker.setLatLng([location.lat, location.lng])
    } else {
      userMarker = L.circleMarker([location.lat, location.lng], {
        radius: 8,
        color: '#fff',
        weight: 2,
        fillColor: '#1e7aff',
        fillOpacity: 1,
      }).addTo(map)
      userMarker.bindTooltip('Tu ubicación')
    }
  },
)

watch(
  () => store.searchCenter,
  (center) => {
    if (!center || !map) return
    map.setView([center.lat, center.lng], 13)
  },
)

watch(
  () => [store.stationsInRadius, store.cheapestStationId] as const,
  ([stations, cheapestId]) => {
    if (!map) return

    const currentIds = new Set(stations.map(({ station }) => station.id))
    for (const [id, marker] of stationMarkers) {
      if (!currentIds.has(id)) {
        marker.remove()
        stationMarkers.delete(id)
      }
    }

    for (const { station, price, distanceKm } of stations) {
      const isCheapest = station.id === cheapestId
      const style = isCheapest
        ? { radius: 10, fillColor: '#1e7a4c', weight: 3 }
        : { radius: 7, fillColor: '#3b82f6', weight: 2 }

      const existing = stationMarkers.get(station.id)
      if (existing) {
        existing.setStyle({ ...style, color: '#fff', fillOpacity: 1 })
        existing.setPopupContent(popupHtml(station, price, distanceKm, isCheapest))
      } else {
        const marker = L.circleMarker([station.lat, station.lng], {
          ...style,
          color: '#fff',
          fillOpacity: 1,
        })
        marker.bindPopup(popupHtml(station, price, distanceKm, isCheapest))
        marker.addTo(map)
        stationMarkers.set(station.id, marker)
      }
    }
  },
)
</script>

<template>
  <div ref="mapContainer" class="map-view" />
</template>

<style scoped>
.map-view {
  width: 100%;
  height: 100%;
}
</style>
