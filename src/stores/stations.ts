import { computed, ref } from 'vue'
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

  const userLocation = ref<Coordinates | null>(null)
  const radiusKm = ref<number>(10)
  const fuelType = ref<FuelType>('gasolina95')
  const sortBy = ref<SortBy>('distance')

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

  function setUserLocation(coords: Coordinates): void {
    userLocation.value = coords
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

  /** Estaciones con precio del carburante seleccionado dentro del radio, con su distancia. */
  const stationsInRadius = computed<StationWithDistance[]>(() => {
    const location = userLocation.value
    if (!location) return []

    const result: StationWithDistance[] = []
    for (const station of allStations.value) {
      const price = station.prices[fuelType.value]
      if (price === null) continue

      const distanceKm = haversineDistanceKm(
        location.lat,
        location.lng,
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

  return {
    allStations,
    loading,
    error,
    userLocation,
    radiusKm,
    fuelType,
    sortBy,
    loadStations,
    setUserLocation,
    setRadiusKm,
    setFuelType,
    setSortBy,
    stationsInRadius,
    sortedStations,
    cheapestStationId,
  }
})
