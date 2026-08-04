import type { Charger } from '@/types/charger'

/**
 * El XML DATEX2 de la DGT bloquea CORS para nuestro origen, así que no se consume
 * directamente: se pasa por nuestro propio proxy serverless (api/electrolineras.ts),
 * que ya devuelve JSON limpio y normalizado.
 */
const CHARGERS_URL = '/api/electrolineras'

const CACHE_KEY = 'surtigo:chargers:v1'
// La DGT publica el XML ~1 vez al día; 6 h de caché en cliente evita descargar los
// ~3,3 MB en cada visita sin arriesgar datos muy desactualizados.
const CACHE_TTL_MS = 6 * 60 * 60 * 1000

interface ChargersResponse {
  updated: string
  chargers: Charger[]
}

interface CacheEntry {
  timestamp: number
  chargers: Charger[]
}

function readCache(): Charger[] | null {
  const raw = localStorage.getItem(CACHE_KEY)
  if (!raw) return null

  try {
    const entry: CacheEntry = JSON.parse(raw)
    if (Date.now() - entry.timestamp > CACHE_TTL_MS) return null
    return entry.chargers
  } catch {
    return null
  }
}

function writeCache(chargers: Charger[]): void {
  const entry: CacheEntry = { timestamp: Date.now(), chargers }
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(entry))
  } catch {
    // localStorage lleno o no disponible: seguimos sin cache, no es crítico
  }
}

/**
 * Descarga el listado completo de puntos de recarga (~12k) desde nuestro proxy y lo
 * cachea. Igual que con las gasolineras, el filtrado por radio/cercanía se hace en el
 * cliente, así que solo hace falta una descarga.
 */
export async function fetchAllChargers(): Promise<Charger[]> {
  const cached = readCache()
  if (cached) return cached

  const response = await fetch(CHARGERS_URL, {
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    throw new Error(`Error al consultar las electrolineras: ${response.status}`)
  }

  const data: ChargersResponse = await response.json()
  writeCache(data.chargers)
  return data.chargers
}
