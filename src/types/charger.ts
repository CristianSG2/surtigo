/** Un tipo de conector agregado dentro de una estación: tipo, potencia y cuántos hay. */
export interface Connector {
  /** Código DATEX2 tal cual llega del proxy (p. ej. "iec62196T2"). */
  type: string
  /** Potencia máxima en kW, o null si el dato no venía. */
  powerKw: number | null
  /** Nº de puntos de recarga con ese mismo tipo y potencia en la estación. */
  count: number
}

/** Modelo de dominio normalizado de un punto de recarga (una "electrolinera"). */
export interface Charger {
  id: string
  name: string
  address: string
  municipality: string
  province: string
  lat: number
  lng: number
  connectors: Connector[]
}

/**
 * Etiquetas legibles para los códigos de conector DATEX2 presentes en el dataset de la
 * DGT. Cualquier código no listado cae al propio código como fallback (ver connectorLabel).
 */
export const CONNECTOR_LABELS: Record<string, string> = {
  iec62196T2: 'Tipo 2',
  iec62196T2COMBO: 'CCS (Combo 2)',
  chademo: 'CHAdeMO',
  iec62196T1: 'Tipo 1',
  iec62196T1COMBO: 'CCS (Combo 1)',
  iec62196T3A: 'Tipo 3A',
  iec62196T3C: 'Tipo 3C',
  domesticF: 'Schuko',
  domesticE: 'Doméstico (E)',
  domesticA: 'Doméstico (A)',
  domesticL: 'Doméstico (L)',
  iec60309x2single16: 'CEE 16A',
  iec60309x2three32: 'CEE 32A',
}

export function connectorLabel(type: string): string {
  return CONNECTOR_LABELS[type] ?? type
}

export type PowerCategory = 'lenta' | 'rapida' | 'ultrarrapida'

export const POWER_CATEGORIES: PowerCategory[] = ['lenta', 'rapida', 'ultrarrapida']

export const POWER_CATEGORY_LABELS: Record<PowerCategory, string> = {
  lenta: 'Lenta (<22 kW)',
  rapida: 'Rápida (22–50 kW)',
  ultrarrapida: 'Ultrarrápida (>50 kW)',
}

/** Clasifica una potencia (kW) en su categoría legible. null si no hay dato. */
export function powerCategory(powerKw: number | null): PowerCategory | null {
  if (powerKw === null) return null
  if (powerKw < 22) return 'lenta'
  if (powerKw <= 50) return 'rapida'
  return 'ultrarrapida'
}
