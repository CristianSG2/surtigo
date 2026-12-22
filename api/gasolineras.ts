import type { VercelRequest, VercelResponse } from '@vercel/node'

/**
 * Proxy para los precios de carburantes del Ministerio (MITECO).
 *
 * El Ministerio sirve el mismo servicio REST desde dos dominios: el vigente
 * (energia.serviciosmin.gob.es) y el clásico (sedeaplicaciones.minetur.gob.es), que en
 * diciembre de 2026 pasó días devolviendo 503. Esta función prueba ambos en orden,
 * normaliza la respuesta (~12 MB) a un JSON compacto y la cachea en la CDN de Vercel,
 * de modo que una caída corta del origen no llega al usuario: la CDN sigue sirviendo
 * la última copia buena mientras revalida en segundo plano. Si ambos dominios fallan,
 * se recurre a un espejo público con licencia abierta (ver MIRROR_URL).
 */

const SOURCES = [
  'https://energia.serviciosmin.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/',
  'https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/',
]

// El dominio vigente se queda colgado sin responder cuando el servicio cae, así que se
// le da poco margen para empezar a contestar, y más para bajar los ~12 MB si contesta.
const HEADERS_TIMEOUT_MS = 8_000
const BODY_TIMEOUT_MS = 25_000

/**
 * Respaldo si el Ministerio no responde: CSV diario de "Gasolina hoy"
 * (preciosgasolina.es), CC BY 4.0, que replica los datos del propio Ministerio. Su
 * columna id_ministerio es el mismo IDEESS, así que los favoritos siguen casando.
 */
const MIRROR_URL = 'https://preciosgasolina.es/datos/gasolineras-hoy.csv'

type RawStation = Record<string, string>

interface RawResponse {
  Fecha: string
  ListaEESSPrecio: RawStation[]
}

interface Station {
  id: string
  name: string
  brand?: string
  address: string
  municipality: string
  province: string
  schedule: string
  lat: number
  lng: number
  prices: Record<string, number | null>
}

/** Números con coma decimal ("1,699") y "" cuando el producto no se vende. */
function parseSpanishNumber(value: string | undefined): number | null {
  if (!value || value.trim() === '') return null
  const parsed = Number(value.replace(',', '.'))
  return Number.isNaN(parsed) ? null : parsed
}

function mapStation(raw: RawStation): Station | null {
  const lat = parseSpanishNumber(raw.Latitud)
  const lng = parseSpanishNumber(raw['Longitud (WGS84)'])
  if (lat === null || lng === null) return null

  return {
    id: raw.IDEESS,
    name: (raw['Rótulo'] ?? '').trim(),
    address: raw['Dirección'] ?? '',
    municipality: raw.Municipio ?? '',
    province: raw.Provincia ?? '',
    schedule: raw.Horario ?? '',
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

// Copia del parser de src/utils/fuelMirror.ts: la función serverless se mantiene
// autocontenida (como api/electrolineras.ts) para no depender de cómo resuelve Vercel
// los imports relativos en ESM. Si cambia uno, cambiar el otro.
/** Parser CSV mínimo (RFC 4180): comillas dobles, comas dentro de comillas y "" escapado. */
function parseCsvLine(line: string): string[] {
  const fields: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        current += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      fields.push(current)
      current = ''
    } else {
      current += ch
    }
  }
  fields.push(current)
  return fields
}

function toNumber(value: string | undefined): number | null {
  if (!value || value.trim() === '') return null
  const parsed = Number(value)
  return Number.isNaN(parsed) ? null : parsed
}

