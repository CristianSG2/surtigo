/**
 * Forma cruda de cada estación tal y como la devuelve la API del MITECO.
 * Los precios llegan como string con coma decimal, y "" cuando no se vende ese producto.
 */
export interface RawStation {
  'C.P.': string
  Dirección: string
  Horario: string
  Latitud: string
  Localidad: string
  'Longitud (WGS84)': string
  Margen: string
  Municipio: string
  'Precio Adblue': string
  'Precio Amoniaco': string
  'Precio Biodiesel': string
  'Precio Bioetanol': string
  'Precio Biogas Natural Comprimido': string
  'Precio Biogas Natural Licuado': string
  'Precio Diésel Renovable': string
  'Precio Gas Natural Comprimido': string
  'Precio Gas Natural Licuado': string
  'Precio Gases licuados del petróleo': string
  'Precio Gasoleo A': string
  'Precio Gasoleo B': string
  'Precio Gasoleo Premium': string
  'Precio Gasolina 95 E10': string
  'Precio Gasolina 95 E25': string
  'Precio Gasolina 95 E5': string
  'Precio Gasolina 95 E5 Premium': string
  'Precio Gasolina 95 E85': string
  'Precio Gasolina 98 E10': string
  'Precio Gasolina 98 E5': string
  'Precio Gasolina Renovable': string
  'Precio Hidrogeno': string
  'Precio Metanol': string
  Provincia: string
  Remisión: string
  Rótulo: string
  'Tipo Venta': string
  '% BioEtanol': string
  '% Éster metílico': string
  IDEESS: string
  IDMunicipio: string
  IDProvincia: string
  IDCCAA: string
}

export interface RawStationsResponse {
  Fecha: string
  ListaEESSPrecio: RawStation[]
  Nota: string
  ResultadoConsulta: string
}

/** Modelo de dominio ya normalizado para usar en la app. */
export interface Station {
  id: string
  name: string
  /** Marca ya separada del nombre. Solo la trae la fuente de respaldo (ver fuelMirror.ts). */
  brand?: string
  address: string
  municipality: string
  province: string
  schedule: string
  lat: number
  lng: number
  /** Los carburantes que la estación no vende llegan como null o directamente no llegan. */
  prices: {
    gasolina95?: number | null
    gasolina95Premium?: number | null
    gasolina98?: number | null
    diesel?: number | null
    dieselB?: number | null
    dieselPremium?: number | null
    glp?: number | null
  }
}
