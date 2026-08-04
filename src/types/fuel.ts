import type { RawStation } from './station'

export type FuelType = 'gasolina95' | 'gasolina98' | 'diesel' | 'dieselPremium'

export const FUEL_TYPES: FuelType[] = [
  'gasolina95',
  'gasolina98',
  'diesel',
  'dieselPremium',
]

export const FUEL_LABELS: Record<FuelType, string> = {
  gasolina95: 'Gasolina 95',
  gasolina98: 'Gasolina 98',
  diesel: 'Diésel',
  dieselPremium: 'Diésel Premium',
}

/** Campo de la respuesta cruda del MITECO del que se extrae el precio de cada tipo. */
export const FUEL_RAW_FIELD: Record<FuelType, keyof RawStation> = {
  gasolina95: 'Precio Gasolina 95 E5',
  gasolina98: 'Precio Gasolina 98 E5',
  diesel: 'Precio Gasoleo A',
  dieselPremium: 'Precio Gasoleo Premium',
}
