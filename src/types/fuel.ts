import type { RawStation } from './station'

export type FuelType =
  | 'gasolina95'
  | 'gasolina95Premium'
  | 'gasolina98'
  | 'diesel'
  | 'dieselB'
  | 'dieselPremium'
  | 'glp'

export const FUEL_TYPES: FuelType[] = [
  'gasolina95',
  'gasolina95Premium',
  'gasolina98',
  'diesel',
  'dieselB',
  'dieselPremium',
  'glp',
]

export const FUEL_LABELS: Record<FuelType, string> = {
  gasolina95: 'Gasolina 95',
  gasolina95Premium: 'Gasolina 95 Premium',
  gasolina98: 'Gasolina 98',
  diesel: 'Diésel',
  dieselB: 'Gasóleo B',
  dieselPremium: 'Diésel Premium',
  glp: 'GLP',
}

/** Campo de la respuesta cruda del MITECO del que se extrae el precio de cada tipo. */
export const FUEL_RAW_FIELD: Record<FuelType, keyof RawStation> = {
  gasolina95: 'Precio Gasolina 95 E5',
  gasolina95Premium: 'Precio Gasolina 95 E5 Premium',
  gasolina98: 'Precio Gasolina 98 E5',
  diesel: 'Precio Gasoleo A',
  dieselB: 'Precio Gasoleo B',
  dieselPremium: 'Precio Gasoleo Premium',
  glp: 'Precio Gases licuados del petróleo',
}
