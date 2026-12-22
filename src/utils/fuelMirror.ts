import type { Station } from '@/types/station'

/**
 * Espejo de respaldo de los precios del Ministerio: el CSV diario de "Gasolina hoy"
 * (preciosgasolina.es), con licencia CC BY 4.0 y CORS abierto. Solo se usa cuando el
 * servicio del Ministerio no responde, y siempre avisando al usuario con la fecha.
 *
 * Este módulo no importa nada del navegador ni de Vue para poder usarse también desde
 * la función serverless (api/gasolineras.ts).
 */
export const MIRROR_URL = 'https://preciosgasolina.es/datos/gasolineras-hoy.csv'
export const MIRROR_ATTRIBUTION = 'Gasolina hoy (preciosgasolina.es), CC BY 4.0'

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

export interface MirrorData {
  /** Fecha ISO que el propio fichero declara en su cabecera, si la trae. */
  updated: string | null
  stations: Station[]
}

export function parseMirrorCsv(csv: string): MirrorData {
  const lines = csv.split(/\r?\n/)
  let updated: string | null = null
  let header: string[] | null = null
  const stations: Station[] = []

  for (const line of lines) {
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
      // id_ministerio es el mismo IDEESS del Ministerio: los favoritos siguen casando.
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
        // El espejo no publica la 95 Premium.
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
