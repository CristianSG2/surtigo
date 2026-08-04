import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { fetchAllStations } from '@/api/miteco'
import { haversineDistanceKm } from '@/utils/geo'
import type { Coordinates } from '@/composables/useGeolocation'
import type { Station } from '@/types/station'
import type { FuelType } from '@/types/fuel'

export type SortBy = 'price' | 'distance'

export interface StationWithDistance {
  station: Station
  distanceKm: number
  price: number
}

export const RADIUS_OPTIONS_KM = [5, 10, 20] as const

export const useStationsStore = defineStore('stations', () => {
  const allStations = ref<Station[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  /** Posición GPS real del usuario: solo se usa para dibujar el marcador "Tu ubicación". */
  const userLocation = ref<Coordinates | null>(null)
  /**
   * Punto sobre el que se filtran/ordenan las estaciones. Puede venir del GPS, de una
   * búsqueda por texto (Nominatim) o del botón "Buscar en esta zona".
   */
  const searchCenter = ref<Coordinates | null>(null)

  const radiusKm = ref<number>(10)
  const fuelType = ref<FuelType>('gasolina95')
  const sortBy = ref<SortBy>('distance')
  const selectedStationId = ref<string | null>(null)

  async function loadStations(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      allStations.value = await fetchAllStations()
    } catch {
      error.value = 'No se han podido cargar las gasolineras. Inténtalo de nuevo.'
    } finally {
      loading.value = false
    }
  }

  function setUserLocationFromGeolocation(coords: Coordinates): void {
    userLocation.value = coords
    searchCenter.value = coords
  }

  function setSearchCenter(coords: Coordinates): void {
    searchCenter.value = coords
  }

  function setRadiusKm(km: number): void {
    radiusKm.value = km
  }

  function setFuelType(type: FuelType): void {
    fuelType.value = type
  }

  function setSortBy(value: SortBy): void {
    sortBy.value = value
  }

  function selectStation(id: string | null): void {
    selectedStationId.value = id
  }

  /** Estaciones con precio del carburante seleccionado dentro del radio, con su distancia. */
  const stationsInRadius = computed<StationWithDistance[]>(() => {
    const center = searchCenter.value
    if (!center) return []

    const result: StationWithDistance[] = []
    for (const station of allStations.value) {
      const price = station.prices[fuelType.value]
      // == null cubre tanto null (sin precio) como undefined (caché de una versión
      // anterior sin este campo todavía).
      if (price == null) continue

      const distanceKm = haversineDistanceKm(
        center.lat,
        center.lng,
        station.lat,
        station.lng,
      )
      if (distanceKm <= radiusKm.value) {
        result.push({ station, distanceKm, price })
      }
    }
    return result
  })

  const sortedStations = computed<StationWithDistance[]>(() => {
    const list = [...stationsInRadius.value]
    if (sortBy.value === 'price') {
      list.sort((a, b) => a.price - b.price)
    } else {
      list.sort((a, b) => a.distanceKm - b.distanceKm)
    }
    return list
  })

  const cheapestStationId = computed<string | null>(() => {
    if (stationsInRadius.value.length === 0) return null
    return stationsInRadius.value.reduce((cheapest, current) =>
      current.price < cheapest.price ? current : cheapest,
    ).station.id
  })

  // Si la estación seleccionada deja de estar en el radio (cambio de zona, radio o
  // combustible), se limpia la selección para no dejar un resaltado "fantasma".
  watch(stationsInRadius, (list) => {
    if (
      selectedStationId.value &&
      !list.some(({ station }) => station.id === selectedStationId.value)
    ) {
      selectedStationId.value = null
    }
  })

  return {
    allStations,
    loading,
    error,
    userLocation,
    searchCenter,
    radiusKm,
    fuelType,
    sortBy,
    selectedStationId,
    loadStations,
    setUserLocationFromGeolocation,
    setSearchCenter,
    setRadiusKm,
    setFuelType,
    setSortBy,
    selectStation,
    stationsInRadius,
    sortedStations,
    cheapestStationId,
  }
})