function parseMirror(csv: string): { updated: string | null; stations: Station[] } {
  let updated: string | null = null
  let header: string[] | null = null
  const stations: Station[] = []

  for (const line of csv.split(/\r?\n/)) {
    if (!line) continue
    if (line.startsWith('#')) {
      const match = line.match(/Actualizado:\s*(\S+)/)
      if (match) updated = match[1]
      continue
    }
    const fields = parseCsvLine(line)
    if (!header) {
      header = fields
      continue
    }
    const row: Record<string, string> = {}
    header.forEach((name, i) => (row[name] = fields[i] ?? ''))

    const lat = toNumber(row.latitud)
    const lng = toNumber(row.longitud)
    if (lat === null || lng === null || !row.id_ministerio) continue

    stations.push({
      id: row.id_ministerio,
      name: row.rotulo.trim(),
      brand: row.marca ? row.marca.replace(/-/g, ' ').toUpperCase() : undefined,
      address: row.direccion,
      municipality: row.municipio,
      province: row.provincia,
      schedule: row.abierta_24h === 'si' ? '24H' : '',
      lat,
      lng,
      prices: {
        gasolina95: toNumber(row.gasolina_95_eur_l),
        gasolina95Premium: null,
        gasolina98: toNumber(row.gasolina_98_eur_l),
        diesel: toNumber(row.gasoleo_a_eur_l),
        dieselB: toNumber(row.gasoleo_b_eur_l),
        dieselPremium: toNumber(row.gasoleo_premium_eur_l),
        glp: toNumber(row.glp_eur_l),
      },
    })
  }
  return { updated, stations }
}

async function fetchText(url: string, accept: string): Promise<string> {
  const controller = new AbortController()
  let timer = setTimeout(() => controller.abort(), HEADERS_TIMEOUT_MS)
  try {
    const response = await fetch(url, { headers: { Accept: accept }, signal: controller.signal })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    clearTimeout(timer)
    timer = setTimeout(() => controller.abort(), BODY_TIMEOUT_MS)
    return await response.text()
  } finally {
    clearTimeout(timer)
  }
}

async function fetchSource(url: string): Promise<RawResponse> {
  const data = JSON.parse(await fetchText(url, 'application/json')) as RawResponse
  if (!Array.isArray(data.ListaEESSPrecio) || data.ListaEESSPrecio.length === 0) {
    throw new Error('respuesta sin estaciones')
  }
  return data
}

/**
 * Quita los precios null: con ~12k estaciones y 7 carburantes, el JSON completo se acerca
 * al máximo de 4,5 MB que Vercel permite en la respuesta de una función.
 */
function compact(stations: Station[]): Station[] {
  return stations.map((station) => ({
    ...station,
    prices: Object.fromEntries(Object.entries(station.prices).filter(([, v]) => v !== null)),
  }))
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')

  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }

  const failures: string[] = []

  for (const url of SOURCES) {
    try {
      const data = await fetchSource(url)
      const stations = data.ListaEESSPrecio.map(mapStation).filter(
        (s): s is Station => s !== null,
      )

      // 30 min frescos en la CDN (el Ministerio actualiza cada ~30 min) y hasta 1 día
      // sirviendo la copia anterior mientras se revalida, por si el origen cae.
      res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400')
      res.status(200).json({
        updated: data.Fecha,
        source: 'miteco',
        stations: compact(stations),
      })
      return
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err)
      failures.push(`${new URL(url).hostname}: ${reason}`)
      console.error(`[gasolineras] fallo en ${url}: ${reason}`)
    }
  }

  try {
    const { updated, stations } = parseMirror(await fetchText(MIRROR_URL, 'text/csv'))
    if (stations.length === 0) throw new Error('CSV sin estaciones')

    // Fresca poco rato para volver a la fuente oficial en cuanto se recupere, pero
    // servible hasta 1 día mientras se revalida: así nadie espera al dominio colgado.
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=86400')
    res.status(200).json({ updated, source: 'mirror', failures, stations: compact(stations) })
    return
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err)
    failures.push(`preciosgasolina.es: ${reason}`)
    console.error(`[gasolineras] fallo en el espejo: ${reason}`)
  }

  // Sin caché del error: que el siguiente intento vuelva a probar el origen.
  res.setHeader('Cache-Control', 'no-store')
  res.status(502).json({ error: 'El servicio del Ministerio no responde', details: failures })
}
