import type { RawStation, RawStationsResponse, Station } from '@/types/station'
import { parseSpanishNumber } from '@/utils/parse'

const STATIONS_URL =
  'https://sedeaplicaciones.minetur.gob.es/ServiciosRestCarburantes/PreciosCarburantes/EstacionesTerrestres/'

const CACHE_KEY = 'surtigo:stations:v3'
const CACHE_TTL_MS = 30 * 60 * 1000 // 30 min: las estaciones publican precios pocas veces al día

interface CacheEntry {
  timestamp: number
  stations: Station[]
}

function mapRawStation(raw: RawStation): Station | null {
  const lat = parseSpanishNumber(raw.Latitud)
  const lng = parseSpanishNumber(raw['Longitud (WGS84)'])
  if (lat === null || lng === null) return null

  return {
    id: raw.IDEESS,
    // trim: el Rótulo trae espacios sueltos en algunos registros (p. ej. "MOEVE " y
    // " MOEVE" conviven como si fueran marcas distintas si no se normaliza).
    name: raw['Rótulo'].trim(),
    address: raw['Dirección'],
    municipality: raw.Municipio,
    province: raw.Provincia,
    schedule: raw.Horario,
    lat,
    lng,
    prices: {
      gasolina95: parseSpanishNumber(raw['Precio Gasolina 95 E5']),
      gasolina95Premium: parseSpanishNumber(raw['Precio Gasolina 95 E5 Premium']),
      gasolina98: parseSpanishNumber(raw['Precio Gasolina 98 E5']),
      diesel: parseSpanishNumber(raw['Precio Gasoleo A']),
      dieselB: parseSpanishNumber(raw['Precio Gasoleo B']),
      dieselPremium: parseSpanishNumber(raw['Precio Gasoleo Premium']),
      glp: parseSpanishNumber(raw['Precio Gases licuados del petróleo']),
    },
  }
}

function readCache(): Station[] | null {
  const raw = localStorage.getItem(CACHE_KEY)
  if (!raw) return null

  try {
    const entry: CacheEntry = JSON.parse(raw)
    if (Date.now() - entry.timestamp > CACHE_TTL_MS) return null
    return entry.stations
  } catch {
    return null
  }
}

function writeCache(stations: Station[]): void {
  const entry: CacheEntry = { timestamp: Date.now(), stations }
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(entry))
  } catch {
    // localStorage lleno o no disponible: seguimos sin cache, no es crítico
  }
}

/**
 * La API del MITECO no permite filtrar por radio/coordenadas, solo por
 * CCAA/provincia/municipio. Para poder buscar "cercanas" descargamos el
 * listado completo (~12k estaciones) y filtramos por distancia en el cliente,
 * cacheando el resultado para no repetir la descarga en cada visita.
 */
export async function fetchAllStations(): Promise<Station[]> {
  const cached = readCache()
  if (cached) return cached

  const response = await fetch(STATIONS_URL, {
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    throw new Error(`Error al consultar la API del MITECO: ${response.status}`)
  }

  const data: RawStationsResponse = await response.json()
  const stations = data.ListaEESSPrecio.map(mapRawStation).filter(
    (s): s is Station => s !== null,
  )

  writeCache(stations)
  return stations
}
