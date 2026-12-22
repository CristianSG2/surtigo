import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { fetchAllStations, type StationsResult } from '@/api/miteco'
import { MIRROR_ATTRIBUTION } from '@/utils/fuelMirror'
import { fetchAllChargers } from '@/api/dgt'
import { haversineDistanceKm } from '@/utils/geo'
import { brandMatches, collapseToBrandBases } from '@/utils/brand'
import { powerCategory, type PowerCategory } from '@/types/charger'
import type { Coordinates } from '@/composables/useGeolocation'
import type { Station } from '@/types/station'
import type { Charger } from '@/types/charger'
import type { FuelType } from '@/types/fuel'

export type SortBy = 'price' | 'distance'
export type EnergyMode = 'fuel' | 'electric'

export interface StationWithDistance {
  station: Station
  distanceKm: number
  price: number
}

export interface ChargerWithDistance {
  charger: Charger
  distanceKm: number
}

/**
 * Forma unificada que consumen el mapa y el listado con independencia del modo, para
 * reutilizar la misma lógica de marcadores, selección y orden. El campo `kind`
 * discrimina el payload específico de cada modo.
 */
export type MapPoint =
  | {
      kind: 'fuel'
      id: string
      name: string
      lat: number
      lng: number
      distanceKm: number
      station: Station
      price: number
    }
  | {
      kind: 'charger'
      id: string
      name: string
      lat: number
      lng: number
      distanceKm: number
      charger: Charger
    }

function formatDate(value: string | number | null): string | null {
  if (value === null) return null
  // El Ministerio da "19/12/2026 9:31:01"; el espejo, ISO. Solo hace falta parsear el ISO.
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return typeof value === 'string' ? value : null
  return date.toLocaleString('es-ES', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** Aviso para el usuario cuando los precios no vienen frescos del Ministerio. */
function buildDataNotice(result: StationsResult): string | null {
  if (result.staleSince !== null) {
    return `El servicio de precios del Ministerio no responde. Mostrando los últimos precios guardados en este dispositivo (${formatDate(result.staleSince)}).`
  }
  if (result.source === 'mirror') {
    const when = formatDate(result.updated)
    return `El servicio de precios del Ministerio no responde. Mostrando su última copia publicada${when ? ` (${when})` : ''}, vía ${MIRROR_ATTRIBUTION}.`
  }
  return null
}

export const RADIUS_OPTIONS_KM = [5, 10, 20, 30, 50] as const

const FAVORITES_KEY = 'surtigo:favorites:v1'

function loadFavorites(): Set<string> {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY)
    if (raw) return new Set(JSON.parse(raw) as string[])
  } catch {
    // localStorage no disponible o corrupto: empezamos sin favoritos
  }
  return new Set()
}

function persistFavorites(favorites: Set<string>): void {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify([...favorites]))
  } catch {
    // localStorage lleno o no disponible: no es crítico
  }
}

