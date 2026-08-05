import type { VercelRequest, VercelResponse } from '@vercel/node'
import { SaxesParser } from 'saxes'

/**
 * Proxy para las electrolineras de la DGT.
 *
 * El XML DATEX2 original (https://infocar.dgt.es/.../electrolineras.xml) bloquea CORS
 * para orígenes que no sean el portal de la DGT, así que no puede consumirse desde el
 * navegador. Esta función lo descarga servidor-a-servidor (donde CORS no aplica), lo
 * parsea a un JSON limpio y lo reexpone con CORS abierto.
 *
 * El XML pesa ~86 MB; se parsea en streaming con saxes para no cargarlo entero en
 * memoria, y el resultado normalizado (~3,3 MB) se cachea agresivamente en la CDN de
 * Vercel para no golpear el origen de la DGT en cada visita.
 */

const DGT_URL =
  'https://infocar.dgt.es/datex2/v3/miterd/EnergyInfrastructureTablePublication/electrolineras.xml'

interface RawConnector {
  type: string
  powerKw: number | null
  count: number
}

interface RawCharger {
  id: string
  name: string
  lat: number
  lng: number
  address: string
  municipality: string
  province: string
  connectors: RawConnector[]
}

/** Quita el prefijo de namespace de un nombre de etiqueta DATEX2 (p. ej. "egi:connector" -> "connector"). */
function localName(name: string): string {
  const idx = name.indexOf(':')
  return idx === -1 ? name : name.slice(idx + 1)
}

function parseChargers(xml: () => AsyncIterable<string>): Promise<RawCharger[]> {
  return new Promise(async (resolve, reject) => {
    const parser = new SaxesParser()
    const chargers: RawCharger[] = []

    // Pila de nombres locales de etiquetas abiertas: su cima indica a qué campo
    // pertenece el texto que llega en cada evento `text`.
    const stack: string[] = []

    let cur: RawCharger | null = null
    let connectorAgg: Map<string, RawConnector> | null = null

    // Flags de contexto: com:value y demás hojas se reutilizan en muchos sitios del
    // DATEX2, así que hace falta saber "dónde estamos" para atribuir el texto.
    let stationDepth = 0
    let inOperator = false
    let inSiteName = false
    let siteNameCaptured = false
    let inCoords = false
    let inAddressLine = false
    let addressLineBuffer = ''
    let curConnectorType: string | null = null
    let curConnectorPower: string | null = null

    parser.on('opentag', (tag) => {
      const name = localName(tag.name)
      stack.push(name)

      switch (name) {
        case 'energyInfrastructureSite':
          cur = {
            id: String(tag.attributes.id ?? ''),
            name: '',
            lat: NaN,
            lng: NaN,
            address: '',
            municipality: '',
            province: '',
            connectors: [],
          }
          connectorAgg = new Map()
          stationDepth = 0
          inOperator = false
          siteNameCaptured = false
          break
        case 'energyInfrastructureStation':
          stationDepth++
          break
        case 'operator':
          inOperator = true
          break
        case 'name':
          // El nombre del sitio es el primer fac:name directo del site, antes del
          // operador y de las estaciones.
          if (cur && !siteNameCaptured && stationDepth === 0 && !inOperator) {
            inSiteName = true
          }
          break
        case 'coordinatesForDisplay':
          inCoords = true
          break
        case 'addressLine':
          inAddressLine = true
          addressLineBuffer = ''
          break
        case 'connector':
          curConnectorType = ''
          curConnectorPower = ''
          break
      }
    })

    parser.on('text', (text) => {
      const leaf = stack[stack.length - 1]
      if (!leaf || !cur) return

      if (inSiteName && leaf === 'value') {
        cur.name += text
      } else if (inCoords && leaf === 'latitude') {
        cur.lat = Number(text)
      } else if (inCoords && leaf === 'longitude') {
        cur.lng = Number(text)
      } else if (inAddressLine && leaf === 'value') {
        addressLineBuffer += text
      } else if (curConnectorType !== null && leaf === 'connectorType') {
        curConnectorType += text
      } else if (curConnectorPower !== null && leaf === 'maxPowerAtSocket') {
        curConnectorPower += text
      }
    })

    parser.on('closetag', (tag) => {
      const name = localName(tag.name)
      stack.pop()

      switch (name) {
        case 'name':
          if (inSiteName && cur) {
            cur.name = cur.name.trim()
            inSiteName = false
            siteNameCaptured = true
          }
          break
        case 'operator':
          inOperator = false
          break
        case 'coordinatesForDisplay':
          inCoords = false
          break
        case 'energyInfrastructureStation':
          stationDepth--
          break
        case 'addressLine': {
          inAddressLine = false
          const line = addressLineBuffer.trim()
          const sep = line.indexOf(':')
          if (cur && sep !== -1) {
            const key = line.slice(0, sep).trim()
            const value = line.slice(sep + 1).trim()
            if (key === 'Dirección') cur.address = value
            else if (key === 'Municipio') cur.municipality = value
            else if (key === 'Provincia') cur.province = value
          }
          break
        }
        case 'connector': {
          if (connectorAgg) {
            const type = (curConnectorType || 'unknown').trim() || 'unknown'
            const watts = curConnectorPower ? Number(curConnectorPower) : NaN
            const powerKw = Number.isFinite(watts) ? Math.round((watts / 1000) * 10) / 10 : null
            const key = `${type}|${powerKw}`
            const existing = connectorAgg.get(key)
            if (existing) existing.count++
            else connectorAgg.set(key, { type, powerKw, count: 1 })
          }
          curConnectorType = null
          curConnectorPower = null
          break
        }
        case 'energyInfrastructureSite':
          if (cur && Number.isFinite(cur.lat) && Number.isFinite(cur.lng)) {
            cur.connectors = connectorAgg ? [...connectorAgg.values()] : []
            chargers.push(cur)
          }
          cur = null
          connectorAgg = null
          break
      }
    })

    parser.on('error', (err) => reject(err))

    try {
      for await (const chunk of xml()) {
        parser.write(chunk)
      }
      parser.close()
      resolve(chargers)
    } catch (err) {
      reject(err)
    }
  })
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')

  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }

  try {
    const upstream = await fetch(DGT_URL)
    if (!upstream.ok || !upstream.body) {
      res.status(502).json({ error: `La DGT respondió ${upstream.status}` })
      return
    }

    // Decodificación en streaming: los chunks del cuerpo son Uint8Array y un carácter
    // UTF-8 multibyte (á, é, ñ…) puede quedar partido entre dos chunks, así que se usa
    // TextDecoder con { stream: true } para reensamblarlos correctamente.
    const decoder = new TextDecoder('utf-8')
    const body = upstream.body
    async function* text(): AsyncIterable<string> {
      for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
        yield decoder.decode(chunk, { stream: true })
      }
      const tail = decoder.decode()
      if (tail) yield tail
    }

    const chargers = await parseChargers(text)
    if (chargers.length === 0) {
      res.status(502).json({ error: 'No se ha podido parsear ninguna electrolinera' })
      return
    }

    // Los puntos de recarga cambian con poca frecuencia (la DGT publica el XML ~1 vez
    // al día). Se cachea en la CDN 6 h y se sirve "stale" hasta 24 h mientras se
    // revalida en segundo plano, de modo que el parseo del XML de 86 MB ocurre como
    // mucho una vez cada 6 h a nivel global, no por usuario.
    res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=86400')
    res.status(200).json({ updated: new Date().toISOString(), chargers })
  } catch (err) {
    res.status(502).json({ error: `Error al obtener las electrolineras: ${String(err)}` })
  }
}
