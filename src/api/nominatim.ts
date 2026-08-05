export interface NominatimResult {
  displayName: string
  lat: number
  lng: number
}

interface NominatimRawResult {
  display_name: string
  lat: string
  lon: string
}

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'

/**
 * Nominatim es gratuita y sin key, pero su política de uso limita a ~1 petición/segundo
 * y pide identificar la app (el navegador ya envía el header Referer automáticamente,
 * suficiente para un uso ligero desde el cliente). El componente que la consume aplica
 * debounce para no acercarse a ese límite.
 */
export async function searchPlaces(query: string): Promise<NominatimResult[]> {
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    countrycodes: 'es',
    limit: '5',
  })

  const response = await fetch(`${NOMINATIM_URL}?${params.toString()}`)
  if (!response.ok) {
    throw new Error(`Error al buscar en Nominatim: ${response.status}`)
  }

  const data: NominatimRawResult[] = await response.json()
  return data.map((item) => ({
    displayName: item.display_name,
    lat: Number(item.lat),
    lng: Number(item.lon),
  }))
}