export const useStationsStore = defineStore('stations', () => {
  const mode = ref<EnergyMode>('fuel')

  const allStations = ref<Station[]>([])
  const allChargers = ref<Charger[]>([])
  const chargersLoaded = ref(false)

  const loading = ref(false)
  const error = ref<string | null>(null)
  /** Aviso no bloqueante cuando se muestran precios guardados porque el Ministerio no responde. */
  const dataNotice = ref<string | null>(null)

  /** Posición GPS real del usuario: solo se usa para dibujar el marcador "Tu ubicación". */
  const userLocation = ref<Coordinates | null>(null)
  /**
   * Punto sobre el que se filtran/ordenan los resultados. Compartido entre ambos modos:
   * puede venir del GPS, de una búsqueda por texto (Nominatim) o de "Buscar en esta zona".
   */
  const searchCenter = ref<Coordinates | null>(null)

  const radiusKm = ref<number>(10)
  const sortBy = ref<SortBy>('distance')
  const selectedStationId = ref<string | null>(null)

  // Favoritos persistidos. La clave incluye el tipo ("fuel:123" / "charger:123") para que
  // una gasolinera y un punto de recarga con el mismo id interno no se confundan.
  const favorites = ref<Set<string>>(loadFavorites())
  const showOnlyFavorites = ref(false)

  function favoriteKey(kind: 'fuel' | 'charger', id: string): string {
    return `${kind}:${id}`
  }

  function isFavorite(kind: 'fuel' | 'charger', id: string): boolean {
    return favorites.value.has(favoriteKey(kind, id))
  }

  function toggleFavorite(kind: 'fuel' | 'charger', id: string): void {
    const key = favoriteKey(kind, id)
    const next = new Set(favorites.value)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    favorites.value = next
    persistFavorites(next)
  }

  function toggleShowOnlyFavorites(): void {
    showOnlyFavorites.value = !showOnlyFavorites.value
  }

  // Filtros modo carburante
  const fuelType = ref<FuelType>('gasolina95')
  // Multi-selección por marca/rótulo; conjunto vacío = sin filtrar
  const selectedBrands = ref<Set<string>>(new Set())

  // Filtros modo eléctrico (multi-selección; conjunto vacío = sin filtrar)
  const selectedConnectorTypes = ref<Set<string>>(new Set())
  const selectedPowerCategories = ref<Set<PowerCategory>>(new Set())

  async function loadStations(): Promise<void> {
    loading.value = true
    error.value = null
    dataNotice.value = null
    try {
      const result = await fetchAllStations()
      allStations.value = result.stations
      dataNotice.value = buildDataNotice(result)
    } catch {
      error.value =
        'El servicio de precios del Ministerio no responde ahora mismo. Inténtalo de nuevo en un rato.'
    } finally {
      loading.value = false
    }
  }

  async function loadChargers(): Promise<void> {
    if (chargersLoaded.value) return
    loading.value = true
    error.value = null
    try {
      allChargers.value = await fetchAllChargers()
      chargersLoaded.value = true
    } catch {
      error.value = 'No se han podido cargar los puntos de recarga. Inténtalo de nuevo.'
    } finally {
      loading.value = false
    }
  }

  function setMode(value: EnergyMode): void {
    if (mode.value === value) return
    mode.value = value
    error.value = null
    // Los puntos de recarga se cargan de forma diferida la primera vez que se entra en
    // modo eléctrico, para no descargar ~3,3 MB a quien solo use gasolineras.
    if (value === 'electric') void loadChargers()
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

  function toggleConnectorType(type: string): void {
    const next = new Set(selectedConnectorTypes.value)
    if (next.has(type)) next.delete(type)
    else next.add(type)
    selectedConnectorTypes.value = next
  }

  function togglePowerCategory(category: PowerCategory): void {
    const next = new Set(selectedPowerCategories.value)
    if (next.has(category)) next.delete(category)
    else next.add(category)
    selectedPowerCategories.value = next
  }

  function toggleBrand(brand: string): void {
    const next = new Set(selectedBrands.value)
    if (next.has(brand)) next.delete(brand)
    else next.add(brand)
    selectedBrands.value = next
  }

  // --- Modo carburante ---------------------------------------------------------------

  /**
   * Con "ver solo favoritas" activo, ignora el radio: como el dataset del MITECO ya está
   * completo en cliente (ver fetchAllStations), no hace falta pedir nada aparte, basta con
   * no descartar las que caen fuera del radio. La distancia se sigue calculando siempre
   * para mostrarla en el listado y el popup, por lejos que quede la estación.
   */
  const stationsInRadius = computed<StationWithDistance[]>(() => {
    const center = searchCenter.value
    if (!center) return []

    const result: StationWithDistance[] = []
    for (const station of allStations.value) {
      const price = station.prices[fuelType.value]
      // == null cubre tanto null (sin precio) como undefined (caché de una versión
      // anterior sin este campo todavía).
      if (price == null) continue

      if (showOnlyFavorites.value) {
        if (!isFavorite('fuel', station.id)) continue
        const distanceKm = haversineDistanceKm(center.lat, center.lng, station.lat, station.lng)
        result.push({ station, distanceKm, price })
        continue
      }

      const distanceKm = haversineDistanceKm(center.lat, center.lng, station.lat, station.lng)
      if (distanceKm <= radiusKm.value) {
        result.push({ station, distanceKm, price })
      }
    }
    return result
  })

  /**
   * "Marcas base" presentes en el radio actual, ordenadas por frecuencia. Se calcula
   * sobre stationsInRadius (radio + combustible, sin aplicar todavía el propio filtro de
   * marca) para que las opciones no desaparezcan al seleccionarlas, y se colapsan los
   * franquiciados a su marca (p. ej. "BP ISIDORO" no aparece si existe "BP").
   */
  const availableBrands = computed<string[]>(() => {
    const counts = new Map<string, number>()
    for (const { station } of stationsInRadius.value) {
      // La marca explícita solo sirve si también casa con el nombre, que es sobre lo que
      // filtra brandMatches; si no, elegirla no devolvería ninguna estación.
      const { brand, name } = station
      const label = brand && brandMatches(name, brand) ? brand : name
      counts.set(label, (counts.get(label) ?? 0) + 1)
    }
    return collapseToBrandBases([...counts.keys()]).sort(
      (a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0),
    )
  })

  const filteredStationsInRadius = computed<StationWithDistance[]>(() => {
    const brands = selectedBrands.value
    if (brands.size === 0) return stationsInRadius.value
    const queries = [...brands]
    // Coincidencia por palabra completa: seleccionar "BP" captura "BP ISIDORO" pero no
    // "VALDAVIA"; OR entre marcas, AND con el resto de filtros (que ya vienen aplicados
    // en stationsInRadius).
    return stationsInRadius.value.filter(({ station }) =>
      queries.some((query) => brandMatches(station.name, query)),
    )
  })

  // --- Modo eléctrico ----------------------------------------------------------------

  /**
   * Puntos de recarga dentro del radio (sin aplicar filtros de conector/potencia). Con
   * "ver solo favoritos" activo ignora el radio igual que en carburante: el proxy de la
   * DGT ya trae el feed nacional completo (ver fetchAllChargers/api/electrolineras.ts),
   * así que las favoritas lejanas ya están en cliente sin pedir nada aparte.
   */
  const chargersInRadius = computed<ChargerWithDistance[]>(() => {
    const center = searchCenter.value
    if (!center) return []

    const result: ChargerWithDistance[] = []
    for (const charger of allChargers.value) {
      if (showOnlyFavorites.value) {
        if (!isFavorite('charger', charger.id)) continue
        const distanceKm = haversineDistanceKm(center.lat, center.lng, charger.lat, charger.lng)
        result.push({ charger, distanceKm })
        continue
      }

      const distanceKm = haversineDistanceKm(center.lat, center.lng, charger.lat, charger.lng)
      if (distanceKm <= radiusKm.value) {
        result.push({ charger, distanceKm })
      }
    }
    return result
  })

  /**
   * Tipos de conector realmente presentes en el radio actual, ordenados por frecuencia.
   * Se calcula sobre el radio (ignorando los filtros) para que las opciones no
   * desaparezcan al seleccionarlas.
   */
  const availableConnectorTypes = computed<string[]>(() => {
    const counts = new Map<string, number>()
    for (const { charger } of chargersInRadius.value) {
      for (const connector of charger.connectors) {
        counts.set(connector.type, (counts.get(connector.type) ?? 0) + connector.count)
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([type]) => type)
  })

  const filteredChargersInRadius = computed<ChargerWithDistance[]>(() => {
    const types = selectedConnectorTypes.value
    const categories = selectedPowerCategories.value
    if (types.size === 0 && categories.size === 0) return chargersInRadius.value

    return chargersInRadius.value.filter(({ charger }) => {
      const typeOk =
        types.size === 0 || charger.connectors.some((c) => types.has(c.type))
      const powerOk =
        categories.size === 0 ||
        charger.connectors.some((c) => {
          const cat = powerCategory(c.powerKw)
          return cat !== null && categories.has(cat)
        })
      return typeOk && powerOk
    })
  })

  // --- Unificado (lo que consumen mapa y listado) ------------------------------------

  // El filtro de favoritas ya se aplica en stationsInRadius/chargersInRadius (junto con
  // el propio radio), así que aquí solo queda unificar la forma para mapa/listado.
  const pointsInRadius = computed<MapPoint[]>(() => {
    return mode.value === 'fuel'
      ? filteredStationsInRadius.value.map(({ station, distanceKm, price }) => ({
          kind: 'fuel' as const,
          id: station.id,
          name: station.name,
          lat: station.lat,
          lng: station.lng,
          distanceKm,
          station,
          price,
        }))
      : filteredChargersInRadius.value.map(({ charger, distanceKm }) => ({
          kind: 'charger' as const,
          id: charger.id,
          name: charger.name,
          lat: charger.lat,
          lng: charger.lng,
          distanceKm,
          charger,
        }))
  })

  const sortedPoints = computed<MapPoint[]>(() => {
    const list = [...pointsInRadius.value]
    if (mode.value === 'fuel' && sortBy.value === 'price') {
      list.sort((a, b) => (a as { price: number }).price - (b as { price: number }).price)
    } else {
      list.sort((a, b) => a.distanceKm - b.distanceKm)
    }
    return list
  })

  /**
   * "Más barata" entre los puntos realmente visibles (respeta marca y favoritos). Solo
   * tiene sentido en modo carburante; en eléctrico no hay precio.
   */
  const cheapestPointId = computed<string | null>(() => {
    if (mode.value !== 'fuel') return null
    let cheapest: { id: string; price: number } | null = null
    for (const point of pointsInRadius.value) {
      if (point.kind !== 'fuel') continue
      if (cheapest === null || point.price < cheapest.price) {
        cheapest = { id: point.id, price: point.price }
      }
    }
    return cheapest?.id ?? null
  })

  // Si el punto seleccionado deja de estar en el radio (cambio de zona, radio, filtro o
  // modo), se limpia la selección para no dejar un resaltado "fantasma".
  watch(pointsInRadius, (list) => {
    if (
      selectedStationId.value &&
      !list.some((point) => point.id === selectedStationId.value)
    ) {
      selectedStationId.value = null
    }
  })

  return {
    mode,
    allStations,
    allChargers,
    loading,
    error,
    dataNotice,
    userLocation,
    searchCenter,
    radiusKm,
    fuelType,
    sortBy,
    selectedStationId,
    selectedConnectorTypes,
    selectedPowerCategories,
    selectedBrands,
    favorites,
    showOnlyFavorites,
    isFavorite,
    toggleFavorite,
    toggleShowOnlyFavorites,
    loadStations,
    loadChargers,
    setMode,
    setUserLocationFromGeolocation,
    setSearchCenter,
    setRadiusKm,
    setFuelType,
    setSortBy,
    selectStation,
    toggleConnectorType,
    togglePowerCategory,
    toggleBrand,
    stationsInRadius,
    filteredStationsInRadius,
    availableBrands,
    chargersInRadius,
    availableConnectorTypes,
    pointsInRadius,
    sortedPoints,
    cheapestPointId,
  }
})
