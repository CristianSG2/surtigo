import type { RawStation, RawStationsResponse, Station } from '@/types/station'
import { parseSpanishNumber } from '@/utils/parse'
import { MIRROR_URL, parseMirrorCsv } from '@/utils/fuelMirror'

/**
 * Orden de fuentes:
 * 1. Nuestro proxy en Vercel (api/gasolineras.ts): prueba los dos dominios del
 *    Ministerio y, si ambos fallan, el espejo abierto; todo cacheado en la CDN.
 * 2. Si el proxy no está disponible (p. ej. con `npm run dev`, que no sirve funciones
 *    de Vercel), lo mismo desde el navegador: Ministerio (dominio vigente y clásico,
 *    que en diciembre de 2026 pasó días devolviendo 503) y después el espejo.
 * 3. Si nada responde, la última copia guardada en este navegador, aunque haya caducado.
 */
const PROXY_URL = '/api/gasolineras'
const DIRECT_URLS = [
  'https://energia.serviciosmin.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/',
  'https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/',
]
// Cuando el Ministerio cae, su dominio vigente se queda colgado sin responder.
const DIRECT_TIMEOUT_MS = 8_000

const CACHE_KEY = 'surtigo:stations:v4'
const OLD_CACHE_KEYS = ['surtigo:stations:v3'] // ~4 MB que dejarían sin cuota a la nueva
const CACHE_TTL_MS = 30 * 60 * 1000 // 30 min: las estaciones publican precios pocas veces al día

/** De dónde salen los precios mostrados. */
export type StationsSource = 'miteco' | 'mirror'

export interface StationsResult {
  stations: Station[]
  source: StationsSource
  /** Fecha de los datos según la fuente (texto tal cual o ISO), si la trae. */
  updated: string | null
  /**
   * Si no se ha podido contactar con ninguna fuente y se muestran los últimos datos
   * guardados en este navegador, fecha (ms) en que se descargaron. null si son frescos.
   */
  staleSince: number | null
}

interface CacheEntry {
  timestamp: number
  stations: Station[]
  source: StationsSource
  updated: string | null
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

function readCache(allowStale = false): CacheEntry | null {
  const raw = localStorage.getItem(CACHE_KEY)
  if (!raw) return null

  try {
    const entry: CacheEntry = JSON.parse(raw)
    if (!allowStale && Date.now() - entry.timestamp > CACHE_TTL_MS) return null
    return entry
  } catch {
    return null
  }
}

function writeCache(data: Omit<CacheEntry, 'timestamp'>): void {
  const entry: CacheEntry = { timestamp: Date.now(), ...data }
  try {
    for (const key of OLD_CACHE_KEYS) localStorage.removeItem(key)
    localStorage.setItem(CACHE_KEY, JSON.stringify(entry))
  } catch {
    // localStorage lleno o no disponible: seguimos sin cache, no es crítico
  }
}

interface ProxyResponse {
  updated: string | null
  source: StationsSource
  stations: Station[]
}

async function fetchWithTimeout(url: string, accept: string, timeoutMs?: number): Promise<Response> {
  const controller = new AbortController()
  const timer = timeoutMs ? setTimeout(() => controller.abort(), timeoutMs) : undefined
  try {
    const response = await fetch(url, { headers: { Accept: accept }, signal: controller.signal })
    if (!response.ok) throw new Error(`${new URL(url, location.href).hostname}: ${response.status}`)
    return response
  } finally {
    clearTimeout(timer)
  }
}

type Source = Omit<CacheEntry, 'timestamp'>

async function fetchFromProxy(): Promise<Source> {
  const response = await fetchWithTimeout(PROXY_URL, 'application/json')
  // Con `npm run dev` la ruta no existe y Vite devuelve index.html con un 200.
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Proxy de gasolineras no disponible')
  }
  const data: ProxyResponse = await response.json()
  return { stations: data.stations, source: data.source, updated: data.updated }
}

async function fetchDirect(url: string): Promise<Source> {
  const response = await fetchWithTimeout(url, 'application/json', DIRECT_TIMEOUT_MS)
  const data: RawStationsResponse = await response.json()
  const stations = data.ListaEESSPrecio.map(mapRawStation).filter((s): s is Station => s !== null)
  return { stations, source: 'miteco', updated: data.Fecha }
}

async function fetchMirror(): Promise<Source> {
  const response = await fetchWithTimeout(MIRROR_URL, 'text/csv')
  const { stations, updated } = parseMirrorCsv(await response.text())
  return { stations, source: 'mirror', updated }
}

/**
 * La API del MITECO no permite filtrar por radio/coordenadas, solo por
 * CCAA/provincia/municipio. Para poder buscar "cercanas" descargamos el
 * listado completo (~12k estaciones) y filtramos por distancia en el cliente,
 * cacheando el resultado para no repetir la descarga en cada visita.
 */
export async function fetchAllStations(): Promise<StationsResult> {
  const cached = readCache()
  if (cached) return { ...cached, staleSince: null }

  const attempts: Array<() => Promise<Source>> = [
    fetchFromProxy,
    ...DIRECT_URLS.map((url) => () => fetchDirect(url)),
    fetchMirror,
  ]

  for (const attempt of attempts) {
    try {
      const data = await attempt()
      if (data.stations.length === 0) throw new Error('Respuesta sin estaciones')
      writeCache(data)
      return { ...data, staleSince: null }
    } catch (err) {
      console.warn('[SurtiGo] fuente de gasolineras no disponible:', err)
    }
  }

  const stale = readCache(true)
  if (stale) return { ...stale, staleSince: stale.timestamp }

  throw new Error('Ninguna fuente de precios disponible')
}
